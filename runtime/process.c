/* One owner for running Gizlang entry points: the process main, the test
 * runner and the live host all open a World, call an entry in an activation
 * that holds the console and the memory limit, and check that every buffer
 * came back. */
#include "process.h"
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <signal.h>
#if defined(__linux__)
#include <sys/prctl.h>
#include <sys/resource.h>
#endif
#if defined(__APPLE__)
#include <sys/resource.h>
#include <sys/sysctl.h>
#include <sys/event.h>
#endif
#include <errno.h>
#include <pthread.h>
#ifdef _WIN32
#include "win32.h"
#else
#include <poll.h>
#include <sys/wait.h>
#include <unistd.h>
#endif
#include <fcntl.h>
#include <time.h>
#include <stdatomic.h>
#include <stddef.h>
#include <uv.h>

static const Gizlang_ServiceLimits process_limits=GIZLANG_PROCESS_LIMITS;
enum { PROCESS_GUARD_POLL_MS=1000 };

#ifdef _WIN32
/* Windows has no fork: no group guard, and no worker to tie to its parent. */
int gizlang_process_lifeline(int descriptors[2]) { (void)descriptors; errno = ENOSYS; return -1; }
int gizlang_process_guard(int descriptor,int cancellation,int group) { (void)descriptor; (void)cancellation; (void)group; errno = ENOSYS; return -1; }
#else
int gizlang_process_lifeline(int descriptors[2]) {
    if(pipe(descriptors))return -1;
    if(fcntl(descriptors[0],F_SETFD,FD_CLOEXEC)<0||fcntl(descriptors[1],F_SETFD,FD_CLOEXEC)<0){
        int error=errno;close(descriptors[0]);close(descriptors[1]);errno=error;return -1;
    }
    return 0;
}
/* One pipe-lifetime poll owner. A forked group guard may leave when its leader
 * dies. An in-process waiter has no external target: it signals itself at EOF. */
static int lifeline_ended(int descriptor,pid_t parent) {
    struct pollfd end={descriptor,POLLIN,0};char byte;
    for(;;){
        if(parent>0&&getppid()!=parent)return 0;
        int ready=poll(&end,1,PROCESS_GUARD_POLL_MS);
        if(ready<0&&errno==EINTR)continue;
        ssize_t read_count=ready>0?read(descriptor,&byte,1):1;
        if(read_count<0&&errno==EINTR)continue;
        if(ready<0||read_count<=0)return 1;
    }
}
typedef struct {int descriptor,cancellation;} ProcessLifeline;
static void *watch_lifeline(void *value) {
    ProcessLifeline watch=*(ProcessLifeline *)value;free(value);
    lifeline_ended(watch.descriptor,0);close(watch.descriptor);
    /* This calling thread is alive in its own process. No reused external
     * PID can become a cancellation target between observation and signal. */
    if(kill(getpid(),watch.cancellation))_exit(2);
    return NULL;
}
int gizlang_process_guard(int descriptor,int cancellation,int group) {
    if(group){
        pid_t leader=getpid();pid_t guard=fork();
        if(guard<0)return -1;
        if(guard>0)return 0;
        for(int fd=0;fd<3;fd++)if(fd!=descriptor)close(fd);
        if(lifeline_ended(descriptor,leader))kill(0,cancellation);
        _exit(0);
    }
    ProcessLifeline *watch=malloc(sizeof(*watch));if(!watch)return -1;
    watch->descriptor=fcntl(descriptor,F_DUPFD_CLOEXEC,0);watch->cancellation=cancellation;
    if(watch->descriptor<0){free(watch);return -1;}
    pthread_attr_t attributes;int error=pthread_attr_init(&attributes);
    if(error){close(watch->descriptor);free(watch);errno=error;return -1;}
    error=pthread_attr_setdetachstate(&attributes,PTHREAD_CREATE_DETACHED);
    pthread_t thread;
    if(!error)error=pthread_create(&thread,&attributes,watch_lifeline,watch);
    pthread_attr_destroy(&attributes);
    if(error){close(watch->descriptor);free(watch);errno=error;return -1;}
    return 0;
}
#endif

int32_t gizlang_process_open(Gizlang_Process *process) {
    /* Broken standard/child pipes are IoErrors, not process termination.
     * libuv restores default signal dispositions in spawned children. */
    signal(SIGPIPE,SIG_IGN);
    process->world=NULL;process->scheduler=NULL;process->exit_on_fault=0;process->services=gizlang_services_create_with_limits(&process_limits);
    if(!process->services)return GIZLANG_SERVICES_MEMORY;
    int32_t error=gizlang_world_services_create(process->services,1,&process->world);
    if(!error&&!(process->scheduler=gizlang_scheduler_create(process->services,process->world))){gizlang_world_services_release(&process->world);error=GIZLANG_SERVICES_MEMORY;}
    if(error)gizlang_services_destroy(&process->services);
    return error;
}
int32_t gizlang_process_close(Gizlang_Process *process) {
    gizlang_scheduler_destroy(process->scheduler);process->scheduler=NULL;
    int32_t error=process->world?gizlang_world_services_release(&process->world):0;
    int32_t destroyed=process->services?gizlang_services_destroy(&process->services):0;
    return error?error:destroyed;
}
/* The World's objects nothing holds any more are freed into CONTEXT's
 * budget, so what is still taken after a call is what it leaked. */
