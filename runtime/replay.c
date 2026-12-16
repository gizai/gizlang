// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

/* Record and replay of a process's inputs (replay.h). */
#include "replay.h"
#include "services.h"
#include "task.h"
#include "process.h"
#include <errno.h>
#include <fcntl.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <unistd.h>
#ifdef _WIN32
#include "win32.h"
static SRWLOCK inputs_lock = SRWLOCK_INIT;
static void inputs_acquire(void) { AcquireSRWLockExclusive(&inputs_lock); }
static void inputs_release(void) { ReleaseSRWLockExclusive(&inputs_lock); }
#else
#include <pthread.h>
static pthread_mutex_t inputs_lock = PTHREAD_MUTEX_INITIALIZER;
static void inputs_acquire(void) { pthread_mutex_lock(&inputs_lock); }
static void inputs_release(void) { pthread_mutex_unlock(&inputs_lock); }
#endif

int32_t gizlang_replay_mode;
/* The log, and how many entries it has passed (for divergence messages). */
static int log_fd=-1;
static uint64_t passed;
/* The scheduler of the first call: I/O on another thread cannot be ordered. */
static Gizlang_Context *main_context;
/* Recording: the batch being gathered. */
static int gathering;static int64_t *woken;static uint64_t woken_count,woken_capacity;
/* Replaying: the next entry, read ahead. */
typedef struct {int read;uint8_t type,where;int64_t task,kind,point;int32_t status;uint64_t length;unsigned char *data;} Entry;
static Entry head;
/* Task.now's kind: compiled kinds are name hashes, never this small. */
enum {CLOCK_KIND=1};