static int32_t collect_world(Gizlang_WorldServices *world,Gizlang_Context *context){
    Gizlang_Heap *heap=gizlang_world_services_heap(world);uint64_t reclaimed=0;
    return heap?gizlang_heap_collect(heap,context,&reclaimed):0;
}
int32_t gizlang_process_call(Gizlang_Process *process,Gizlang_Entry entry,int64_t *result,int64_t *leaked) {
    Gizlang_ServiceCall call;memset(&call,0,sizeof(call));*result=0;*leaked=0;
    int32_t error=gizlang_services_enter(process->world,&call,NULL,0);if(error)return error;
    int64_t limit=gizlang_memory_limit();
    call.context.grants=GIZLANG_GRANT_CONSOLE;call.context.memory_remaining=limit;
    gizlang_scheduler_bind(process->scheduler,&call.context);
    int32_t status=0;*result=entry(&status,&call.context);
    if(status)gizlang_fault_report(&call.context,status);
    /* A program's fault ends its process now: what is still open (a server's tasks, a GPU context, pinned memory, a
     * pool) is the system's to free. The shutdown below waited on it, and a GPU worker hung 14 minutes after its trace,
     * its port silent, until systemd stopped it (2026-10-22). */
    if(status&&process->exit_on_fault){fflush(stdout);printf("runtime R%03d\n",status);fflush(NULL);_Exit(1);}
    gizlang_scheduler_finish(&call.context);
    gizlang_live_release(gizlang_world_services_heap(process->world));
    gizlang_heap_unpin_all(gizlang_world_services_heap(process->world));
    int32_t collected=collect_world(process->world,&call.context);if(!status)status=collected;
    gizlang_memory_settle((int64_t *)&call.context);
    if(!status)*leaked=limit-call.context.memory_remaining;
    int32_t left=gizlang_services_leave(&call);
    return status?status:left;
}
int64_t gizlang_system_root(int32_t *status,Gizlang_Context *context);
int32_t gizlang_process_thread(Gizlang_ThreadRun run,void *box,int64_t *held,int *ran,Gizlang_ThreadHook hook,void *user) {
    Gizlang_Process process;*held=0;*ran=0;
    int32_t status=gizlang_process_open(&process);if(status)return status;
    Gizlang_ServiceCall call;memset(&call,0,sizeof(call));
    status=gizlang_services_enter(process.world,&call,NULL,0);
    if(!status){
        call.context.grants=GIZLANG_GRANT_CONSOLE;call.context.memory_remaining=gizlang_memory_limit();
        gizlang_scheduler_bind(process.scheduler,&call.context);
        int64_t root=gizlang_system_root(&status,&call.context);
        if(!status){
            status=hook(user,&call.context,GIZLANG_THREAD_ENTER);
            /* A faulting thread reports its trace as main does: join returns only the
             * code, so without this a failure inside Task.thread has no line. */
            if(!status){status=run(&call.context,box,root);if(status&&status!=GIZLANG_FAULT_CANCELLED)gizlang_fault_report(&call.context,status);if(!status)status=hook(user,&call.context,GIZLANG_THREAD_RESULT);*ran=status?1:2;}
            int32_t leaving=hook(user,&call.context,GIZLANG_THREAD_LEAVE);if(!status)status=leaving;
        }
        gizlang_scheduler_finish(&call.context);
        gizlang_live_release(gizlang_world_services_heap(process.world));
        gizlang_heap_unpin_all(gizlang_world_services_heap(process.world));
        int32_t collected=collect_world(process.world,&call.context);if(!status)status=collected;
        gizlang_memory_settle((int64_t *)&call.context);
        /* Net: what it allocated and did not free nor share (its result). */
        *held=gizlang_memory_limit()-call.context.memory_remaining;
        int32_t left=gizlang_services_leave(&call);if(!status)status=left;
    }
    int32_t closed=gizlang_process_close(&process);
    return status?status:closed;
}
/* Run one entry in a fresh World. A program's fault ends the process (EXIT_ON_FAULT); a test's returns, so the runner
 * reports it and runs the next test. */
static int32_t run_once(Gizlang_Entry entry,int64_t *result,int64_t *leaked,int exit_on_fault) {
    Gizlang_Process process;*result=0;*leaked=0;
    int32_t status=gizlang_process_open(&process);if(status)return status;
    process.exit_on_fault=exit_on_fault;
    status=gizlang_process_call(&process,entry,result,leaked);
    int32_t closed=gizlang_process_close(&process);
    return status?status:closed;
}
/* One value of the innermost frame's argument description at *at (a letter:
 * i i64, u u64, d f64, b bool, y bytes, s string, v vector; or a record
 * `{Name|field:T,...}`), from slot *slot on. For the trace it is written as
 * `Name{x = 1, s = "a"}`; with replay as Gizlang source, `Name(1, "a")`,
 * and it returns 0 when the value was not kept exactly. */
static int write_value(FILE *out,const Gizlang_Context *context,const char **at,int *slot,int replay) {
    const char *p=*at;int exact=1;
    if(*p=='{'){
        const char *bar=strchr(p,'|');if(!bar)return 0;
        fprintf(out,"%.*s%c",(int)(bar-p-1),p+1,replay?'(':'{');p=bar+1;
        for(int first=1;*p&&*p!='}';first=0){
            const char *colon=strchr(p,':');if(!colon)return 0;
            if(!first)fputs(", ",out);
            if(!replay)fprintf(out,"%.*s = ",(int)(colon-p),p);
            p=colon+1;exact&=write_value(out,context,&p,slot,replay);
            if(*p==',')p++;
        }
        if(*p=='}')p++;
        fputc(replay?')':'}',out);*at=p;return exact;
    }
    char type=*p++;*at=p;
    if(*slot>=GIZLANG_TRACE_ARGUMENTS)return 0;
    int64_t bits=context->argument_bits[(*slot)++];const char *text=context->argument_text[*slot-1];
    if(type=='s'){
        int shown=bits<GIZLANG_TRACE_TEXT_BYTES?(int)bits:GIZLANG_TRACE_TEXT_BYTES;fputc('"',out);
        for(int c=0;c<shown;c++){
            unsigned char ch=(unsigned char)text[c];
            if(ch=='"'||ch=='\\')fputc('\\',out);
            if(ch<32||ch>126){exact=0;ch='?';}
            fputc(ch,out);
        }
        fputc('"',out);if(bits>GIZLANG_TRACE_TEXT_BYTES){exact=0;if(!replay)fprintf(out,"... (%lld bytes)",(long long)bits);}
        return exact;
    }
    if(type=='y'){fprintf(out,"%lld bytes",(long long)bits);return 0;}
    if(type=='v'&&(*p=='i'||*p=='u'||*p=='d')){
        /* A Vec of 8-byte numbers: its first four items (compiler/llvm.giz
         * captureValue); exact when that is all of them. */
        char item=*p++;*at=p;int64_t shown=bits<4?bits:4;fputc('[',out);
        for(int64_t k=0;k<shown;k++){
            int64_t word;memcpy(&word,text+8*k,sizeof(word));if(k)fputs(", ",out);
            if(item=='i')fprintf(out,"%lld",(long long)word);
            else if(item=='u')fprintf(out,replay?"%lluu":"%llu",(unsigned long long)word);
            else{double number;memcpy(&number,&word,sizeof(number));char digits[40];snprintf(digits,sizeof(digits),"%.17g",number);fputs(digits,out);if(replay&&!strpbrk(digits,".eEn"))fputs(".0",out);}
        }
        if(bits>4){if(!replay)fprintf(out,", ... (%lld items)",(long long)bits);fputc(']',out);return 0;}
        fputc(']',out);return bits>0;
    }
    if(type=='v'){fprintf(out,"%lld items",(long long)bits);return 0;}
    if(type=='b'){fputs(bits?"true":"false",out);return 1;}
    if(type=='u'){fprintf(out,replay?"%lluu":"%llu",(unsigned long long)bits);return 1;}
    if(type=='d'){
        double value;memcpy(&value,&bits,sizeof(value));
        if(value!=value){fputs("nan",out);return 0;}
        if(value>1.7976931348623157e308){fputs("inf",out);return 1;}
        if(value<-1.7976931348623157e308){fputs("-inf",out);return 1;}
        char number[40];snprintf(number,sizeof(number),"%.17g",value);fputs(number,out);
        if(replay&&!strpbrk(number,".eEn"))fputs(".0",out);
        return 1;
    }
    fprintf(out,"%lld",(long long)bits);return 1;
}
/* The innermost frame's arguments, `name = value, ...` for the trace or the
 * call's arguments for replay; returns whether every one was kept exactly. */
static int write_arguments(FILE *out,const Gizlang_Context *context,int replay) {
    const char *at=context->arguments;int slot=0,exact=1;
    for(int first=1;at&&*at;first=0){
        if(*at=='*'){exact=0;break;}
        const char *colon=strchr(at,':');if(!colon)return 0;
        if(!first)fputs(", ",out);
        if(!replay)fprintf(out,"%.*s = ",(int)(colon-at),at);
        at=colon+1;exact&=write_value(out,context,&at,&slot,replay);
        if(*at==',')at++;
    }
    return exact;
}
/* `gizlang: replay: function testReplayF(): void { f(5); }`:
 * the faulting call as a test that repeats it, when its arguments were kept
 * and the frame is a named function (a closure or receiver function is not). */
static void print_replay(const Gizlang_Context *context) {
    if(!context->traced||!context->arguments)return;
    const char *name=context->trace[0];if(strpbrk(name," ."))return;
    char *call=NULL;size_t size=0;
#ifdef _WIN32
    /* UCRT has no open_memstream: the arguments go through a temporary file. */
    FILE *out=tmpfile();if(!out)return;
    int exact=write_arguments(out,context,1);size=(size_t)ftell(out);rewind(out);
    call=malloc(size+1);if(!call){fclose(out);return;}
    size=fread(call,1,size,out);call[size]=0;fclose(out);
#else
    FILE *out=open_memstream(&call,&size);if(!out)return;
    int exact=write_arguments(out,context,1);fclose(out);
#endif
    if(exact)fprintf(stderr,"gizlang: replay: function testReplay%c%s(): void { %s(%s); }\n",
                     name[0]>='a'&&name[0]<='z'?name[0]-32:name[0],name+1,name,call);
    free(call);
}
/* The source file of a one-file program, which its frames do not name (compiler/llvm.giz frameFile): the CLI that ran it
 * says it in GIZLANG_SOURCE, which gizlang_run_main takes away so that no program it starts inherits it. */
static char *source_name;
static void take_source_name(void) {
    const char *given=getenv("GIZLANG_SOURCE");
    if(!given||!*given)return;
    source_name=strdup(given);
#ifdef _WIN32
    _putenv("GIZLANG_SOURCE=");
#else
    unsetenv("GIZLANG_SOURCE");
#endif
}
/* What each fault is, after its code on the report's first line (docs/reference/language.md). */
static const char *fault_name(int32_t status) {
    switch(status){
    case 1:return "index out of bounds";case 2:return "division by zero";case 3:return "integer overflow or conversion";
    case 4:return "assertion failed";case 5:return "shift out of range";case 6:return "console";case 7:return "ensures failed";
    case 9:return "stack exhausted";case 10:return "no variant matched";case 11:return "memory limit";
    case 12:return "task cancelled";case 13:return "deadlock";case 14:return "used after it ended or closed";
    default:return "fault";
    }
}
static int census_to_stderr(void *user,const char *bytes,size_t n){(void)user;return fwrite(bytes,1,n,stderr)==n;}
/* After a memory-limit fault's stack, where the memory went (Memory.census): what the process holds, the World's
 * objects by type and the blocks by size, from static storage. Only the first such report prints one: each thread past
 * the limit reports its fault, and a server's log would repeat it. A server's R011 named only the statement that asked
 * last, not what held the memory (a COPY of 2M rows, 2026-10-23). */
static void print_census(const Gizlang_Context *context){
    static _Atomic int printed;
    if(atomic_exchange(&printed,1))return;
    fprintf(stderr,"gizlang: census: limit %lld resident %lld\n",(long long)gizlang_memory_limit(),(long long)gizlang_memory_resident());
    gizlang_memory_census_fault((Gizlang_Context *)context,8,census_to_stderr,NULL);
    fflush(stderr);
}
/* On stderr, as Node prints a stack: what failed (an uncaught throw by its text), then the faulting call path from the
 * innermost frame, each `at NAME (FILE:LINE)` by declaration name, the names diagnostics and edits use. The innermost
 * frame also shows its arguments. FILE is after the name's zero byte (compiler/llvm.giz frameName), or the program's
 * own file; LINE is the file line (runtime/format.c gizlang_fault_frame).
 *
 *     gizlang: R001 index out of bounds
 *         at inner (a.giz:7) (xs = [1, 2, 3], i = 5)
 *         at main (a.giz:12) */