__attribute__((constructor)) static void replay_start(void) {
    const char *record=getenv("GIZLANG_RECORD"),*replay=getenv("GIZLANG_REPLAY");
    if(replay&&*replay){
        log_fd=open(replay,O_RDONLY|O_CLOEXEC);
        if(log_fd<0){fprintf(stderr,"gizlang: replay: cannot open %s\n",replay);_exit(76);}
        gizlang_replay_mode=GIZLANG_REPLAY_REPLAY;
    }else if(record&&*record){
        log_fd=open(record,O_WRONLY|O_CREAT|O_TRUNC|O_CLOEXEC,0600);
        if(log_fd>=0)gizlang_replay_mode=GIZLANG_REPLAY_RECORD;
    }
    unsetenv("GIZLANG_RECORD");unsetenv("GIZLANG_REPLAY");
}
static void diverged(const char *why) {
    fprintf(stderr,"gizlang: replay diverged at entry %llu: %s\n",(unsigned long long)passed,why);fflush(stderr);_exit(76);
}
/* Recording never ends the program: a write that fails stops the log. */
static void emit(const void *data,uint64_t length) {
    const unsigned char *at=data;
    while(length&&gizlang_replay_mode==GIZLANG_REPLAY_RECORD){
        ssize_t n=write(log_fd,at,length);
        if(n<0&&errno==EINTR)continue;
        if(n<=0){gizlang_replay_mode=GIZLANG_REPLAY_OFF;close(log_fd);log_fd=-1;return;}
        at+=n;length-=(uint64_t)n;
    }
}
static int on_main(Gizlang_Context *context) {
    if(!main_context)main_context=context;
    return context==main_context;
}
/* Recording stops at an I/O call on another thread, with a marker replay reports. */
static void unreplayable(void) {uint8_t type='X';emit(&type,1);gizlang_replay_mode=GIZLANG_REPLAY_OFF;}
static void put_entry(int64_t task,int64_t kind,int32_t status,const unsigned char *data,uint64_t length) {
    uint8_t type='R';emit(&type,1);emit(&task,8);emit(&kind,8);emit(&status,4);emit(&length,8);if(length)emit(data,length);
}
void gizlang_replay_put(int32_t *status,Gizlang_Context *context,int64_t kind,
                        const Gizlang_ValueLayout *layout,const void *value) {
    if(gizlang_replay_mode!=GIZLANG_REPLAY_RECORD)return;
    if(!on_main(context)){unreplayable();return;}
    uint64_t length=0;unsigned char *data=NULL;
    if(!*status&&layout){
        if(gizlang_value_encode(layout,value,NULL,UINT64_MAX>>1,&length)||!(data=malloc(length?length:1))||
           gizlang_value_encode(layout,value,data,length,&length)){free(data);unreplayable();return;}
    }
    put_entry(gizlang_task_id_of(context),kind,*status,data,length);
    free(data);
}
static void read_exact(void *into,uint64_t length) {
    unsigned char *at=into;
    while(length){
        ssize_t n=read(log_fd,at,length);
        if(n<0&&errno==EINTR)continue;
        if(n<=0)diverged("the log ended");
        at+=n;length-=(uint64_t)n;
    }
}
/* The next entry, read when first asked for; NULL at the log's end. */
static Entry *peek_or_end(void) {
    if(head.read)return &head;
    uint8_t type=0;ssize_t n;
    do{n=read(log_fd,&type,1);}while(n<0&&errno==EINTR);
    if(n==0)return NULL;
    if(n<0)diverged("the log cannot be read");
    memset(&head,0,sizeof(head));head.type=type;
    if(type=='X')diverged("the recorded run made an I/O call on another thread");
    if(type=='R'){
        read_exact(&head.task,8);read_exact(&head.kind,8);read_exact(&head.status,4);read_exact(&head.length,8);
        if(head.length>((uint64_t)1<<40))diverged("an entry is too long");
        if(head.length){head.data=malloc(head.length);if(!head.data)diverged("no memory for an entry");read_exact(head.data,head.length);}
    }else if(type=='W'){
        read_exact(&head.where,1);read_exact(&head.point,8);read_exact(&head.length,8);
        if(head.length>((uint64_t)1<<24))diverged("a batch is too long");
        head.data=malloc(head.length*8+1);if(!head.data)diverged("no memory for an entry");
        read_exact(head.data,head.length*8);
    }else diverged("the log is not a Gizlang record");
    head.read=1;return &head;
}
static Entry *peek(void) {Entry *next=peek_or_end();if(!next)diverged("the log ended");return next;}
static void consume(void) {free(head.data);memset(&head,0,sizeof(head));passed++;}
void gizlang_replay_take(int32_t *status,Gizlang_Context *context,int64_t kind,
                         const Gizlang_ValueLayout *layout,void *value) {
    if(!on_main(context))diverged("an I/O call on another thread");
    int64_t self=gizlang_task_id_of(context);
    // Another task's entry, or a batch, comes first: this call parked in the
    // recorded run, and a delivered batch wakes it when its turn has come.
    for(;;){
        Entry *next=peek();
        if(next->type=='R'&&next->task==self)break;
        gizlang_task_settle(context);
    }
    if(head.kind!=kind)diverged("a different call than the recorded one");
    *status=head.status;
    if(!head.status&&layout){
        if(gizlang_value_decode(layout,head.data,head.length,value,context))
            diverged("a result that does not fit the call's type");
    }
    consume();
}
void gizlang_replay_batch_begin(void) {if(gizlang_replay_mode==GIZLANG_REPLAY_RECORD){gathering=1;woken_count=0;}}
void gizlang_replay_woke(int64_t task) {
    if(!gathering)return;
    if(woken_count==woken_capacity){
        uint64_t capacity=woken_capacity?woken_capacity*2:16;int64_t *grown=realloc(woken,capacity*8);
        if(!grown){unreplayable();gathering=0;return;}
        woken=grown;woken_capacity=capacity;
    }
    woken[woken_count++]=task;
}
void gizlang_replay_batch_end(int where,int64_t point) {
    if(!gathering)return;gathering=0;
    if(!woken_count||gizlang_replay_mode!=GIZLANG_REPLAY_RECORD)return;
    uint8_t type='W',at=(uint8_t)where;emit(&type,1);emit(&at,1);emit(&point,8);emit(&woken_count,8);emit(woken,woken_count*8);
}
int gizlang_replay_deliver(void *scheduler,int where,int64_t point,int idle) {
    // At the log's end, or anything else next, nothing was woken here: an idle
    // point then deadlocks as the recorded run did, unless a task's I/O result
    // is next, which that run had pending.
    Entry *next=peek_or_end();
    if(!next)return 0;
    if(next->type!='W'||next->where!=where||next->point!=point){
        if(idle&&next->type=='R')diverged("every task waits, but the log has a result for one");
        return 0;
    }
    int64_t *ids=(int64_t *)(void *)head.data;uint64_t count=head.length;
    int64_t *copy=malloc(count*8+1);if(!copy)diverged("no memory for a batch");
    memcpy(copy,ids,count*8);consume();
    for(uint64_t i=0;i<count;i++)gizlang_task_wake_id(scheduler,copy[i]);
    free(copy);return 1;
}
int64_t gizlang_replay_clock(Gizlang_Context *context,int64_t now) {
    if(gizlang_replay_mode==GIZLANG_REPLAY_OFF)return now;
    if(gizlang_replay_mode==GIZLANG_REPLAY_RECORD){
        if(!on_main(context)){unreplayable();return now;}
        put_entry(gizlang_task_id_of(context),CLOCK_KIND,0,(const unsigned char *)&now,8);return now;
    }
    if(!on_main(context))diverged("Task.now on another thread");
    int64_t self=gizlang_task_id_of(context);
    for(;;){Entry *next=peek();if(next->type=='R'&&next->task==self)break;gizlang_task_settle(context);}
    if(head.kind!=CLOCK_KIND||head.length!=8)diverged("a different call than Task.now");
    int64_t logged;memcpy(&logged,head.data,8);consume();return logged;
}