void gizlang_fault_report(const Gizlang_Context *context,int32_t status) {
    if(context->traced<=0)return;
    fflush(stdout);
    if(gizlang_thrown_length>=0){
        const int kept=gizlang_thrown_length<GIZLANG_THROWN_BYTES?(int)gizlang_thrown_length:GIZLANG_THROWN_BYTES;
        fprintf(stderr,"gizlang: R%03d thrown %.*s%s\n",status,kept,gizlang_thrown_text,gizlang_thrown_length>kept?"...":"");
        gizlang_thrown_length=-1;
    } else fprintf(stderr,"gizlang: R%03d %s\n",status,fault_name(status));
    int64_t shown=context->traced<GIZLANG_TRACE?context->traced:GIZLANG_TRACE;
    for(int64_t i=0;i<shown;i++){
        const char *file=context->trace[i]+strlen(context->trace[i])+1;
        if(!*file&&source_name)file=source_name;
        fprintf(stderr,"    at %s",context->trace[i]);
        if(*file&&context->lines[i]>0)fprintf(stderr," (%s:%lld)",file,(long long)context->lines[i]);
        else if(*file)fprintf(stderr," (%s)",file);
        else if(context->lines[i]>0)fprintf(stderr," (line %lld)",(long long)context->lines[i]);
        if(i==0&&context->arguments){fputs(" (",stderr);write_arguments(stderr,context,0);fputc(')',stderr);}
        fputc('\n',stderr);
    }
    if(context->traced>shown)fprintf(stderr,"    ... %lld more\n",(long long)(context->traced-shown));
    print_replay(context);
    if(status==GIZLANG_FAULT_MEMORY)print_census(context);
}
/* The exit status of main's result: a number main's low byte, as exit() takes it; 0 for a void main (KIND 0). */
int gizlang_main_status(int64_t bits,int32_t kind) { return kind==0?0:(int)(bits&255); }
/* A process main exits with its result, or prints `runtime RNNN` and exits 1. Bytes
 * still taken when main returns are a compiler defect: exit 70. */
#ifdef _WIN32
static int run_workers(void) {
    const char *text=getenv("GIZLANG_WORKERS");if(!text||getenv("GIZLANG_WORKER"))return 0;
    if((strcmp(text,"auto")==0?(long)gizlang_cpus():strtol(text,NULL,10))<2)return 0;
    fprintf(stderr,"gizlang: GIZLANG_WORKERS runs workers by fork, which Windows does not have\n");exit(2);
}
#else
static pid_t *workers;static int worker_count;
static void forward(int signal){for(int i=0;i<worker_count;i++)if(workers[i]>0)kill(workers[i],signal);}
/* GIZLANG_WORKERS=N (or `auto`, one per CPU) runs main in N processes, as
 * nginx runs workers: each has its own memory and event loop, and listening
 * sockets share their port (io.c). The parent forwards SIGINT and SIGTERM,
 * waits, and exits with the first failure. 0 in a worker or with no workers. */
static int run_workers(void) {
    const char *text=getenv("GIZLANG_WORKERS");if(!text||getenv("GIZLANG_WORKER"))return 0;
    long count=strcmp(text,"auto")==0?(long)gizlang_cpus():strtol(text,NULL,10);
    if(count<2)return 0;if(count>1024)count=1024;
    workers=calloc((size_t)count,sizeof(*workers));if(!workers)return 0;
#if !defined(__linux__)
    int lifeline[2];
    if(gizlang_process_lifeline(lifeline)){perror("gizlang: worker lifeline");exit(2);}
#endif
    setenv("GIZLANG_WORKER","1",1);fflush(NULL);pid_t parent=getpid();
    for(worker_count=0;worker_count<count;worker_count++){
        pid_t pid=fork();
        if(pid==0){
#if defined(__linux__)
            if(prctl(PR_SET_PDEATHSIG,SIGTERM))_exit(2);
#else
            close(lifeline[1]);if(gizlang_process_guard(lifeline[0],SIGTERM,0))_exit(2);close(lifeline[0]);
#endif
            if(getppid()!=parent)_exit(1);free(workers);workers=NULL;worker_count=0;return 0;
        }
        if(pid<0)break;
        workers[worker_count]=pid;
    }
    signal(SIGINT,forward);signal(SIGTERM,forward);
#if !defined(__linux__)
    close(lifeline[0]);
#endif
    int code=0;
    for(int left=worker_count;left>0;left--){
        int state;pid_t done=wait(&state);if(done<0)break;
        int exit_code=WIFEXITED(state)?WEXITSTATUS(state):128+WTERMSIG(state);
        if(exit_code&&!code)code=exit_code;
    }
    exit(code);
}
#endif
void gizlang_isolate_if_asked(const char *code, int input, int output);
void gizlang_limits_enter_if_asked(void);
#if defined(__linux__)
#include <execinfo.h>
#include <stdint.h>
#include <sys/time.h>
#include <sys/syscall.h>
/* GIZLANG_PROFILE=FILE: a sampling profile without perf (perf_event_paranoid 4 refuses perf to a user). SIGPROF comes
 * GIZLANG_PROFILE_HZ times a second of the process's CPU time (997 by default) to the thread that spent it, and the
 * handler appends that thread's stack to FILE with one write(2): u64 words of the address count, the thread id, the
 * CLOCK_MONOTONIC and CLOCK_PROCESS_CPUTIME_ID nanoseconds, then the return addresses. The process timer signals at most
 * once a tick however many threads run, so the samples are shares, not CPU time: 12 busy threads gave a tenth of their
 * CPU time in samples. The two clocks give how many threads were busy between two samples, and the time and thread
 * what ran then (tools/perf/profile.giz --timeline): a serial stretch has no other measure. FILE starts with
 * "gizlang-profile 2 HZ", the process's /proc/self/maps and "samples", so tools/perf/profile.giz names each
 * address by the file it was loaded from. A "%p" in FILE is the process id, so the workers of a cluster (each the same
 * program, started with the same environment) write files of their own instead of truncating one another's. */
static int profile_fd=-1;
static void profile_sample(int sig,siginfo_t *info,void *context){
    (void)sig;(void)info;(void)context;int saved=errno;void *frames[96];int n=backtrace(frames,96);
    /* frames[0] is this handler; the rest are the interrupted stack, from the signal frame up. */
    if(n>1){uint64_t record[100];struct timespec now,cpu;clock_gettime(CLOCK_MONOTONIC,&now);clock_gettime(CLOCK_PROCESS_CPUTIME_ID,&cpu);
        record[0]=(uint64_t)(n-1);record[1]=(uint64_t)syscall(SYS_gettid);record[2]=(uint64_t)now.tv_sec*1000000000u+(uint64_t)now.tv_nsec;
        record[3]=(uint64_t)cpu.tv_sec*1000000000u+(uint64_t)cpu.tv_nsec;
        for(int i=1;i<n;i++)record[i+3]=(uint64_t)(uintptr_t)frames[i];if(write(profile_fd,record,(size_t)(n+3)*8)<0){}}
    errno=saved;
}
static void gizlang_profile_if_asked(void){
    const char *given=getenv("GIZLANG_PROFILE");if(!given||!*given)return;
    char path[4096];size_t at=0;
    for(const char *c=given;*c&&at+24<sizeof path;c++){
        if(c[0]=='%'&&c[1]=='p'){at+=(size_t)snprintf(path+at,sizeof path-at,"%ld",(long)getpid());c++;}else{path[at++]=*c;}
    }
    path[at]=0;
    profile_fd=open(path,O_WRONLY|O_CREAT|O_TRUNC|O_APPEND|O_CLOEXEC,0644);if(profile_fd<0)return;
    long hz=997;const char *rate=getenv("GIZLANG_PROFILE_HZ");if(rate&&atol(rate)>0)hz=atol(rate);
    char head[64];int headed=snprintf(head,sizeof head,"gizlang-profile 2 %ld\n",hz);if(write(profile_fd,head,(size_t)headed)<0){}
    int maps=open("/proc/self/maps",O_RDONLY);if(maps>=0){char buf[65536];ssize_t got;while((got=read(maps,buf,sizeof buf))>0){if(write(profile_fd,buf,(size_t)got)<0){}}close(maps);}
    const char tail[]="samples\n";if(write(profile_fd,tail,sizeof tail-1)<0){}
    void *warm[4];backtrace(warm,4);  /* loads the unwinder now, never inside the handler */
    struct sigaction action;memset(&action,0,sizeof action);action.sa_sigaction=profile_sample;action.sa_flags=SA_SIGINFO|SA_RESTART;sigemptyset(&action.sa_mask);sigaction(SIGPROF,&action,NULL);
    struct itimerval timer;timer.it_interval.tv_sec=0;timer.it_interval.tv_usec=(suseconds_t)(1000000/hz);if(timer.it_interval.tv_usec<1)timer.it_interval.tv_usec=1;timer.it_value=timer.it_interval;setitimer(ITIMER_PROF,&timer,NULL);
}
#else
static void gizlang_profile_if_asked(void){}
#endif
/* A child that gizlang_io_spawn starts on Linux or macOS runs this executable first, as
 * `gizlang:exec-child:PARENT PROGRAM ARGS...`, and becomes PROGRAM with exec. So a child ends with the process that
 * started it, also when that one is killed (SIGKILL, OOM). Before, a killed test left its servers running for hours
 * (2026-10-23). On Linux it takes the parent-death signal, which exec keeps. It runs before every other constructor
 * (priority 101; glibc and dyld give a constructor argc and argv): one of them set the file pool size in the
 * environment the program got, another opened the program's replay log. Windows needs none of this: libuv puts each
 * child in its job object, which ends the child when this process ends. */
extern int gizlang_spawn_dies_with_parent;
#if defined(__linux__) && defined(__GLIBC__)
__attribute__((constructor(101))) static void exec_child(int argc,char **argv) {
    static const char mark[]="gizlang:exec-child:";
    if(argc<3||!argv||!argv[0]||strncmp(argv[0],mark,sizeof mark-1)!=0)return;
    pid_t parent=(pid_t)strtol(argv[0]+sizeof mark-1,NULL,10);
    if(prctl(PR_SET_PDEATHSIG,SIGTERM)||getppid()!=parent)_exit(1);
    execvp(argv[1],argv+2);
    fprintf(stderr,"gizlang: %s: %s\n",argv[1],strerror(errno));_exit(127);
}
#elif defined(__APPLE__)
/* macOS has no parent-death signal. The child forks a guard, which leaves at once so that launchd adopts it (a program
 * that waits for all its children must not wait for it), and then becomes PROGRAM with the same pid. The guard waits
 * with kqueue for the exit of the parent or of the program; when the parent ends first, the program gets SIGTERM. */