static int inputs_fd=-1;
static char *inputs_path;
/* What cannot be noted must not certify: the file emptied loses its first line `s`. Caller holds inputs_lock. */
static void inputs_lost_locked(void) {
    if(inputs_fd>=0){if(ftruncate(inputs_fd,0)){}close(inputs_fd);inputs_fd=-1;}
    else if(inputs_path&&truncate(inputs_path,0)){}
}
/* Kept in the environment: a Gizlang program this one starts notes what it observes in the same file. */
__attribute__((constructor)) static void inputs_start(void) {
    const char *path=getenv("GIZLANG_INPUTS");
    if(!path||!*path)return;
    inputs_path=strdup(path);
    if(!inputs_path)return;
    inputs_fd=open(inputs_path,O_WRONLY|O_APPEND|O_CLOEXEC);
    if(inputs_fd<0){inputs_acquire();inputs_lost_locked();inputs_release();return;}
    char exe[4096];size_t n=gizlang_executable_path(exe,sizeof exe);
    if(!n){inputs_acquire();inputs_lost_locked();inputs_release();return;}
    gizlang_inputs_note('g',-1,exe,n);
}
/* One write of the whole line, so lines of two threads or processes do not mix (O_APPEND). */
/* Whether this process noted a clock or a random number since its last test began: one note a test is enough. */
static int unseen_noted;
void gizlang_inputs_unseen(const char *what) {
    inputs_acquire();
    if(inputs_fd<0||unseen_noted){inputs_release();return;}
    unseen_noted=1;
    inputs_release();
    gizlang_inputs_note('n',-1,what,strlen(what));
}
void gizlang_inputs_note(char kind,int dir,const char *path,size_t length) {
    if(!gizlang_span_ok((uintptr_t)path,(int64_t)length))return;
    inputs_acquire();
    if(inputs_fd<0){inputs_release();return;}
    if(kind=='t')unseen_noted=0;
    char line[2*4096+128];
    int head=snprintf(line,64,"%c %ld ",kind,(long)getpid());
    if(head<0){inputs_release();return;}
    size_t at=(size_t)head>=64?63:(size_t)head;
    if(length>4096)length=4096;
    if(strchr("rliwu",kind)&&!(length&&path[0]=='/')){
        /* The folder of DIR: Linux names it by its /proc link, macOS by F_GETPATH (a buffer of MAXPATHLEN). */
#if defined(__APPLE__)
        if(dir>=0){if(fcntl(dir,F_GETPATH,line+at)!=-1)at+=strlen(line+at);}
#else
        if(dir>=0){char link[32];snprintf(link,sizeof(link),"/proc/self/fd/%d",dir);ssize_t n=readlink(link,line+at,4096);if(n>0)at+=(size_t)n;}
#endif
        else if(getcwd(line+at,4096))at+=strlen(line+at);
        if(length&&at+1<sizeof(line))line[at++]='/';
    }
    if(at+length+1>=sizeof(line))length=sizeof(line)-at-2;
    if(length){memcpy(line+at,path,length);at+=length;}
    line[at++]='\n';
    ssize_t wrote;
    do{wrote=write(inputs_fd,line,at);}while(wrote<0&&errno==EINTR);
    if(wrote!=(ssize_t)at)inputs_lost_locked();
    inputs_release();
}
static void inputs_resolved(const char *path) {
    char real[4096];
    if(realpath(path,real))gizlang_inputs_note('p',-1,real,strlen(real));else gizlang_inputs_note('x',-1,path,strlen(path));
}
void gizlang_inputs_spawn(const char *program,const char *cwd,char *const *env) {
    inputs_acquire();
    int active=inputs_fd>=0&&inputs_path!=NULL;
    int carried=!env;
    if(active&&env){size_t own=strlen(inputs_path);for(char *const *e=env;*e;e++){
        /* The same log, or one beside it (LOG.NAME): its starter joins it to this one (tools/cli/test.giz joinLog). */
        if(!strncmp(*e,"GIZLANG_INPUTS=",15))carried=!strncmp(*e+15,inputs_path,own)&&((*e)[15+own]==0||(*e)[15+own]=='.');
    }}
    inputs_release();
    if(!active)return;
    if(!program||!*program){gizlang_inputs_note('x',-1,"spawn",5);return;}
    /* A child without the variable notes nothing: what it reads is unknown. */
    if(!carried){gizlang_inputs_note('x',-1,program,strlen(program));return;}
    /* execvp's search (gizlang_program_path); a file found after a relative entry, which depends on the folder the
     * child starts in, is unknown. A program written with a slash is noted as written, executable or not. */
    char path[4096];
    const int found=gizlang_program_path(program,cwd,env,path,sizeof path);
    if(found>0||strchr(program,'/'))inputs_resolved(path);else gizlang_inputs_note('x',-1,program,strlen(program));
}
void gizlang_replay_confined(void) {
    inputs_acquire();
    if(inputs_fd>=0){close(inputs_fd);inputs_fd=-1;}
    free(inputs_path);inputs_path=NULL;
    inputs_release();
    if(gizlang_replay_mode==GIZLANG_REPLAY_REPLAY)diverged("an isolated process cannot read its log");
    if(log_fd>=0){gizlang_replay_mode=GIZLANG_REPLAY_OFF;close(log_fd);log_fd=-1;}
}
const char *gizlang_inputs_getenv(const char *name) {
    const char *value=getenv(name);
    inputs_acquire();
    int active=inputs_fd>=0;
    inputs_release();
    if(active){
        char seen[512];
        int n=snprintf(seen,sizeof seen,value?"%s=%.400s":"%s",name,value?value:"");
        if(n<=0)return value;
        if(n>(int)sizeof seen-1)n=(int)sizeof seen-1;
        gizlang_inputs_note('e',-1,seen,(size_t)n);
    }
    return value;
}
void gizlang_inputs_library(const char *path) {
    inputs_acquire();
    int active=inputs_fd>=0;
    inputs_release();
    if(!active)return;
    if(path&&path[0]=='/')gizlang_inputs_note('r',-1,path,strlen(path));else gizlang_inputs_note('x',-1,path?path:"library",path?strlen(path):7);
}