static void guard_child(pid_t parent,pid_t program) {
    long most=sysconf(_SC_OPEN_MAX);if(most<0||most>65536)most=65536;
    for(int fd=0;fd<most;fd++)close(fd);  /* the program's pipes end when the program ends */
    int queue=kqueue();if(queue<0)_exit(0);
    struct kevent watch;
    EV_SET(&watch,program,EVFILT_PROC,EV_ADD|EV_ONESHOT,NOTE_EXIT,0,NULL);
    if(kevent(queue,&watch,1,NULL,0,NULL)<0)_exit(0);  /* the program has ended */
    EV_SET(&watch,parent,EVFILT_PROC,EV_ADD|EV_ONESHOT,NOTE_EXIT,0,NULL);
    int orphaned=kevent(queue,&watch,1,NULL,0,NULL)<0;  /* ESRCH: the parent has ended */
    struct kevent fired;
    while(!orphaned){
        if(kevent(queue,NULL,0,&fired,1,NULL)<0){if(errno==EINTR)continue;_exit(0);}
        if((pid_t)fired.ident==program)_exit(0);
        orphaned=1;
    }
    /* No kill once the program's own exit is queued: its pid may be reused. */
    struct timespec now={0,0};
    if(kevent(queue,NULL,0,&fired,1,&now)>0&&(pid_t)fired.ident==program)_exit(0);
    kill(program,SIGTERM);_exit(0);
}
__attribute__((constructor(101))) static void exec_child(int argc,char **argv) {
    static const char mark[]="gizlang:exec-child:";
    if(argc<3||!argv||!argv[0]||strncmp(argv[0],mark,sizeof mark-1)!=0)return;
    pid_t parent=(pid_t)strtol(argv[0]+sizeof mark-1,NULL,10);
    if(getppid()!=parent)_exit(1);
    pid_t program=getpid();pid_t helper=fork();
    if(helper<0)_exit(2);
    if(helper==0){pid_t guard=fork();if(guard==0)guard_child(parent,program);_exit(guard<0?2:0);}
    int state;while(waitpid(helper,&state,0)<0&&errno==EINTR){}
    if(!WIFEXITED(state)||WEXITSTATUS(state)!=0)_exit(2);
    execvp(argv[1],argv+2);
    fprintf(stderr,"gizlang: %s: %s\n",argv[1],strerror(errno));_exit(127);
}
#endif
int gizlang_run_main(Gizlang_Entry entry,int32_t kind,int argc,char **argv) {
    gizlang_spawn_dies_with_parent=1;
    gizlang_limits_enter_if_asked();  /* before any of its code: nothing starts outside */
    /* GIZLANG_ISOLATE_CODE: the folder under its working directory the spawner wrote its loadable units to (the agent's
     * code mode: a JavaScript unit compiled outside), executable and read-only inside; none by default. */
    gizlang_isolate_if_asked(getenv("GIZLANG_ISOLATE_CODE"), -1, -1);  /* before any thread: unshare needs one */
    run_workers();
#if defined(__APPLE__)
    /* macOS starts a process with 256 descriptors, which a server's threads use up before one client comes (GizDB
     * failed with EMFILE): the soft bound rises to the hard one, at most what the kernel gives a process. */
    {
        struct rlimit files;int most=0;size_t size=sizeof most;
        if(!getrlimit(RLIMIT_NOFILE,&files)&&!sysctlbyname("kern.maxfilesperproc",&most,&size,NULL,0)){
            rlim_t want=files.rlim_max<(rlim_t)most?files.rlim_max:(rlim_t)most;
            if(want>files.rlim_cur){files.rlim_cur=want;setrlimit(RLIMIT_NOFILE,&files);}
        }
    }
#elif defined(__linux__)
    /* Linux starts a process (a shell's, systemd's) with a soft bound of 1024 under a hard one of 524288 or more: GizDB's
     * connections that wait on busy loops filled it, and every new one failed with EMFILE (ClickBench at 2.6 GB). */
    {
        struct rlimit files;
        if(!getrlimit(RLIMIT_NOFILE,&files)&&files.rlim_max>files.rlim_cur){files.rlim_cur=files.rlim_max;setrlimit(RLIMIT_NOFILE,&files);}
    }
#endif
    gizlang_profile_if_asked();
    take_source_name();
#ifdef _WIN32
    argv=gizlang_win32_utf8_arguments(&argc);
    if(!argv){perror("giz");return 1;}
#endif
    gizlang_system_arguments(argc>0?argc-1:0,argv+(argc>0));
    int64_t result,leaked;int32_t status=run_once(entry,&result,&leaked,1);
    if(status){fflush(stdout);printf("runtime R%03d\n",status);return 1;}
    if(leaked){fflush(stdout);fprintf(stderr,"gizlang: %lld bytes not freed\n",(long long)leaked);return 70;}
    return gizlang_main_status(result,kind);
}
/* A test takes at most this long (tests/db/run.giz ran 33 minutes with no verdict). A slower one fails as
 * `over`, and its worker stops: the worker's later tests print no line, and the cli calls the verdict incomplete. */
#define TEST_MOST_SECONDS 10
#ifndef _WIN32
static char over_line[512];static int over_length,over_out=-1;
/* The start of the running test and the compile time before it (ns): the limit leaves out the time the test waited on
 * kernel compiles (gizlang_function_compile_ns), so it measures the test, not the compiler. */
static int64_t test_began_ns,test_compiled_ns;
static void over(int signal_number) {
    (void)signal_number;
    const int64_t spent=gizlang_clock_ns()-test_began_ns-(gizlang_function_compile_ns()-test_compiled_ns);
    const int64_t left=(int64_t)TEST_MOST_SECONDS*1000000000-spent;
    if(left>0){alarm((unsigned)(left/1000000000+1));return;}
    if(over_out>=0&&over_length>0){ssize_t wrote=write(over_out,over_line,(size_t)over_length);(void)wrote;}
    _exit(1);
}
#endif
/* One test in its own World, its output (prints and a fault's trace) caught
 * in CAUGHT and kept only for a failure. Its line, `ok|fail FINGERPRINT
 * MILLISECONDS [reason]`, a tab and its NAME last (a vitest test's name has
 * spaces), then the caught output as `| ` lines, go to OUT. */
static int run_test(FILE *out,int caught,const Gizlang_Test *test) {
    fflush(stdout);fflush(stderr);
    int saved_out=dup(1),saved_err=dup(2);
    if(ftruncate(caught,0)){}lseek(caught,0,SEEK_SET);dup2(caught,1);dup2(caught,2);
#ifndef _WIN32
    over_length=snprintf(over_line,sizeof over_line,"fail %lld %d over %d s: split it\t%s\n",
        (long long)test->fingerprint,TEST_MOST_SECONDS*1000,TEST_MOST_SECONDS,test->name);
    if(over_length>=(int)sizeof over_line)over_length=(int)sizeof over_line-1;
    over_out=fileno(out);test_began_ns=gizlang_clock_ns();test_compiled_ns=gizlang_function_compile_ns();
    signal(SIGALRM,over);alarm(TEST_MOST_SECONDS);
#endif
    const int64_t compiled_before=gizlang_function_compile_ns();
    struct timespec start,end;clock_gettime(CLOCK_MONOTONIC,&start);
    int64_t result,leaked;int32_t status=run_once(test->run,&result,&leaked,0);
#ifndef _WIN32
    alarm(0);
#endif
    clock_gettime(CLOCK_MONOTONIC,&end);
    fflush(stdout);fflush(stderr);dup2(saved_out,1);dup2(saved_err,2);close(saved_out);close(saved_err);
    long long ms=(long long)(end.tv_sec-start.tv_sec)*1000+(end.tv_nsec-start.tv_nsec)/1000000;
    const char *name=test->name;long long fingerprint=(long long)test->fingerprint;
    /* `compile MILLISECONDS`, a tab and NAME: the time the test waited on kernel compiles, which its limit left out. */
    const long long compiled=(long long)((gizlang_function_compile_ns()-compiled_before)/1000000);
    if(compiled>0)fprintf(out,"compile %lld\t%s\n",compiled,name);
    if(!status&&result&&!leaked){fprintf(out,"ok %lld %lld\t%s\n",fingerprint,ms,name);return 0;}
    if(status)fprintf(out,"fail %lld %lld R%03d\t%s\n",fingerprint,ms,status,name);
    else if(!result)fprintf(out,"fail %lld %lld false\t%s\n",fingerprint,ms,name);
    else fprintf(out,"fail %lld %lld leaked %lld\t%s\n",fingerprint,ms,(long long)leaked,name);
    lseek(caught,0,SEEK_SET);FILE *text=fdopen(dup(caught),"r");char line[4096];int start_of_line=1;
    while(text&&fgets(line,sizeof line,text)){fprintf(out,"%s%s",start_of_line?"| ":"",line);start_of_line=strchr(line,'\n')!=NULL;}
    if(!start_of_line)fputc('\n',out);
    if(text)fclose(text);
    return 1;
}
/* argv[1], when given, selects tests by position ('1' runs one). The
 * selected tests run in up to one worker process per CPU, each test in its
 * own World; a worker's lines reach stdout whole, in test order per worker.
 * The fingerprints are also in the IR (compiler/entry.giz emitTests). */
int gizlang_test_main(int argc,char **argv,const Gizlang_Test *tests,int32_t count) {
    gizlang_spawn_dies_with_parent=1;
    take_source_name();
    gizlang_function_compile_foreground=1;  /* a test waits on its kernels: no idle priority */
    const char *selection=argc>1?argv[1]:NULL;size_t selected=selection?strlen(selection):0;
    int32_t chosen[count>0?count:1];int32_t picked=0;
    for(int32_t i=0;i<count;i++)if(!selection||((size_t)i<selected&&selection[i]=='1'))chosen[picked++]=i;
#if defined(_WIN32) || defined(__APPLE__)
    /* No fork: the tests run here, one after another, each in its own World. A macOS child forked without exec
     * cannot reach system services (XPC), so Metal could not compile a kernel there. */
    FILE *scratch=tmpfile();if(!scratch){perror("tmpfile");return 2;}
    int failed=0;
    for(int32_t k=0;k<picked;k++){failed+=run_test(stdout,fileno(scratch),&tests[chosen[k]]);fflush(stdout);}
    fclose(scratch);return failed?1:0;
#else
    int64_t workers=gizlang_cpus();if(workers>picked)workers=picked;if(workers<1)workers=1;
    int pipes[workers][2];pid_t pids[workers];
    for(int64_t w=0;w<workers;w++){
        if(pipe(pipes[w])){perror("pipe");return 2;}
        fflush(stdout);fflush(stderr);
        pids[w]=fork();
        if(pids[w]<0){perror("fork");return 2;}
        if(pids[w]==0){
            for(int64_t other=0;other<=w;other++)if(other!=w)close(pipes[other][0]);
            close(pipes[w][0]);FILE *out=fdopen(pipes[w][1],"w");FILE *scratch=tmpfile();
            if(!out||!scratch)_exit(2);
            int failures=0;
            for(int32_t k=(int32_t)w;k<picked;k+=(int32_t)workers){failures+=run_test(out,fileno(scratch),&tests[chosen[k]]);fflush(out);}
            fclose(out);_exit(failures?1:0);
        }
        close(pipes[w][1]);
    }
    int failures=0;char buffer[65536];
    for(int64_t w=0;w<workers;w++){
        ssize_t got;while((got=read(pipes[w][0],buffer,sizeof buffer))>0)fwrite(buffer,1,(size_t)got,stdout);
        close(pipes[w][0]);int state;waitpid(pids[w],&state,0);
        if(!WIFEXITED(state)||WEXITSTATUS(state))failures=1;
    }
    fflush(stdout);return failures?1:0;
#endif
}

/* Process signals as a stream a task reads (gizlang:system System.signals),
 * not as handlers: a server waits for TERM in a task and checkpoints before it
 * exits. The first subscription to a signal installs one handler for it. The
 * handler only counts the signal and completes the operation each parked
 * reader left (uv_async_send, which a signal handler may call); the reader's
 * event loop then wakes its task. So no language code runs in the handler,
 * and a signal that comes while no task reads stays counted for the next read.
 *
 * Why not signalfd: it needs the signal blocked in every thread from process
 * start, and threads the runtime does not start (libuv's pool, a host
 * program's) keep it unblocked, so the kernel may kill the process there. */
/* Language ids are the Linux numbers (sdk/core/system.giz HUP..WINCH); the platform's come from <signal.h>. Every signal a
 * handler may catch, as Node's process.on takes them (signal-exit subscribes to ABRT, ALRM, XCPU, PWR... and
 * foreground-child does so without a try: tap stopped at the first refused one, 10/16), except KILL and STOP, which no
 * handler catches, CHLD, which libuv's uv_spawn handles, and the faults (ILL, BUS, FPE, SEGV): after a handler returns
 * the kernel runs the faulting instruction again, so a counted fault would never end. */
static int platform_signal(int64_t id) {
#ifdef _WIN32
    /* The C runtime raises only these two from a console (Ctrl+C; a close or shutdown ends the process). */
    return id == 2 ? SIGINT : id == 15 ? SIGTERM : 0;
#else
    switch (id) {
        case 1: return SIGHUP; case 2: return SIGINT; case 3: return SIGQUIT; case 5: return SIGTRAP; case 6: return SIGABRT;
        case 10: return SIGUSR1; case 12: return SIGUSR2; case 13: return SIGPIPE; case 14: return SIGALRM; case 15: return SIGTERM;
        case 18: return SIGCONT; case 20: return SIGTSTP; case 21: return SIGTTIN; case 22: return SIGTTOU; case 23: return SIGURG;
        case 24: return SIGXCPU; case 25: return SIGXFSZ; case 26: return SIGVTALRM; case 27: return SIGPROF; case 28: return SIGWINCH;
        case 31: return SIGSYS;
#ifdef SIGSTKFLT
        case 16: return SIGSTKFLT;
#endif
#ifdef SIGIO
        case 29: return SIGIO;
#endif
#ifdef SIGPWR
        case 30: return SIGPWR;
#endif
        default: return 0;
    }
#endif
}
enum { IDS = 32, SUBSCRIPTIONS = 64 };  /* language ids are the Linux numbers; WINCH is 28 */
/* Signals counted since the process started, by language id. */
static _Atomic uint64_t arrived[IDS];
static atomic_flag installing = ATOMIC_FLAG_INIT;
static _Atomic uint32_t installed;  /* bit per language id */
typedef struct {
    _Atomic int used;
    uint32_t ids;               /* bit per language id this subscription reads */
    uint64_t taken[IDS];        /* arrived[id] when this subscription last took one */
    _Atomic(Gizlang_IOOp *) parked;  /* the operation of its parked reader */
    Gizlang_TaskDefer defer;    /* closes it when the task that opened it ends */
    uint32_t generation;
} Subscription;
static Subscription subscriptions[SUBSCRIPTIONS];

static void arrive(int platform) {
    int saved = errno;
#ifdef _WIN32
    signal(platform, arrive);  /* the C runtime resets a handler to SIG_DFL before it calls it */
#endif
    for (int64_t id = 0; id < IDS; id++) {
        if (platform_signal(id) != platform) continue;
        atomic_fetch_add(&arrived[id], 1);
        for (int i = 0; i < SUBSCRIPTIONS; i++) {
            if (!atomic_load(&subscriptions[i].used) || !(subscriptions[i].ids & (1u << id))) continue;
            Gizlang_IOOp *parked = atomic_exchange(&subscriptions[i].parked, NULL);
            if (parked) gizlang_io_signal(parked);
        }
    }
    errno = saved;
}
static int install(uint32_t ids) {
    while (atomic_flag_test_and_set(&installing)) {}
    int error = 0;
    for (int64_t id = 0; id < IDS && !error; id++) {
        if (!(ids & (1u << id)) || (atomic_load(&installed) & (1u << id))) continue;
#ifdef _WIN32
        if (!platform_signal(id)) error = UV_ENOSYS;
        else if (signal(platform_signal(id), arrive) == SIG_ERR) error = -errno;
        else atomic_fetch_or(&installed, 1u << id);
#else
        struct sigaction action; memset(&action, 0, sizeof action);
        action.sa_handler = arrive; action.sa_flags = SA_RESTART; sigemptyset(&action.sa_mask);
        if (sigaction(platform_signal(id), &action, NULL)) error = -errno;
        else atomic_fetch_or(&installed, 1u << id);
#endif
    }
    atomic_flag_clear(&installing);
    return error;
}
static int64_t handle_of(int index) { return (int64_t)subscriptions[index].generation << 8 | (int64_t)(index + 1); }
static Subscription *find(int64_t handle) {
    int64_t index = (handle & 0xff) - 1;
    if (handle <= 0 || index < 0 || index >= SUBSCRIPTIONS) return NULL;
    Subscription *subscription = &subscriptions[index];
    if (!atomic_load(&subscription->used) || (int64_t)subscription->generation != handle >> 8) return NULL;
    return subscription;
}
static void close_subscription(Subscription *subscription) {
    subscription->ids = 0; subscription->generation++;
    /* A reader parked in another task wakes and finds the subscription closed. */
    Gizlang_IOOp *parked = atomic_exchange(&subscription->parked, NULL);
    if (parked) gizlang_io_signal(parked);
    atomic_store(&subscription->used, 0);
}
static void ended(Gizlang_Context *context, Gizlang_TaskDefer *defer) {
    (void)context;
    close_subscription((Subscription *)((char *)defer - offsetof(Subscription, defer)));
}
/* A subscription to the signals in IDS (a bit per language id): a handle, or a negative error. */
int64_t gizlang_system_signals(int32_t *status, Gizlang_Context *context, int64_t ids) {
    (void)status;
    if (ids <= 0 || ids >= ((int64_t)1 << IDS)) return UV_EINVAL;
    for (int64_t id = 0; id < IDS; id++) if ((ids & ((int64_t)1 << id)) && !platform_signal(id)) return UV_EINVAL;
    for (int i = 0; i < SUBSCRIPTIONS; i++) {
        int unused = 0;
        if (!atomic_compare_exchange_strong(&subscriptions[i].used, &unused, 1)) continue;
        Subscription *subscription = &subscriptions[i];
        subscription->ids = (uint32_t)ids; atomic_store(&subscription->parked, NULL);
        for (int64_t id = 0; id < IDS; id++) subscription->taken[id] = atomic_load(&arrived[id]);
        int error = install(subscription->ids);
        if (error) { close_subscription(subscription); return error; }
        memset(&subscription->defer, 0, sizeof subscription->defer);
        subscription->defer.run = ended; gizlang_task_defer(context, &subscription->defer);
        return handle_of(i);
    }
    return UV_EMFILE;
}
typedef struct { Gizlang_Task *task; int fired; } Reader;
static void woken(void *user, Gizlang_IOResult result) {
    (void)result; Reader *reader = user; reader->fired = 1; gizlang_task_wake(reader->task);
}
/* The language id of the next signal this subscription has not read, in the
 * order the ids are numbered when several wait; it parks until one comes. */
int64_t gizlang_system_signals_next(int32_t *status, Gizlang_Context *context, int64_t handle) {
    Subscription *subscription = find(handle);
    if (!subscription) return UV_EBADF;
    for (;;) {
        if (find(handle) != subscription) return UV_EBADF;
        for (int64_t id = 0; id < IDS; id++) {
            if (!(subscription->ids & (1u << id))) continue;
            if (atomic_load(&arrived[id]) > subscription->taken[id]) { subscription->taken[id]++; return id; }
        }
        Reader reader = {gizlang_task_current(context), 0};
        Gizlang_IOOp *operation = NULL;
        if (gizlang_services_signal_open(context->world_services, 0, woken, &reader, &operation)) { *status = GIZLANG_FAULT_MEMORY; return 0; }
        atomic_store(&subscription->parked, operation);
        /* A signal that came before the operation was parked would wake nothing: look again. */
        int early = 0;
        for (int64_t id = 0; id < IDS; id++) if ((subscription->ids & (1u << id)) && atomic_load(&arrived[id]) > subscription->taken[id]) early = 1;
        if (early) { Gizlang_IOOp *own = atomic_exchange(&subscription->parked, NULL); if (own) gizlang_io_signal(own); }
        int32_t fault = 0;
        while (!reader.fired && !fault) fault = gizlang_task_park(context);
        if (!reader.fired) {
            /* Cancelled: complete the operation ourselves unless the handler took it; it points at this frame. */
            Gizlang_IOOp *own = atomic_exchange(&subscription->parked, NULL);
            if (own) gizlang_io_signal(own);
            while (!reader.fired) gizlang_task_settle(context);
        }
        if (fault) { *status = fault; return 0; }
    }
}
int64_t gizlang_system_signals_close(int32_t *status, Gizlang_Context *context, int64_t handle) {
    (void)status; (void)context;
    Subscription *subscription = find(handle);
    if (!subscription) return 0;
    gizlang_task_undefer(&subscription->defer);
    close_subscription(subscription);
    return 1;
}
