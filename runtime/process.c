// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

/* One owner for running Vok entry points: the process main, the test
 * runner and the live host all open a World, call an entry in an activation
 * that holds the console and the memory limit, and check that every buffer
 * came back. */
#include "process.h"
#include "profile.h"
#include "replay.h"
#include "task.h"
#include "heap.h"
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <signal.h>
#if defined(__linux__)
#include <sys/prctl.h>
#include <sys/stat.h>
#include <dlfcn.h>
#include <elf.h>
#include <sys/resource.h>
#endif
#if defined(__APPLE__)
#include <sys/resource.h>
#include <sys/sysctl.h>
#include <sys/event.h>
#include <dlfcn.h>
#include <sys/ucontext.h>
#include <mach-o/dyld.h>
#endif
#include <errno.h>
#include <pthread.h>
#ifdef _WIN32
#include "win32.h"
#include <direct.h>
#else
#include <poll.h>
#include <sys/file.h>
#include <sys/mman.h>
#include <sys/stat.h>
#include <sys/wait.h>
#include <unistd.h>
#endif
#include <fcntl.h>
#include <time.h>
#include <stdatomic.h>
#include <stddef.h>
#include <uv.h>

static const Vok_ServiceLimits process_limits=VOK_PROCESS_LIMITS;
/* The environment a live host gives its builds (runtime/live.vok). MinGW names it _environ, a macro of a call. */
#ifdef _WIN32
char **vok_process_environment(void) { return _environ; }
#else
extern char **environ;
char **vok_process_environment(void) { return environ; }
#endif
/* The settings that hosts still set under their old names (GIZLANG_X, GIZ_X) are read as VOK_X until the hosts move,
 * as bin/vok reads them; a VOK_ name that is set stays. It runs with the first
 * constructors, before any reads a setting. */
__attribute__((constructor(101))) static void old_settings(void) {
    static const char *const named[][2]={{"GIZ_STORE","VOK_PACKAGE_STORE"},{"GIZ_PROFILE","VOK_INSTALL_PROFILE"}, /* rename: keep */
        {"GIZ_ENV","VOK_APP_ENV"},{"GIZLANG_ENV","VOK_SETTINGS_READ"},{"GIZSTACK_GIZDB","VOKCLOUD_VOKDB"}}; /* rename: keep */
    char **env=vok_process_environment(); if(!env)return;
    size_t count=0; while(env[count])count++;
    char **old=malloc((count+1)*sizeof *old); if(!old)return;
    size_t found=0;
    for(size_t i=0;i<count;i++) if(strncmp(env[i],"GIZ",3)==0) old[found++]=strdup(env[i]); /* rename: keep */
    for(size_t i=0;i<found;i++){
        char *entry=old[i]; if(!entry)continue;
        char *eq=strchr(entry,'='); if(!eq){free(entry);continue;}
        *eq=0; char name[256]; name[0]=0;
        for(size_t k=0;k<sizeof named/sizeof named[0];k++) if(strcmp(entry,named[k][0])==0) snprintf(name,sizeof name,"%s",named[k][1]);
        if(!name[0]){
            if(strncmp(entry,"GIZLANG_",8)==0) snprintf(name,sizeof name,"VOK_%s",entry+8); /* rename: keep */
            else if(strncmp(entry,"GIZSTACK",8)==0) snprintf(name,sizeof name,"VOKCLOUD%s",entry+8); /* rename: keep */
            else snprintf(name,sizeof name,"VOK%s",entry+3);
        }
        if(!getenv(name)){
#ifdef _WIN32
            _putenv_s(name,eq+1);
#else
            setenv(name,eq+1,0);
#endif
        }
        free(entry);
    }
    free(old);
}
enum { PROCESS_GUARD_POLL_MS=1000 };

#ifdef _WIN32
/* Windows has no fork: no group guard, and no worker to tie to its parent. */
int vok_process_lifeline(int descriptors[2]) { (void)descriptors; errno = ENOSYS; return -1; }
int vok_process_guard(int descriptor,int cancellation,int group) { (void)descriptor; (void)cancellation; (void)group; errno = ENOSYS; return -1; }
#else
int vok_process_lifeline(int descriptors[2]) {
#if defined(__linux__)
    return pipe2(descriptors,O_CLOEXEC);
#else
    if(pipe(descriptors))return -1;
    if(fcntl(descriptors[0],F_SETFD,FD_CLOEXEC)<0||fcntl(descriptors[1],F_SETFD,FD_CLOEXEC)<0){
        int error=errno;close(descriptors[0]);close(descriptors[1]);errno=error;return -1;
    }
    return 0;
#endif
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
    ProcessLifeline watch=*(ProcessLifeline *)value;free(value);vok_signal_stack();
    lifeline_ended(watch.descriptor,0);close(watch.descriptor);
    /* This calling thread is alive in its own process. No reused external
     * PID can become a cancellation target between observation and signal. */
    if(kill(getpid(),watch.cancellation))_exit(2);
    return NULL;
}
int vok_process_guard(int descriptor,int cancellation,int group) {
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

/* VOK_FAULT_STOP: a fault stops the program in the frame where it starts, with the stack as it was, by a trap: a
 * debugger stops there (`gdb --args PROGRAM`, then `bt`), and without one the system ends the program and writes a
 * core. The report alone comes after the stack unwound; a fault whose cause is in the callers' state needs them. */
static void fault_stop(void *context,const char *frame){
    (void)context;fflush(stdout);
    fprintf(stderr,"vok: a fault starts in %s; stopping there (VOK_FAULT_STOP)\n",frame);
    if(vok_thrown_length>=0)fprintf(stderr,"vok: %.*s\n",(int)(vok_thrown_length<4096?vok_thrown_length:4096),vok_thrown_text);
    fflush(stderr);
#if defined(_WIN32)
    __debugbreak();
#elif defined(__x86_64__)||defined(__i386__)
    __asm__ volatile("int3");   /* the trap is in this frame: raise() adds frames a debugger must leave first */
#elif defined(__aarch64__)
    __asm__ volatile("brk #0");
#else
    raise(SIGTRAP);
#endif
}
#if defined(__linux__) || defined(__APPLE__)
/* A signal that ends the process says so first. A failed check in runtime code is a trap (SIGILL), and a bad address
 * is SIGSEGV or SIGBUS: without this report a server ended with nothing on standard error and its clients saw only a
 * closed connection. One line names the signal and the code it stopped in, then the callers by their frame pointers
 * and the running task. Names come from the symbol table of the object's file, so a stripped program prints
 * addresses. The handler is off the normal path: it costs nothing until a signal that would end the process anyway.
 * After the report the signal acts as it did before: the same exit status and core. */
void vok_ucontext_regs(const void *machine,uintptr_t *pc,uintptr_t *fp,uintptr_t *sp){
    *pc=0;*fp=0;*sp=0;
    if(!machine)return;
#if defined(__APPLE__) && defined(__x86_64__)
    const ucontext_t *context=machine;
    *pc=context->uc_mcontext->__ss.__rip;*fp=context->uc_mcontext->__ss.__rbp;*sp=context->uc_mcontext->__ss.__rsp;
#elif defined(__APPLE__) && defined(__aarch64__)
    const ucontext_t *context=machine;
    *pc=context->uc_mcontext->__ss.__pc;*fp=context->uc_mcontext->__ss.__fp;*sp=context->uc_mcontext->__ss.__sp;
#elif defined(__linux__) && defined(__x86_64__)
    const uintptr_t *words=(const uintptr_t *)machine;
    *pc=words[21];*fp=words[15];*sp=words[20];
#elif defined(__linux__) && defined(__aarch64__)
    const uintptr_t *words=(const uintptr_t *)machine;
    *pc=words[55];*fp=words[52];*sp=words[54];
#elif defined(__linux__) && defined(__riscv) && (__riscv_xlen == 64)
    /* uc_mcontext is at byte 176: flags, link, the stack (24), and a signal mask held to 128 bytes. x0's place holds the pc. */
    const uintptr_t *words=(const uintptr_t *)machine;
    *pc=words[22];*fp=words[30];*sp=words[24];
#endif
}
#if defined(__APPLE__)
/* Do not call dladdr() inside a signal handler (it takes dyld locks and can deadlock). */
static const char *signal_symbol(const char *image,size_t image_size,uintptr_t base,uintptr_t address,uintptr_t *offset){
    (void)image;(void)image_size;(void)base;(void)address;(void)offset;return NULL;
}
#else
/* The start of the object that holds this code: the base of a program no loader knows (a static one). */
extern const char __ehdr_start[] __attribute__((weak,visibility("hidden")));
static const char *signal_symbol(const char *image,size_t image_size,uintptr_t base,uintptr_t address,uintptr_t *offset){
    if(!image||image_size<sizeof(Elf64_Ehdr))return NULL;
    const Elf64_Ehdr *head=(const Elf64_Ehdr *)image;
    if(memcmp(head->e_ident,"\177ELF",4)||head->e_ident[4]!=2||!head->e_shoff||head->e_shoff>image_size||(uint64_t)head->e_shnum*sizeof(Elf64_Shdr)>image_size-head->e_shoff)return NULL;
    /* A position-independent object's symbols are offsets from its base; a fixed program's are addresses. */
    uintptr_t bias=head->e_type==3?base:0;
    const Elf64_Shdr *sections=(const Elf64_Shdr *)(image+head->e_shoff);const char *best=NULL;uintptr_t best_at=0;
    for(unsigned i=0;i<head->e_shnum;i++){
        const Elf64_Shdr *s=&sections[i];
        if((s->sh_type!=SHT_SYMTAB&&s->sh_type!=SHT_DYNSYM)||s->sh_link>=head->e_shnum||s->sh_offset>image_size||s->sh_size>image_size-s->sh_offset)continue;
        const Elf64_Shdr *strings=&sections[s->sh_link];
        if(strings->sh_offset>image_size||strings->sh_size>image_size-strings->sh_offset)continue;
        const Elf64_Sym *symbols=(const Elf64_Sym *)(image+s->sh_offset);size_t count=s->sh_size/sizeof(Elf64_Sym);
        for(size_t k=0;k<count;k++){
            if((symbols[k].st_info&15)!=STT_FUNC||!symbols[k].st_value||symbols[k].st_name>=strings->sh_size)continue;
            uintptr_t at=bias+symbols[k].st_value;
            if(at<=address&&at>=best_at&&address-at<(symbols[k].st_size?symbols[k].st_size:4096)){best_at=at;best=image+strings->sh_offset+symbols[k].st_name;}
        }
    }
    if(best)*offset=address-best_at;
    return best;
}
/* Async-signal-safe lookup of the mapped ELF object (/proc/self/maps) when address lies outside /proc/self/exe
 * (for example inside a GPU driver or system shared library). Avoids dladdr(), which takes dynamic-loader locks. */
static int signal_hex(const char **cursor,uintptr_t *value){
    const char *p=*cursor;uintptr_t v=0;int digits=0;
    while(*p){
        unsigned d;
        if(*p>='0'&&*p<='9')d=(unsigned)(*p-'0');
        else if(*p>='a'&&*p<='f')d=(unsigned)(*p-'a'+10);
        else if(*p>='A'&&*p<='F')d=(unsigned)(*p-'A'+10);
        else break;
        v=(v<<4)|d;p++;digits++;
    }
    if(!digits)return 0;
    *cursor=p;*value=v;return 1;
}
static int signal_map_row(const char *row,uintptr_t address,char *out,size_t out_size,uintptr_t *offset){
    const char *p=row;uintptr_t start=0,end=0,pgoff=0;
    if(!signal_hex(&p,&start)||*p!='-')return 0;
    p++;
    if(!signal_hex(&p,&end)||address<start||address>=end)return 0;
    while(*p==' ')p++;
    while(*p&&*p!=' ')p++; /* perms */
    while(*p==' ')p++;
    if(!signal_hex(&p,&pgoff))return 0;
    for(int field=0;field<2;field++){
        while(*p==' ')p++;
        while(*p&&*p!=' ')p++; /* dev, inode */
    }
    while(*p==' ')p++;
    if(*p!='/')return 0;
    size_t len=0;
    while(p[len]&&p[len]!='\n'&&p[len]!='\r'&&len+1<out_size){out[len]=p[len];len++;}
    out[len]='\0';
    *offset=(address-start)+pgoff;
    return len>0;
}
static int signal_map_object(uintptr_t address,char *out,size_t out_size,uintptr_t *offset){
    int fd=open("/proc/self/maps",O_RDONLY|O_CLOEXEC);
    if(fd<0)return 0;
    char buf[4096],row[512];size_t row_len=0;int found=0;
    for(;;){
        ssize_t got=read(fd,buf,sizeof buf);
        if(got<=0)break;
        for(ssize_t i=0;i<got;i++){
            if(buf[i]=='\n'){
                row[row_len]='\0';
                if(signal_map_row(row,address,out,out_size,offset)){found=1;break;}
                row_len=0;
            }else if(row_len+1<sizeof row){
                row[row_len++]=buf[i];
            }
        }
        if(found)break;
    }
    if(!found&&row_len>0){
        row[row_len]='\0';
        found=signal_map_row(row,address,out,out_size,offset);
    }
    close(fd);
    return found;
}
#endif
static void signal_line(const char *image,size_t image_size,uintptr_t base,const char *head,uintptr_t address){
    char line[512];uintptr_t offset=0;const char *name=signal_symbol(image,image_size,base,address,&offset);
#if defined(__linux__)
    char object[320];
    if(!name&&signal_map_object(address,object,sizeof object,&offset))name=object;
#endif
    int n=name?snprintf(line,sizeof line,"%s%.300s+0x%llx (0x%llx)\n",head,name,(unsigned long long)offset,(unsigned long long)address)
        :snprintf(line,sizeof line,"%s0x%llx\n",head,(unsigned long long)address);
    if(n>(int)sizeof line-1)n=(int)sizeof line-1;
    if(n>0&&write(2,line,(size_t)n)<0){}
}
static void signal_report(int number,siginfo_t *info,void *machine){
    /* The signal acts as before from here. Not SA_RESETHAND: macOS keeps the handler of SIGILL (POSIX allows it), and
     * the re-raise below came back here without end. */
    signal(number,SIG_DFL);
    const int saved=errno;char line[512];
    const char *name=number==SIGILL?"SIGILL":number==SIGSEGV?"SIGSEGV":number==SIGBUS?"SIGBUS":number==SIGFPE?"SIGFPE":"SIGABRT";
    const char *what=number==SIGILL?"an illegal instruction; a failed check in runtime code traps this way"
        :number==SIGFPE?"an arithmetic fault":number==SIGABRT?"abort() was called":"an address that is not the program's memory";
    int n=number==SIGSEGV||number==SIGBUS
        ?snprintf(line,sizeof line,"vok: the process ends by %s: it read or wrote 0x%llx, %s\n",name,(unsigned long long)(uintptr_t)info->si_addr,what)
        :snprintf(line,sizeof line,"vok: the process ends by %s: %s\n",name,what);
    if(n>(int)sizeof line-1)n=(int)sizeof line-1;
    if(n>0&&write(2,line,(size_t)n)<0){}
    const char *image=NULL;size_t image_size=0;uintptr_t base=0;
#if defined(__linux__)
    base=(uintptr_t)__ehdr_start;
    int fd=open("/proc/self/exe",O_RDONLY|O_CLOEXEC);
    if(fd>=0){
        struct stat st;
        if(fstat(fd,&st)==0&&st.st_size>=(off_t)sizeof(Elf64_Ehdr)){
            void *map=mmap(NULL,(size_t)st.st_size,PROT_READ,MAP_PRIVATE,fd,0);
            if(map!=MAP_FAILED){image=(const char *)map;image_size=(size_t)st.st_size;}
        }
        close(fd);
    }
#endif
    uintptr_t pc=0,fp=0,sp=0;
    vok_ucontext_regs(machine,&pc,&fp,&sp);
    if(pc){
        signal_line(image,image_size,base,"    at ",pc);
        /* Each frame holds the caller's frame pointer, then the return address. A frame must lie above the last one
         * and within one stack of it: a broken chain ends the walk, it is not followed. */
        uintptr_t low=sp>=4096?sp:4096;
        for(int depth=0;depth<24&&fp>=low&&fp<=UINTPTR_MAX-16&&fp-low<((uintptr_t)64<<20)&&!(fp&7);depth++){
#if defined(__riscv) && (__riscv_xlen == 64)
            if(fp<low+16)break;
            const uintptr_t *frame=(const uintptr_t *)fp;uintptr_t back=frame[-1];uintptr_t next_fp=frame[-2];
            if(back<4096||(back&1))break;
            signal_line(image,image_size,base,"    at ",back-1);
            low=fp;fp=next_fp;
#else
            const uintptr_t *frame=(const uintptr_t *)fp;uintptr_t back=frame[1];uintptr_t next_fp=frame[0];
#if defined(__aarch64__)
            if(back<4096||(back&3))break;
#else
            if(back<4096)break;
#endif
            signal_line(image,image_size,base,"    at ",back-1);
            low=fp+16;fp=next_fp;
#endif
        }
    }
#if defined(__linux__)
    if(image)munmap((void *)image,image_size);
#endif
    char task[256];vok_task_running(task,sizeof task);
    if(task[0]){n=snprintf(line,sizeof line,"    in %s\n",task);if(n>(int)sizeof line-1)n=(int)sizeof line-1;if(n>0&&write(2,line,(size_t)n)<0){}}
    errno=saved;
    /* A signal another process or raise() sent does not come again by itself. */
    if(info->si_code<=0||info->si_code==SI_USER||info->si_code==SI_QUEUE)raise(number);
}
/* The calling thread's stack for signal_report: a fault of a full stack has no room on that stack. Each thread the
 * runtime starts calls it; a thread of another library (libuv's own pool) reports on the stack it has. */
void vok_signal_stack(void){
    static VOK_TLS char room[65536];
    stack_t stack;memset(&stack,0,sizeof stack);stack.ss_sp=room;stack.ss_size=sizeof room;
    sigaltstack(&stack,NULL);
}
static void signal_reports(void){
    static const int numbers[]={SIGILL,SIGSEGV,SIGBUS,SIGFPE,SIGABRT};
    struct sigaction action;memset(&action,0,sizeof action);
    action.sa_sigaction=signal_report;action.sa_flags=SA_SIGINFO|SA_ONSTACK;sigemptyset(&action.sa_mask);
    vok_signal_stack();
    for(unsigned i=0;i<sizeof numbers/sizeof numbers[0];i++)sigaction(numbers[i],&action,NULL);
}
#else
void vok_ucontext_regs(const void *machine,uintptr_t *pc,uintptr_t *fp,uintptr_t *sp){(void)machine;*pc=0;*fp=0;*sp=0;}
#if defined(_WIN32) && defined(__x86_64__)
/* An exception that ends a Windows process says so first, as a signal does on Linux and macOS: its code, the address
 * it read or wrote, and the frames as module+offset. It is a vectored handler, the last one: a task runs on a stack of
 * its own, from which the dispatch of an exception never reaches the thread's top frame, so an unhandled-exception
 * filter never ran and a server that faulted ended with no line and no Windows error report. Vok code catches no
 * hardware exception, so one of these codes ends the process; another handler (lazy_fault) has seen it first. */
static void exception_line(const char *head,DWORD64 pc){
    char line[512],path[MAX_PATH];HMODULE module=NULL;int n;
    if(GetModuleHandleExA(GET_MODULE_HANDLE_EX_FLAG_FROM_ADDRESS|GET_MODULE_HANDLE_EX_FLAG_UNCHANGED_REFCOUNT,
        (LPCSTR)(uintptr_t)pc,&module)&&GetModuleFileNameA(module,path,sizeof path)){
        const char *name=strrchr(path,'\\');name=name?name+1:path;
        n=snprintf(line,sizeof line,"%s%s+0x%llx (0x%llx)\n",head,name,(unsigned long long)(pc-(DWORD64)(uintptr_t)module),
            (unsigned long long)pc);
    }else n=snprintf(line,sizeof line,"%s0x%llx\n",head,(unsigned long long)pc);
    if(n>0){fputs(line,stderr);}
}
static LONG WINAPI exception_report(EXCEPTION_POINTERS *info){
    static __thread int reporting;  /* a fault in the report itself ends the process as it is */
    const EXCEPTION_RECORD *record=info->ExceptionRecord;char line[512];
    if(reporting)return EXCEPTION_CONTINUE_SEARCH;
    switch(record->ExceptionCode){
    case EXCEPTION_ACCESS_VIOLATION:case EXCEPTION_ILLEGAL_INSTRUCTION:case EXCEPTION_PRIV_INSTRUCTION:
    case EXCEPTION_IN_PAGE_ERROR:case EXCEPTION_INT_DIVIDE_BY_ZERO:case EXCEPTION_STACK_OVERFLOW:break;
    default:return EXCEPTION_CONTINUE_SEARCH;
    }
    if(record->ExceptionCode==EXCEPTION_ACCESS_VIOLATION&&record->NumberParameters>=2){
        const ULONG_PTR how=record->ExceptionInformation[0];
        snprintf(line,sizeof line,"vok: the process ends by exception 0x%08lx: it %s 0x%llx, an address that is not the program's memory\n",
            (unsigned long)record->ExceptionCode,how==1?"wrote":how==8?"ran":"read",(unsigned long long)record->ExceptionInformation[1]);
    }else snprintf(line,sizeof line,"vok: the process ends by exception 0x%08lx\n",(unsigned long)record->ExceptionCode);
    reporting=1;fputs(line,stderr);
    CONTEXT context=*info->ContextRecord;
    for(int frame=0;frame<64&&context.Rip;frame++){
        exception_line("    at ",context.Rip);
        DWORD64 image=0;PRUNTIME_FUNCTION entry=RtlLookupFunctionEntry(context.Rip,&image,NULL);
        if(!entry){context.Rip=*(DWORD64 *)(uintptr_t)context.Rsp;context.Rsp+=8;continue;}  /* a leaf function */
        void *data=NULL;DWORD64 establisher=0;
        RtlVirtualUnwind(UNW_FLAG_NHANDLER,image,context.Rip,entry,&context,&data,&establisher,NULL);
    }
    fflush(stderr);
    return EXCEPTION_CONTINUE_SEARCH;
}
/* Room for the report when the stack itself is full. */
void vok_signal_stack(void){ULONG room=65536;SetThreadStackGuarantee(&room);}
static void signal_reports(void){
    static atomic_int added;
    if(!atomic_exchange(&added,1))AddVectoredExceptionHandler(0,exception_report);
    vok_signal_stack();
}
#else
void vok_signal_stack(void){}
static void signal_reports(void){}
#endif
#endif
int32_t vok_process_open(Vok_Process *process) {
    /* Broken standard/child pipes are IoErrors, not process termination.
     * libuv restores default signal dispositions in spawned children. */
    signal(SIGPIPE,SIG_IGN);
    const char *stop=getenv("VOK_FAULT_STOP");
    /* With VOK_FAULT_STOP the trap is for a debugger or a core, as the system gives it. */
    if(stop&&*stop&&strcmp(stop,"0"))vok_fault_hook=(int64_t)(intptr_t)fault_stop;else signal_reports();
    process->world=NULL;process->scheduler=NULL;process->exit_on_fault=0;process->services=vok_services_create_with_limits(&process_limits);
    if(!process->services)return VOK_SERVICES_MEMORY;
    int32_t error=vok_world_services_create(process->services,1,&process->world);
    if(!error&&!(process->scheduler=vok_scheduler_create(process->services,process->world))){vok_world_services_release(&process->world);error=VOK_SERVICES_MEMORY;}
    if(error)vok_services_destroy(&process->services);
    return error;
}
int32_t vok_process_close(Vok_Process *process) {
    vok_scheduler_destroy(process->scheduler);process->scheduler=NULL;
    int32_t error=process->world?vok_world_services_release(&process->world):0;
    int32_t destroyed=process->services?vok_services_destroy(&process->services):0;
    return error?error:destroyed;
}
/* The World's objects nothing holds any more are freed into CONTEXT's
 * budget, so what is still taken after a call is what it leaked. */
static int32_t collect_world(Vok_WorldServices *world,Vok_Context *context){
    Vok_Heap *heap=vok_world_services_heap(world);uint64_t reclaimed=0;
    return heap?vok_heap_collect(heap,context,&reclaimed):0;
}
int32_t vok_process_call(Vok_Process *process,Vok_Entry entry,int64_t *result,int64_t *leaked) {
    Vok_ServiceCall call;memset(&call,0,sizeof(call));*result=0;*leaked=0;
    int32_t error=vok_services_enter(process->world,&call,NULL,0);if(error)return error;
    int64_t limit=vok_memory_limit();
    call.context.grants=VOK_GRANT_CONSOLE;call.context.memory_remaining=limit;
    vok_scheduler_bind(process->scheduler,&call.context);
    int32_t status=0;*result=entry(&status,&call.context);
    if(status)vok_fault_report(&call.context,status);
    /* A program's fault ends its process now: what is still open (a server's tasks, a GPU context, pinned memory, a
     * pool) is the system's to free. The shutdown below waited on it, and a GPU worker hung 14 minutes after its trace,
     * its port silent, until systemd stopped it (2026-10-22). */
    if(status&&process->exit_on_fault){fflush(stdout);printf("runtime R%03d\n",status);fflush(NULL);_Exit(1);}
    vok_scheduler_finish(&call.context);
    vok_live_release(vok_world_services_heap(process->world));
    vok_heap_unpin_all(vok_world_services_heap(process->world));
    int32_t collected=collect_world(process->world,&call.context);if(!status)status=collected;
    vok_memory_settle((int64_t *)&call.context);
    if(!status)*leaked=limit-call.context.memory_remaining;
    int32_t left=vok_services_leave(&call);
    return status?status:left;
}
int64_t vok_system_root(int32_t *status,Vok_Context *context);
int32_t vok_process_thread(Vok_ThreadRun run,void *box,int64_t *held,int *ran,char **report,Vok_ThreadHook hook,void *user) {
    Vok_Process process;*held=0;*ran=0;*report=NULL;
    int32_t status=vok_process_open(&process);if(status)return status;
    Vok_ServiceCall call;memset(&call,0,sizeof(call));
    status=vok_services_enter(process.world,&call,NULL,0);
    if(!status){
        call.context.grants=VOK_GRANT_CONSOLE;call.context.memory_remaining=vok_memory_limit();
        vok_scheduler_bind(process.scheduler,&call.context);
        int64_t root=vok_system_root(&status,&call.context);
        if(!status){
            status=hook(user,&call.context,VOK_THREAD_ENTER);
            /* A faulting thread keeps its report for the joiner (Thread.join), as a task does. */
            if(!status){status=run(&call.context,box,root);if(!status)status=hook(user,&call.context,VOK_THREAD_RESULT);if(status&&status!=VOK_FAULT_CANCELLED)*report=vok_fault_text(&call.context,status);*ran=status?1:2;}
            int32_t leaving=hook(user,&call.context,VOK_THREAD_LEAVE);if(!status)status=leaving;
        }
        vok_scheduler_finish(&call.context);
        vok_live_release(vok_world_services_heap(process.world));
        vok_heap_unpin_all(vok_world_services_heap(process.world));
        int32_t collected=collect_world(process.world,&call.context);if(!status)status=collected;
        vok_memory_settle((int64_t *)&call.context);
        /* Net: what it allocated and did not free nor share (its result). */
        *held=vok_memory_limit()-call.context.memory_remaining;
        int32_t left=vok_services_leave(&call);if(!status)status=left;
    }
    int32_t closed=vok_process_close(&process);
    return status?status:closed;
}
/* Run one entry in a fresh World. A program's fault ends the process (EXIT_ON_FAULT); a test's returns, so the runner
 * reports it and runs the next test. */
static int32_t run_once(Vok_Entry entry,int64_t *result,int64_t *leaked,int exit_on_fault) {
    Vok_Process process;*result=0;*leaked=0;
    int32_t status=vok_process_open(&process);if(status)return status;
    process.exit_on_fault=exit_on_fault;
    status=vok_process_call(&process,entry,result,leaked);
    int32_t closed=vok_process_close(&process);
    return status?status:closed;
}
/* One value of the innermost frame's argument description at *at (a letter:
 * i i64, u u64, d f64, b bool, y bytes, s string, v vector; or a record
 * `{Name|field:T,...}`), from slot *slot on. For the trace it is written as
 * `Name{x = 1, s = "a"}`; with replay as Vok source, `Name(1, "a")`,
 * and it returns 0 when the value was not kept exactly. */
static int write_value(FILE *out,const Vok_Context *context,const char **at,int *slot,int replay) {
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
    if(*slot>=VOK_TRACE_ARGUMENTS)return 0;
    int64_t bits=context->argument_bits[(*slot)++];const char *text=context->argument_text[*slot-1];
    if(type=='s'){
        int shown=bits<VOK_TRACE_TEXT_BYTES?(int)bits:VOK_TRACE_TEXT_BYTES;fputc('"',out);
        for(int c=0;c<shown;c++){
            unsigned char ch=(unsigned char)text[c];
            if(ch=='"'||ch=='\\')fputc('\\',out);
            if(ch<32||ch>126){exact=0;ch='?';}
            fputc(ch,out);
        }
        fputc('"',out);if(bits>VOK_TRACE_TEXT_BYTES){exact=0;if(!replay)fprintf(out,"... (%lld bytes)",(long long)bits);}
        return exact;
    }
    if(type=='y'){fprintf(out,"%lld bytes",(long long)bits);return 0;}
    if(type=='v'&&(*p=='i'||*p=='u'||*p=='d')){
        /* A Vec of 8-byte numbers: its first four items (compiler/llvm.vok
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
static int write_arguments(FILE *out,const Vok_Context *context,int replay) {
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
/* `vok: replay: test("replay f", () => { f(5); });`:
 * the faulting call as a test that repeats it, when its arguments were kept
 * and the frame is a named function (a closure or receiver function is not). */
static void print_replay(FILE *to,const Vok_Context *context) {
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
    if(exact)fprintf(to,"vok: replay: test(\"replay %s\", () => { %s(%s); });\n",name,name,call);
    free(call);
}
/* The source file of a one-file program, which its frames do not name (compiler/llvm.vok frameFile): the CLI that ran it
 * says it in VOK_SOURCE, which vok_run_main takes away so that no program it starts inherits it. */
static char *source_name;
static void take_source_name(void) {
    const char *given=getenv("VOK_SOURCE");
    if(!given||!*given)return;
    source_name=strdup(given);
#ifdef _WIN32
    _putenv("VOK_SOURCE=");
#else
    unsetenv("VOK_SOURCE");
#endif
}
/* The source file of a one-file program, or "" when the CLI named none (vok/system System.source). */
void vok_source_named(int32_t *status,Vok_Context *context,Vok_OwnedSlice *out) {
    out->address=0;out->length=0;
    if(!source_name)return;
    size_t length=strlen(source_name);
    void *data=vok_buffer_allocate(context,(uint64_t)length);if(!data){*status=VOK_FAULT_MEMORY;return;}
    memcpy(data,source_name,length);*out=(Vok_OwnedSlice){(uint64_t)(uintptr_t)data,(int64_t)length};
}
/* The runtime's own errors (io.h, resources.h, heap.h, fs.h, value_layout.h, services.h: -40000 - 100*FAMILY - N), which
 * a program meets as a fault when a call cannot return them: whose error it is, and what it says. A report said only
 * "R-40203 fault" for a Ref two tasks took at once (2026-11-12). */
static const char *const internal_family[6]={"the I/O loop","a handle of the system","a Ref's object","the file system","a value","the World's services"};
static const char *const internal_kind[6][8]={
    {"was called from another thread than its own","is busy","is at its limit","got an argument that is not valid","has no memory","has ended",0,0},
    {"got an argument that is not valid","belongs to another thread","is not there: it was closed","is in use","is at its limit","is of another kind than the call takes","belongs to another World (thread)","is closing"},
    {"got an argument that is not valid","belongs to another thread's World","is taken and not stored back yet (Memory.take, a writer or a view holds it): two tasks use it at once, or a take is inside a take","is at its limit","has no memory","holds another type than the call reads","is a wrong root for the collector (a compiler or runtime defect)","is not there: the Ref names no live object"},
    {"may not reach the path","got a path that is not valid","must do the call later",0,0,0,0,0},
    {"has a layout that is not valid","is too large or too deep","has a variant tag out of range",0,0,0,0,0},
    {"got an argument that is not valid","belongs to another thread","is busy","is at its limit","belongs to another World","has no memory","is bound to no World",0}};
static const char *internal_name(int32_t status) {
    static VOK_TLS char name[640];
    const int code=-status-40000,family=code/100,kind=code%100;
    if(status>=0||code<0||family>5||kind<1||kind>8||!internal_kind[family][kind-1])return "fault";
    snprintf(name,sizeof(name),"%s %s%s",internal_family[family],internal_kind[family][kind-1],status==VOK_HEAP_BUSY?vok_task_holder():"");
    return name;
}
/* What each fault is, after its code on the report's first line (docs/reference/language.md). */
static const char *fault_name(int32_t status) {
    switch(status){
    case 1:return "index out of bounds";case 2:return "division by zero";case 3:return "integer overflow or conversion";
    case 4:return "assertion failed";case 5:return "shift out of range";case 6:return "console";
    case 9:return "stack exhausted";case 10:return "no variant matched";case 11:return "memory limit";
    case 12:return "task cancelled";case 13:return "deadlock";case 14:return "used after it ended or closed";
    case 15:return "no library has the declared function";
    default:return internal_name(status);
    }
}
/* Task.Fault.name: `R004 assertion failed`, as a report's first line names CODE. */
void vok_fault_named(int32_t *status,Vok_Context *context,int64_t code,Vok_OwnedSlice *out) {
    out->address=0;out->length=0;
    char text[320];int length=snprintf(text,sizeof(text),"R%03lld %s",(long long)code,fault_name((int32_t)code));
    if(length<=0)return;
    if((size_t)length>=sizeof(text))length=(int)(sizeof(text)-1);
    void *data=vok_buffer_allocate(context,(uint64_t)length);if(!data){*status=VOK_FAULT_MEMORY;return;}
    memcpy(data,text,(size_t)length);*out=(Vok_OwnedSlice){(uint64_t)(uintptr_t)data,length};
}
static int census_to_stderr(void *user,const char *bytes,size_t n){(void)user;return fwrite(bytes,1,n,stderr)==n;}
/* After a memory-limit fault's stack, where the memory went (Memory.census): what the process holds, the World's
 * objects by type and the blocks by size, from static storage. Only the first such report prints one: each thread past
 * the limit reports its fault, and a server's log would repeat it. A server's R011 named only the statement that asked
 * last, not what held the memory (a COPY of 2M rows, 2026-10-23). */
static void print_census(const Vok_Context *context){
    static _Atomic int printed;
    if(atomic_exchange(&printed,1))return;
    /* The fault's own World too: a request fails when that World's budget is short (bufferTake), also while the
     * process is far under its limit (a GPU server, 2026-11-13: 75.5 MB refused at 0.8 GB of 33.5 GB). */
    fprintf(stderr,"vok: census: limit %lld resident %lld room %lld budget %lld shared %lld marked %lld\n",
        (long long)vok_memory_limit(),(long long)vok_memory_resident(),(long long)vok_memory_room(),
        (long long)context->memory_remaining,(long long)vok_shared_bytes,(long long)vok_marked_bytes);
    vok_memory_census_fault((Vok_Context *)context,8,census_to_stderr,NULL);
    fflush(stderr);
}
/* On stderr, as Node prints a stack: what failed (an uncaught throw by its text), then the faulting call path from the
 * innermost frame, each `at NAME (FILE:LINE)` by declaration name, the names diagnostics and edits use. The innermost
 * frame also shows its arguments. FILE is after the name's zero byte (compiler/llvm.vok frameName), or the program's
 * own file; LINE is the file line (runtime/fault.vok vok_fault_frame).
 *
 *     vok: R001 index out of bounds
 *         at inner (a.vok:7) (xs = [1, 2, 3], i = 5)
 *         at main (a.vok:12) */
/* One frame of a report: `at NAME (FILE:LINE)`, with no line end. */
static void write_frame(FILE *out,const char *name,int64_t line) {
    const char *file=name+strlen(name)+1;
    if(!*file&&source_name)file=source_name;
    fprintf(out,"    at %s",name);
    if(*file&&line>0)fprintf(out," (%s:%lld)",file,(long long)line);
    else if(*file)fprintf(out," (%s)",file);
    else if(line>0)fprintf(out," (line %lld)",(long long)line);
}
static void write_report(FILE *out,const Vok_Context *context,int32_t status) {
    /* An uncaught throw: the frames the error left through, from the `throw` (fault.vok vok_error_frame). */
    const int thrown=vok_thrown_length>=0&&vok_thrown_kind==0;
    /* A reason of another fault: a caller took that fault and went on. */
    if(vok_thrown_length>=0&&vok_thrown_kind==VOK_THROWN_ASSERT&&vok_thrown_fault&&vok_thrown_fault!=status){vok_thrown_length=-1;vok_thrown_kind=0;}
    if(vok_thrown_length>=0){
        const int kept=vok_thrown_length<VOK_THROWN_BYTES?(int)vok_thrown_length:VOK_THROWN_BYTES;
        const char *more=vok_thrown_length>kept?"...":"";
        /* A failed assert gives its source text (compiler/llvm.vok), a throw its string. */
        if(vok_thrown_kind==VOK_THROWN_ASSERT)fprintf(out,"vok: R%03d %s: %.*s%s\n",status,fault_name(status),kept,vok_thrown_text,more);
        else fprintf(out,"vok: R%03d thrown %.*s%s\n",status,kept,vok_thrown_text,more);
        vok_thrown_length=-1;vok_thrown_kind=0;
    } else fprintf(out,"vok: R%03d %s\n",status,fault_name(status));
    if(thrown&&vok_error_trace){
        const int64_t passed=vok_error_count<VOK_ERROR_FRAMES?vok_error_count:VOK_ERROR_FRAMES;
        for(int64_t i=0;i<passed;i++){write_frame(out,(const char *)vok_error_trace[2*i],vok_error_trace[2*i+1]);fputc('\n',out);}
    }
    vok_error_count=0;
    int64_t shown=context->traced<VOK_TRACE?context->traced:VOK_TRACE;
    for(int64_t i=0;i<shown;i++){
        write_frame(out,context->trace[i],context->lines[i]);
        if(i==0&&context->arguments){fputs(" (",out);write_arguments(out,context,0);fputc(')',out);}
        fputc('\n',out);
    }
    if(context->traced>shown)fprintf(out,"    ... %lld more\n",(long long)(context->traced-shown));
    print_replay(out,context);
}
void vok_fault_report(const Vok_Context *context,int32_t status) {
    if(context->traced<=0)return;
    fflush(stdout);write_report(stderr,context,status);
    if(status==VOK_FAULT_MEMORY)print_census(context);
}
/* The report of a joined task's or thread's fault as text (malloc'd, NULL when there is no memory): the joiner decides
 * where it goes (Task.Fault.message). A report printed by the runtime instead was lost in a server's log or not written
 * at all: a chat request's fault became "Internal error" with no line anywhere (2026-11-02). */
char *vok_fault_text(const Vok_Context *context,int32_t status) {
    char *text=NULL;size_t size=0;
#ifdef _WIN32
    FILE *out=tmpfile();if(!out)return NULL;
    write_report(out,context,status);size=(size_t)ftell(out);rewind(out);
    text=malloc(size+1);if(text){size=fread(text,1,size,out);text[size]=0;}
    fclose(out);
#else
    FILE *out=open_memstream(&text,&size);if(!out)return NULL;
    write_report(out,context,status);fclose(out);
#endif
    return text;
}
/* The exit status of main's result: a number main's low byte, as exit() takes it; 0 for a void main (KIND 0). */
int vok_main_status(int64_t bits,int32_t kind) { return kind==0?0:(int)(bits&255); }
/* The status and context of a task in a native call, for its callbacks: a program's own code holds them in its
 * @vok_native_frame (compiler/ownership.vok); JIT code cannot hold a thread-local, so it reaches this thread's
 * frame here (tools/cli/toolchain.vok jitThreadLocals). */
static __thread void *native_frame[2];
void **vok_native_frame_address(void) { return native_frame; }
/* A process main exits with its result, or prints `runtime RNNN` and exits 1. Bytes
 * still taken when main returns are a compiler defect: exit 70. */
#ifdef _WIN32
static int run_workers(void) {
    const char *text=getenv("VOK_WORKERS");if(!text||getenv("VOK_WORKER"))return 0;
    if((strcmp(text,"auto")==0?(long)vok_cpus():strtol(text,NULL,10))<2)return 0;
    fprintf(stderr,"vok: VOK_WORKERS runs workers by fork, which Windows does not have\n");exit(2);
}
#else
static pid_t *workers;static int worker_count;
static void forward(int signal){for(int i=0;i<worker_count;i++)if(workers[i]>0)kill(workers[i],signal);}
/* VOK_WORKERS=N (or `auto`, one per CPU) runs main in N processes, as
 * nginx runs workers: each has its own memory and event loop, and listening
 * sockets share their port (io.c). The parent forwards SIGINT and SIGTERM,
 * waits, and exits with the first failure. 0 in a worker or with no workers. */
static int run_workers(void) {
    const char *text=getenv("VOK_WORKERS");if(!text||getenv("VOK_WORKER"))return 0;
    long count=strcmp(text,"auto")==0?(long)vok_cpus():strtol(text,NULL,10);
    if(count<2)return 0;if(count>1024)count=1024;
    workers=calloc((size_t)count,sizeof(*workers));if(!workers)return 0;
#if !defined(__linux__)
    int lifeline[2];
    if(vok_process_lifeline(lifeline)){perror("vok: worker lifeline");exit(2);}
#endif
    setenv("VOK_WORKER","1",1);fflush(NULL);pid_t parent=getpid();
    for(worker_count=0;worker_count<count;worker_count++){
        pid_t pid=fork();
        if(pid==0){
#if defined(__linux__)
            if(prctl(PR_SET_PDEATHSIG,SIGTERM))_exit(2);
#else
            close(lifeline[1]);if(vok_process_guard(lifeline[0],SIGTERM,0))_exit(2);close(lifeline[0]);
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
        int state=0;pid_t done;
        do{done=wait(&state);}while(done<0&&errno==EINTR);
        if(done<0)break;
        for(int i=0;i<worker_count;i++)if(workers[i]==done){workers[i]=0;break;}
        int exit_code=WIFEXITED(state)?WEXITSTATUS(state):128+WTERMSIG(state);
        if(exit_code&&!code)code=exit_code;
    }
    exit(code);
}
#endif
void vok_isolate_if_asked(const char *code, int input, int output);
void vok_limits_enter_if_asked(void);
void vok_confine_if_asked(void);
#ifdef _WIN32
int vok_win32_confined_child(void);
#endif
void vok_refuse_calls_if_asked(void);
/* A child that vok_io_spawn starts on Linux or macOS runs this executable first, as
 * `vok:exec-child:PARENT PROGRAM ARGS...`, and becomes PROGRAM with exec. So a child ends with the process that
 * started it, also when that one is killed (SIGKILL, OOM). Before, a killed test left its servers running for hours
 * (2026-10-23). The child forks a guard, which leaves at once so that init adopts it (a program that waits for all its
 * children must not wait for it), and then becomes PROGRAM with the same pid. The guard waits for the exit of the parent
 * process or of the program; when the parent ends first, the program gets SIGTERM. Linux's parent-death signal is no
 * such guard: it fires when the parent's thread that forked ends, so a child a server started while it answered one
 * request ended with that request's thread (a game the Desk played died at once, 2026-11-18). It runs before every
 * other constructor (priority 101; the Vok C library, glibc and dyld give a constructor argc and argv): one of them
 * set the file pool size in the environment the program got, another opened the program's replay log. Windows needs
 * none of this: libuv puts each child in its job object, which ends the child when this process ends. */
extern int vok_spawn_dies_with_parent;
#if defined(__linux__) || defined(__APPLE__)
#if defined(__linux__)
#include <sys/syscall.h>
/* One number on every architecture (Linux 5.1); an older C library leaves the name out. */
#ifndef SYS_pidfd_send_signal
#define SYS_pidfd_send_signal 424
#endif
#ifndef SYS_close_range
#define SYS_close_range 436
#endif
/* Waits for the exit of PARENT or PROGRAM through their process descriptors; whether the parent ended first. A
 * descriptor names one process, so no reused pid is signalled. */
static int parent_ended_first(pid_t parent,pid_t program,int *signal_to) {
    int mine=(int)syscall(SYS_pidfd_open,program,0);if(mine<0)return 0;  /* the program has ended */
    int theirs=(int)syscall(SYS_pidfd_open,parent,0);
    *signal_to=mine;
    if(theirs<0)return 1;  /* ESRCH: the parent has ended */
    struct pollfd watch[2]={{mine,POLLIN,0},{theirs,POLLIN,0}};
    for(;;){
        if(poll(watch,2,-1)<0){if(errno==EINTR)continue;return 0;}
        if(watch[0].revents)return 0;
        if(watch[1].revents)return 1;
    }
}
static void terminate(int program_fd,pid_t program) { (void)program; syscall(SYS_pidfd_send_signal,program_fd,SIGTERM,NULL,0); }
#else
static int parent_ended_first(pid_t parent,pid_t program,int *signal_to) {
    *signal_to=-1;
    int queue=kqueue();if(queue<0)return 0;
    struct kevent watch;
    EV_SET(&watch,program,EVFILT_PROC,EV_ADD|EV_ONESHOT,NOTE_EXIT,0,NULL);
    if(kevent(queue,&watch,1,NULL,0,NULL)<0)return 0;  /* the program has ended */
    EV_SET(&watch,parent,EVFILT_PROC,EV_ADD|EV_ONESHOT,NOTE_EXIT,0,NULL);
    int orphaned=kevent(queue,&watch,1,NULL,0,NULL)<0;  /* ESRCH: the parent has ended */
    struct kevent fired;
    while(!orphaned){
        if(kevent(queue,NULL,0,&fired,1,NULL)<0){if(errno==EINTR)continue;return 0;}
        if((pid_t)fired.ident==program)return 0;
        orphaned=1;
    }
    /* No kill once the program's own exit is queued: its pid may be reused. */
    struct timespec now={0,0};
    return !(kevent(queue,NULL,0,&fired,1,&now)>0&&(pid_t)fired.ident==program);
}
static void terminate(int program_fd,pid_t program) { (void)program_fd; kill(program,SIGTERM); }
#endif
/* The program's pipes end when the program ends: the helper closes its copies before the program runs (the program
 * waits for the helper), so the guard never holds one. Closed in the guard, a program that ended at once left its
 * pipe open for a moment, and a write to it did not fail. */
static void close_all(void) {
#if defined(__linux__)
    /* One call (Linux 5.9 and later): the loop below made 65536 calls at each start of a program. */
    if(syscall(SYS_close_range,0u,~0u,0u)==0)return;
#endif
    long most=sysconf(_SC_OPEN_MAX);if(most<0||most>65536)most=65536;
    for(int fd=0;fd<most;fd++)close(fd);
}
static void guard_child(pid_t parent,pid_t program) {
    int program_fd=-1;
    if(parent_ended_first(parent,program,&program_fd))terminate(program_fd,program);
    _exit(0);
}
__attribute__((constructor(101))) static void exec_child(int argc,char **argv) {
    static const char mark[]="vok:exec-child:";
    if(argc<3||!argv||!argv[0]||strncmp(argv[0],mark,sizeof mark-1)!=0)return;
    pid_t parent=(pid_t)strtol(argv[0]+sizeof mark-1,NULL,10);
    /* Parent 0: a detached child (SpawnOptions.detached), which outlives this process; it is only confined. */
    if(parent!=0){
        if(getppid()!=parent)_exit(1);
        pid_t program=getpid();pid_t helper=fork();
        if(helper<0)_exit(2);
        if(helper==0){close_all();pid_t guard=fork();if(guard==0)guard_child(parent,program);_exit(guard<0?2:0);}
        int state=0;while(waitpid(helper,&state,0)<0&&errno==EINTR){}
        if(!WIFEXITED(state)||WEXITSTATUS(state)!=0)_exit(2);
    }
    vok_confine_if_asked();  /* VOK_CONFINE_*: PROGRAM starts confined, whatever it is */
    execvp(argv[1],argv+2);
    fprintf(stderr,"vok: %s: %s\n",argv[1],strerror(errno));_exit(127);
}
#endif
int vok_live_program(char *generation,size_t room);
#ifdef _WIN32
typedef int32_t (*Vok_LiveMain)(int32_t argc, char **argv);
/* Windows: the host is bin/vok.exe over bin/vok.dll, which holds the runtime and the SDK and exports
 * vokLiveMain; a static program exports none. A copy of the host in another folder (hostedProgram) finds the DLL by
 * PATH, so each process of a DLL runtime puts the DLL's folder first in it for the programs it starts. */
static Vok_LiveMain live_main(void) {
    static int asked=0;static Vok_LiveMain found=NULL;
    if(asked)return found;
    asked=1;
    HMODULE runtime=vok_win32_runtime();
    if(runtime==GetModuleHandleW(NULL))return NULL;
    wchar_t folder[4096];DWORD n=GetModuleFileNameW(runtime,folder,4096);
    while(n>0&&folder[n-1]!=L'\\'&&folder[n-1]!=L'/')n--;
    if(n>1&&n<4096){
        folder[n-1]=L'\0';
        DWORD had=GetEnvironmentVariableW(L"PATH",NULL,0);
        wchar_t *path=malloc(((size_t)n+had+2)*sizeof(wchar_t));
        if(path){
            wcscpy(path,folder);
            if(had){wcscat(path,L";");GetEnvironmentVariableW(L"PATH",path+wcslen(path),had);}
            SetEnvironmentVariableW(L"PATH",path);free(path);
        }
    }
    found=(Vok_LiveMain)(void *)GetProcAddress(runtime,"vokLiveMain");
    return found;
}
#endif
int vok_run_main(Vok_Entry entry,int32_t kind,int argc,char **argv) {
    /* When single bin/vok is hard-linked beside EXE.program (hostedProgram) or invoked as
     * a live host (--prebuilt, --run-tests, _live_exec), dispatch directly into vokLiveMain
     * with zero separate live binary duplication. */
#ifdef _WIN32
    /* The words as UTF-8 before the live host reads them (a generation's run below keeps them). */
    static int utf8_words=0;
    if(!utf8_words){utf8_words=1;argv=vok_win32_utf8_arguments(&argc);if(!argv){perror("vok");return 1;}}
    /* Confined children re-exec this binary with vok:confined-child; handle before live host or CLI dispatch. */
    if(argc>=3&&argv&&argv[1]&&strcmp(argv[1],"vok:confined-child")==0)return vok_win32_confined_child();
    const Vok_LiveMain vokLiveMain=live_main();
#else
    extern int32_t vokLiveMain(int32_t argc, char **argv) __attribute__((weak));
#endif
    static int live_entered = 0;
    if (!live_entered && vokLiveMain) {
        char live_gen[4096];
        if (vok_live_program(live_gen, sizeof live_gen) == 1) {
            live_entered = 1;
            return vokLiveMain(argc, argv);
        }
        if (argc >= 2 && argv && argv[1] && (strcmp(argv[1], "--prebuilt") == 0 || strcmp(argv[1], "--run-tests") == 0)) {
            live_entered = 1;
            return vokLiveMain(argc, argv);
        }
        if (argc >= 4 && argv && argv[1] && strcmp(argv[1], "_live_exec") == 0) {
            live_entered = 1;
            return vokLiveMain(argc - 1, argv + 1);
        }
    }
    vok_spawn_dies_with_parent=1;
    vok_limits_enter_if_asked();  /* before any of its code: nothing starts outside */
    (void)vok_cpu_level();  /* a wrong VOK_CPU stops the program here, not at its first vector call */
    /* VOK_ISOLATE_CODE: the folder under its working directory the spawner wrote its loadable units to (the agent's
     * code mode: a JavaScript unit compiled outside), executable and read-only inside; none by default. */
    vok_isolate_if_asked(getenv("VOK_ISOLATE_CODE"), -1, -1);  /* before any thread: unshare needs one */
    vok_confine_if_asked();  /* before any thread: Landlock binds only the calling thread */
    vok_refuse_calls_if_asked();
    run_workers();
#if defined(__APPLE__)
    /* macOS starts a process with 256 descriptors, which a server's threads use up before one client comes (VokDB
     * failed with EMFILE): the soft bound rises to the hard one, at most what the kernel gives a process. */
    {
        struct rlimit files;int most=0;size_t size=sizeof most;
        if(!getrlimit(RLIMIT_NOFILE,&files)&&!sysctlbyname("kern.maxfilesperproc",&most,&size,NULL,0)){
            rlim_t want=files.rlim_max<(rlim_t)most?files.rlim_max:(rlim_t)most;
            if(want>files.rlim_cur){files.rlim_cur=want;setrlimit(RLIMIT_NOFILE,&files);}
        }
    }
#elif defined(__linux__)
    /* Linux starts a process (a shell's, systemd's) with a soft bound of 1024 under a hard one of 524288 or more: VokDB's
     * connections that wait on busy loops filled it, and every new one failed with EMFILE (ClickBench at 2.6 GB). */
    {
        struct rlimit files;
        if(!getrlimit(RLIMIT_NOFILE,&files)&&files.rlim_max>files.rlim_cur){files.rlim_cur=files.rlim_max;setrlimit(RLIMIT_NOFILE,&files);}
    }
#endif
    vok_profile_if_asked();
    take_source_name();
#ifdef _WIN32
    vok_win32_utf8_console();
#endif
    vok_system_arguments(argc>0?argc-1:0,argv+(argc>0));
    vok_memory_begin();
    int64_t result,leaked;int32_t status=run_once(entry,&result,&leaked,1);
    if(status){fflush(stdout);printf("runtime R%03d\n",status);return 1;}
    if(leaked){fflush(stdout);fprintf(stderr,"vok: %lld bytes not freed\n",(long long)leaked);return 70;}
    return vok_main_status(result,kind);
}
/* A test takes at most this long unless it sets its own limit (vok/test, vitest's `test(name, fn, ms)`):
 * tests/db/run.vok ran 33 minutes with no verdict. A slower one fails as `over`, and its worker stops: the worker's
 * later tests print no line, and the cli calls the verdict incomplete. */
#define TEST_MOST_SECONDS 10
#ifndef _WIN32
/* The CPU time of this worker process (its threads), which the tests of other workers do not slow. */
static int64_t process_cpu_ns(void) {
    struct timespec t;clock_gettime(CLOCK_PROCESS_CPUTIME_ID,&t);return (int64_t)t.tv_sec*1000000000+t.tv_nsec;
}
static char over_line[512];static int over_length,over_out=-1;
/* The start of the running test and the compile time before it (ns): the limit leaves out the time the test waited on
 * kernel compiles (vok_function_compile_ns), so it measures the test, not the compiler. */
static int64_t test_began_ns,test_compiled_ns,test_began_cpu_ns;
/* Pointer to the main test thread's TLS vok_test_limit_ms so SIGALRM delivered to any worker thread still sees it. */
static _Atomic(int64_t *) test_limit_slot;
/* Each second: a test's own limit is set as it runs, and may be shorter than the default. A test is over when both its
 * time and its own CPU time pass the limit: by time alone, the tests of the other workers (a file's 30 tests on 16
 * cores) made a 6 s test of tests/db/core pass 10 s. A test that waits (a hang, a child process) is over at 6 times
 * the limit. */
static void over(int signal_number) {
    (void)signal_number;
    const int64_t compiled=vok_function_compile_ns()-test_compiled_ns;
    const int64_t spent=vok_clock_ns()-test_began_ns-compiled;
    const int64_t worked=process_cpu_ns()-test_began_cpu_ns-compiled;
    int64_t *slot=atomic_load_explicit(&test_limit_slot,memory_order_acquire);
    const int64_t ms=slot?__atomic_load_n(slot,__ATOMIC_RELAXED):vok_test_limit_ms;
    const int64_t limit=ms>0?ms*1000000:(int64_t)TEST_MOST_SECONDS*1000000000;
    if((spent<limit||worked<limit)&&spent<6*limit){alarm(1);return;}
    if(over_out>=0&&over_length>0){ssize_t wrote=write(over_out,over_line,(size_t)over_length);(void)wrote;}
    _exit(1);
}
#endif
/* One test in its own World, its output (prints and a fault's trace) caught in CAUGHT and kept only for a failure. Its
 * line, a tab and its NAME last (a vitest test's name has spaces), then the caught output as `| ` lines, go to OUT:
 * `ok|fail FINGERPRINT MILLISECONDS [reason]`, or `skip|todo FINGERPRINT 0` for a test marked so (vok/test
 * mark). A test marked to fail passes when it fails and fails when it passes. */
/* KIND (`t` its start, `d` its end) of TEST in the input log: what this process notes between the two is that test's
 * (tools/cli/test.vok testLogs), and what it notes after `d` is no test's (macOS and Windows run the tests here). */
static void note_test(char kind,const Vok_Test *test) {
    char mark[32];int n=snprintf(mark,sizeof mark,"%lld",(long long)test->fingerprint);vok_inputs_note(kind,-1,mark,(size_t)n);
}
static int run_test(FILE *out,int caught,const Vok_Test *test) {
    fflush(stdout);fflush(stderr);
    /* A program that a test starts must not inherit these copies: a browser that outlived its test held the runner's pipe
     * open, and the runner waited for its end for hours. */
    int saved_out=fcntl(1,F_DUPFD_CLOEXEC,0),saved_err=fcntl(2,F_DUPFD_CLOEXEC,0);
    if(ftruncate(caught,0)){}lseek(caught,0,SEEK_SET);dup2(caught,1);dup2(caught,2);
    vok_test_marked=0;vok_test_limit_ms=0;vok_test_soft=0;vok_test_soft_length=0;vok_test_snapshots_length=0;
#ifndef _WIN32
    atomic_store_explicit(&test_limit_slot,&vok_test_limit_ms,memory_order_release);
#endif
    note_test('t',test);
#ifndef _WIN32
    over_length=snprintf(over_line,sizeof over_line,"fail %lld 0 over its time limit: split it\t%s\n",
        (long long)test->fingerprint,test->name);
    if(over_length>=(int)sizeof over_line)over_length=(int)sizeof over_line-1;
    /* OUT is never descriptor 1, which now writes to CAUGHT: each caller gives its own descriptor for the verdicts. */
    over_out=fileno(out);test_began_ns=vok_clock_ns();test_began_cpu_ns=process_cpu_ns();
    test_compiled_ns=vok_function_compile_ns();
    signal(SIGALRM,over);alarm(1);
#endif
    const int64_t compiled_before=vok_function_compile_ns();
    struct timespec start,end;clock_gettime(CLOCK_MONOTONIC,&start);
    int64_t result,leaked;int32_t status=run_once(test->run,&result,&leaked,0);
    note_test('d',test);
#ifndef _WIN32
    alarm(0);
#endif
    clock_gettime(CLOCK_MONOTONIC,&end);
    fflush(stdout);fflush(stderr);
    /* The failed soft expectations follow what the test printed, in its output. */
    if(vok_test_soft_length>0&&write(1,vok_test_soft_text,(size_t)vok_test_soft_length)){}
    dup2(saved_out,1);dup2(saved_err,2);close(saved_out);close(saved_err);
    long long ms=(long long)(end.tv_sec-start.tv_sec)*1000+(end.tv_nsec-start.tv_nsec)/1000000;
    const char *name=test->name;long long fingerprint=(long long)test->fingerprint;
    /* `compile MILLISECONDS`, a tab and NAME: the time the test waited on kernel compiles, which its limit left out. */
    const long long compiled=(long long)((vok_function_compile_ns()-compiled_before)/1000000);
    if(compiled>0)fprintf(out,"compile %lld\t%s\n",compiled,name);
    /* `snapshot`, a tab, NAME, a tab, and a toMatchSnapshot's hint and value, escaped (fault.vok vok_test_snapshot). */
    for(int64_t at=0;at<vok_test_snapshots_length;){
        const char *line=vok_test_snapshots+at;
        const char *end=memchr(line,'\n',(size_t)(vok_test_snapshots_length-at));
        int64_t len=end?(int64_t)(end-line):(vok_test_snapshots_length-at);
        fprintf(out,"snapshot\t%s\t%.*s\n",name,(int)len,line);
        at+=len+(end?1:0);
    }
    const int64_t marked=vok_test_marked;
    if(marked==1||marked==2){fprintf(out,"%s %lld 0\t%s\n",marked==1?"skip":"todo",fingerprint,name);return 0;}
    const int passed=!status&&result&&!leaked&&!vok_test_soft;
    if(marked==3){
        if(!passed){fprintf(out,"ok %lld %lld\t%s\n",fingerprint,ms,name);return 0;}
        fprintf(out,"fail %lld %lld passed, but it is marked to fail\t%s\n",fingerprint,ms,name);return 1;
    }
    if(passed){fprintf(out,"ok %lld %lld\t%s\n",fingerprint,ms,name);return 0;}
    if(status)fprintf(out,"fail %lld %lld R%03d\t%s\n",fingerprint,ms,status,name);
    else if(!result)fprintf(out,"fail %lld %lld false\t%s\n",fingerprint,ms,name);
    else if(leaked)fprintf(out,"fail %lld %lld leaked %lld\t%s\n",fingerprint,ms,(long long)leaked,name);
    else fprintf(out,"fail %lld %lld %lld soft expectations failed\t%s\n",fingerprint,ms,(long long)vok_test_soft,name);
    lseek(caught,0,SEEK_SET);FILE *text=fdopen(dup(caught),"r");char line[4096];int start_of_line=1;
    while(text&&fgets(line,sizeof line,text)){fprintf(out,"%s%s",start_of_line?"| ":"",line);start_of_line=strchr(line,'\n')!=NULL;}
    if(!start_of_line)fputc('\n',out);
    if(text)fclose(text);
    return 1;
}
#if !defined(_WIN32) && !defined(__APPLE__)
/* VOK_TEST_JOBS=DIR:N (tools/cli/test.vok runJobs): the N job tokens of the run, the lock files DIR/job-K. A test
 * holds one while it runs. Read with getenv, not as an input: the tokens change no outcome. */
static int test_jobs(char *dir,size_t room) {
    const char *text=getenv("VOK_TEST_JOBS");const char *colon=text?strrchr(text,':'):NULL;
    if(!colon||(size_t)(colon-text)>=room)return 0;
    memcpy(dir,text,(size_t)(colon-text));dir[colon-text]=0;
    long n=strtol(colon+1,NULL,10);return n>0&&n<4096?(int)n:0;
}
/* What spare_job gives a worker that takes over the lane's token. */
#define ON_LANE (-2)
/* A free token of DIR's N (test_jobs) for a worker past the first, as make's jobserver: the first worker runs on the
 * token of the lane that runs this file, and *LANE names the worker that runs on it. It polls, and gives up (-1) once
 * no test is left (*NEXT reached PICKED), so a wait never holds up a process that an outer run waits for. The
 * descriptor gives it back. When the lane's worker ended early (a test over its limit, a crash; *LANE is -1), the
 * worker takes the lane (ON_LANE): the outer run's lanes hold every token, and the spares waited on them for hours
 * (tests/db on backup, 2026-11-17). */
static int spare_job(const char *dir,int n,int64_t worker,_Atomic int32_t *next,_Atomic int32_t *lane,int32_t picked) {
    char path[4200];
    while(atomic_load(next)<picked){
        int32_t free_lane=-1;if(atomic_compare_exchange_strong(lane,&free_lane,(int32_t)worker))return ON_LANE;
        for(int k=0;k<n;k++){
            snprintf(path,sizeof path,"%s/job-%d",dir,(int)((worker+k)%n));
            int fd=open(path,O_RDWR|O_CREAT|O_CLOEXEC,0600);if(fd<0)return -1;
            if(flock(fd,LOCK_EX|LOCK_NB)==0)return fd;
            close(fd);
        }
        struct timespec pause={0,20000000};nanosleep(&pause,NULL);
    }
    return -1;
}
#endif
/* argv[1], when given, selects tests by position ('1' runs one). The
 * selected tests run in up to one worker process per CPU (or per job token of
 * the run, test_jobs), each test in its own World; each worker takes the next
 * test as it finishes one, and its lines reach stdout whole, in test order.
 * The fingerprints are also in the IR (compiler/entry.vok emitTests). */
int vok_test_main(int argc,char **argv,const Vok_Test *tests,int32_t count) {
    vok_spawn_dies_with_parent=1;
    (void)vok_cpu_level();
    vok_profile_if_asked();  /* each forked worker starts its own (vok_profile_forked) */
    take_source_name();
    vok_function_compile_foreground=1;  /* a test waits on its kernels: no idle priority */
    const char *selection=argc>1?argv[1]:NULL;size_t selected=selection?strlen(selection):0;
    int32_t chosen[count>0?count:1];int32_t picked=0;
    for(int32_t i=0;i<count;i++)if(!selection||((size_t)i<selected&&selection[i]=='1'))chosen[picked++]=i;
#if defined(_WIN32) || defined(__APPLE__)
    /* No fork: the tests run here, one after another, each in its own World. A macOS child forked without exec
     * cannot reach system services (XPC), so Metal could not compile a kernel there. */
    /* The verdicts go to a copy of stdout: run_test points descriptor 1 at the caught output while a test runs. */
    FILE *scratch=tmpfile();int verdict=scratch?dup(1):-1;FILE *verdicts=verdict>=0?fdopen(verdict,"w"):NULL;
    if(!verdicts){perror("tests");return 2;}
    int failed=0;
    for(int32_t k=0;k<picked;k++){failed+=run_test(verdicts,fileno(scratch),&tests[chosen[k]]);fflush(verdicts);}
    fclose(verdicts);fclose(scratch);return failed?1:0;
#else
    char jobs[4096];const int tokens=test_jobs(jobs,sizeof jobs);
    int64_t workers=tokens>0?tokens:vok_cpus();if(workers>picked)workers=picked;if(workers<1)workers=1;
    /* The next test to take, shared by the workers: a fixed stride left one worker with the slow tests. Then the worker
     * that runs on the lane's token (spare_job), -1 once it ended. */
    _Atomic int32_t *next=mmap(NULL,2*sizeof(int32_t),PROT_READ|PROT_WRITE,MAP_SHARED|MAP_ANONYMOUS,-1,0);
    if(next==MAP_FAILED){perror("mmap");return 2;}
    _Atomic int32_t *lane=next+1;atomic_store(next,0);atomic_store(lane,0);
    int pipes[workers][2];pid_t pids[workers];
    for(int64_t w=0;w<workers;w++){
        /* A compiler server started by a test must not retain its worker's verdict pipe. */
        if(vok_process_lifeline(pipes[w])){perror("pipe");return 2;}
        fflush(stdout);fflush(stderr);
        pids[w]=fork();
        if(pids[w]<0){perror("fork");return 2;}
        if(pids[w]==0){
            vok_profile_forked();
            for(int64_t other=0;other<=w;other++)if(other!=w)close(pipes[other][0]);
            close(pipes[w][0]);FILE *out=fdopen(pipes[w][1],"w");FILE *scratch=tmpfile();
            if(!out||!scratch)_exit(2);
            int failures=0;int on_lane=tokens==0||w==0;
            for(;;){
                int job=on_lane?-1:spare_job(jobs,tokens,w,next,lane,picked);
                if(job==ON_LANE){on_lane=1;job=-1;}
                if(!on_lane&&job<0)break;
                const int32_t k=atomic_fetch_add(next,1);
                if(k<picked){failures+=run_test(out,fileno(scratch),&tests[chosen[k]]);fflush(out);}
                if(job>=0)close(job);
                if(k>=picked)break;
            }
            fclose(out);_exit(failures?1:0);
        }
        close(pipes[w][1]);
    }
    /* Every pipe is drained at once, each worker's lines kept until the end: read one after another, a worker
     * blocked on its full pipe held its job token from a worker read first. */
    int failures=0;char buffer[65536];char *kept[workers];size_t sizes[workers];struct pollfd polled[workers];
    for(int64_t w=0;w<workers;w++){kept[w]=NULL;sizes[w]=0;polled[w].fd=pipes[w][0];polled[w].events=POLLIN;}
    for(int64_t open_pipes=workers;open_pipes>0;){
        if(poll(polled,(nfds_t)workers,-1)<0){if(errno==EINTR)continue;perror("poll");return 2;}
        for(int64_t w=0;w<workers;w++){
            if(polled[w].fd<0||!polled[w].revents)continue;
            ssize_t got=read(polled[w].fd,buffer,sizeof buffer);
            if(got<0&&errno==EINTR)continue;
            if(got<=0){
                close(polled[w].fd);polled[w].fd=-1;open_pipes--;
                int32_t ended=(int32_t)w;atomic_compare_exchange_strong(lane,&ended,-1);
                continue;
            }
            char *grown=realloc(kept[w],sizes[w]+(size_t)got);if(!grown){perror("tests");return 2;}
            memcpy(grown+sizes[w],buffer,(size_t)got);kept[w]=grown;sizes[w]+=(size_t)got;
        }
    }
    for(int64_t w=0;w<workers;w++){
        if(sizes[w])fwrite(kept[w],1,sizes[w],stdout);
        free(kept[w]);int state=0;while(waitpid(pids[w],&state,0)<0&&errno==EINTR){}
        if(!WIFEXITED(state)||WEXITSTATUS(state))failures=1;
    }
    munmap((void*)next,2*sizeof(int32_t));
    fflush(stdout);return failures?1:0;
#endif
}

/* Process signals as a stream a task reads (vok/system System.signals),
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
/* The longest executable path read: Windows' PATH_MAX (260) is shorter than its long paths. */
enum {EXECUTABLE_BYTES=4096};
size_t vok_executable_path(char *out,size_t size) {
    errno=0;
#if defined(__linux__)
    ssize_t n=readlink("/proc/self/exe",out,size);
    if(n<=0||(size_t)n>=size)return 0;
    out[n]='\0';return (size_t)n;
#elif defined(__APPLE__)
    char found[EXECUTABLE_BYTES];uint32_t room=sizeof found;
    if(_NSGetExecutablePath(found,&room)!=0)return 0;
    char *resolved=realpath(found,NULL);if(!resolved)return 0;
    size_t n=strlen(resolved);if(n<size)memcpy(out,resolved,n+1);
    free(resolved);return n<size?n:0;
#elif defined(_WIN32)
    wchar_t wide[EXECUTABLE_BYTES];DWORD length=GetModuleFileNameW(NULL,wide,EXECUTABLE_BYTES);
    if(!length||length>=EXECUTABLE_BYTES)return 0;
    int n=WideCharToMultiByte(CP_UTF8,0,wide,(int)length,out,(int)size-1,NULL,NULL);
    if(n<=0)return 0;
    out[n]='\0';return (size_t)n;
#else
    (void)out;(void)size;return 0;
#endif
}
/* 1 when this live host can load generations into memory with LLVM: one on the system's C library. A static host on
 * Vok's runs native whatever VOK_LIVE_JIT says: given 1 from a test run, one failed to load LLVM's libraries
 * (libicuuc: undefined symbol __timezone). */
int vok_live_can_jit(void) {
#ifdef VOK_LIBC
    return 0;
#else
    return 1;
#endif
}
static uint32_t read_u32_le(const unsigned char *p) {
    return (uint32_t)p[0] | ((uint32_t)p[1] << 8) | ((uint32_t)p[2] << 16) | ((uint32_t)p[3] << 24);
}
static uint64_t read_u64_le(const unsigned char *p) {
    return (uint64_t)read_u32_le(p) | ((uint64_t)read_u32_le(p + 4) << 32);
}
static void bundle_mkdir_p(const char *dir) {
    char tmp[EXECUTABLE_BYTES + 128];
    size_t len = strlen(dir);
    if (len == 0 || len >= sizeof(tmp)) return;
    memcpy(tmp, dir, len + 1);
    for (size_t i = 1; i < len; i++) {
        if (tmp[i] == '/' || tmp[i] == '\\') {
            char saved = tmp[i];
            tmp[i] = '\0';
#ifdef _WIN32
            _mkdir(tmp);
#else
            mkdir(tmp, 0755);
#endif
            tmp[i] = saved;
        }
    }
#ifdef _WIN32
    _mkdir(tmp);
#else
    mkdir(tmp, 0755);
#endif
}
static int bundle_valid_name(const char *name, uint32_t len) {
    if (len == 0 || len > 240) return 0;
    for (uint32_t i = 0; i < len; i++) {
        char c = name[i];
        if (c == '/' || c == '\\' || c == '\0') return 0;
        if (c == '.' && i + 1 < len && name[i + 1] == '.') return 0;
    }
    return 1;
}
/* A self-contained --single-binary executable embeds its generation .so and required unit .so files
 * after the host executable with a 32-byte GIZBNDL1 footer. Extracted once per hash into the user cache. */
static int vok_live_bundle(const char *exe_path, char *generation, size_t room) {
    FILE *f = fopen(exe_path, "rb");
    if (!f) return 0;
    if (fseek(f, 0, SEEK_END) != 0) { fclose(f); return 0; }
    long total = ftell(f);
    if (total < 32) { fclose(f); return 0; }
    if (fseek(f, total - 32, SEEK_SET) != 0) { fclose(f); return 0; }
    unsigned char footer[32];
    if (fread(footer, 1, 32, f) != 32 || memcmp(footer + 24, "GIZBNDL1", 8) != 0) { fclose(f); return 0; }
    uint64_t offset = read_u64_le(footer);
    uint64_t count = read_u64_le(footer + 8);
    uint64_t hash = read_u64_le(footer + 16);
    if (count == 0 || count > 256 || offset >= (uint64_t)(total - 32)) { fclose(f); return 0; }
    char base[EXECUTABLE_BYTES];
    const char *xdg = getenv("XDG_CACHE_HOME");
    const char *home = getenv("HOME");
#ifdef _WIN32
    const char *local = getenv("LOCALAPPDATA");
    if (local && local[0]) snprintf(base, sizeof base, "%s/vok/bundle", local);
    else snprintf(base, sizeof base, "./.vok-bundle");
#else
    if (xdg && xdg[0]) snprintf(base, sizeof base, "%s/vok/bundle", xdg);
    else if (home && home[0]) snprintf(base, sizeof base, "%s/.cache/vok/bundle", home);
    else snprintf(base, sizeof base, "/tmp/vok-bundle");
#endif
    char dir[EXECUTABLE_BYTES + 64];
    snprintf(dir, sizeof dir, "%s/%016llx", base, (unsigned long long)hash);
    char ready[EXECUTABLE_BYTES + 80];
    snprintf(ready, sizeof ready, "%s/.ready", dir);
    char main_name[256];
    main_name[0] = '\0';
    FILE *rf = fopen(ready, "rb");
    if (rf) {
        if (fgets(main_name, sizeof main_name, rf)) main_name[strcspn(main_name, "\r\n")] = '\0';
        fclose(rf);
    }
    if (!main_name[0]) {
        bundle_mkdir_p(base);
        char stage[EXECUTABLE_BYTES + 96];
#ifdef _WIN32
        snprintf(stage, sizeof stage, "%s.tmp.%lu", dir, (unsigned long)GetCurrentProcessId());
#else
        snprintf(stage, sizeof stage, "%s.tmp.%ld", dir, (long)getpid());
#endif
        bundle_mkdir_p(stage);
        if (fseek(f, (long)offset, SEEK_SET) != 0) { fclose(f); return 0; }
        unsigned char buf[65536];
        for (uint64_t i = 0; i < count; i++) {
            unsigned char hdr[12];
            if (fread(hdr, 1, 12, f) != 12) { fclose(f); return 0; }
            uint32_t nlen = read_u32_le(hdr);
            uint64_t dlen = read_u64_le(hdr + 4);
            char name[256];
            if (nlen >= sizeof name || fread(name, 1, nlen, f) != nlen) { fclose(f); return 0; }
            name[nlen] = '\0';
            if (!bundle_valid_name(name, nlen)) { fclose(f); return 0; }
            if (i == 0) memcpy(main_name, name, nlen + 1);
            char out_path[EXECUTABLE_BYTES + 360];
            snprintf(out_path, sizeof out_path, "%s/%s", stage, name);
            FILE *out = fopen(out_path, "wb");
            if (!out) { fclose(f); return 0; }
            uint64_t left = dlen;
            while (left > 0) {
                size_t chunk = left > sizeof buf ? sizeof buf : (size_t)left;
                if (fread(buf, 1, chunk, f) != chunk || fwrite(buf, 1, chunk, out) != chunk) {
                    fclose(out); fclose(f); return 0;
                }
                left -= chunk;
            }
            fclose(out);
#ifndef _WIN32
            chmod(out_path, 0755);
#endif
        }
        char stage_ready[EXECUTABLE_BYTES + 112];
        snprintf(stage_ready, sizeof stage_ready, "%s/.ready", stage);
        FILE *sr = fopen(stage_ready, "wb");
        if (sr) { fprintf(sr, "%s\n", main_name); fclose(sr); }
        if (rename(stage, dir) != 0) {
            /* Another process may have extracted the same immutable hash concurrently. */
            FILE *check = fopen(ready, "rb");
            if (!check) { fclose(f); return 0; }
            fclose(check);
        }
    }
    fclose(f);
    if (!main_name[0]) return 0;
    int wrote = snprintf(generation, room, "%s/%s", dir, main_name);
    if (wrote <= 0 || (size_t)wrote >= room) return 0;
#ifdef _WIN32
    _putenv_s("VOK_LIVE_JIT", "0");
#else
    setenv("VOK_LIVE_JIT", "0", 1);
#endif
    return 1;
}
/* A program made of a live generation (tools/cli/build.vok hostedProgram): a link of the live host beside EXE.program,
 * which names its generation, then the JIT's LLVM library or an empty line for native. 1 when this process is one: the
 * generation is in GENERATION and the engine in VOK_LIVE_JIT and VOK_JIT_LIBRARY; 0 when it is the host. A
 * program found by its own file runs again as itself when it starts sys.executable(), also with no environment. */
int vok_live_program(char *generation,size_t room) {
    char path[EXECUTABLE_BYTES+16];size_t n=vok_executable_path(path,EXECUTABLE_BYTES);
    if(!n||room<2)return 0;
    memcpy(path+n,".program",9);
    FILE *file=fopen(path,"r");
    if(!file){
        path[n]='\0';
        return vok_live_bundle(path,generation,room);
    }
    char library[EXECUTABLE_BYTES];library[0]='\0';
    int found=fgets(generation,(int)room,file)!=NULL;
    if(found&&!fgets(library,sizeof library,file))library[0]='\0';
    fclose(file);
    if(!found)return 0;
    generation[strcspn(generation,"\n")]='\0';library[strcspn(library,"\n")]='\0';
    /* A generation named without a folder lies beside the program (a program built to a folder, main.vok build). */
    if(generation[0]&&!strchr(generation,'/')){
        char *slash=strrchr(path,'/');size_t dir=slash?(size_t)(slash-path)+1:0,own=strlen(generation);
        if(dir+own+1>room)return 0;
        memmove(generation+dir,generation,own+1);memcpy(generation,path,dir);
    }
#ifdef _WIN32
    _putenv_s("VOK_LIVE_JIT",library[0]?"1":"0");if(library[0])_putenv_s("VOK_JIT_LIBRARY",library);
#else
    setenv("VOK_LIVE_JIT",library[0]?"1":"0",1);if(library[0])setenv("VOK_JIT_LIBRARY",library,1);
#endif
    return generation[0]!='\0';
}
/* Language ids are the Linux numbers (sdk/core/system.vok HUP..WINCH); the platform's come from <signal.h>. Every signal a
 * handler may catch, as Node's process.on takes them (signal-exit subscribes to ABRT, ALRM, XCPU, PWR... and
 * foreground-child does so without a try: tap stopped at the first refused one, 10/16), except KILL and STOP, which no
 * handler catches, CHLD, which libuv's uv_spawn handles, and the faults (ILL, BUS, FPE, SEGV): after a handler returns
 * the kernel runs the faulting instruction again, so a counted fault would never end. */
int vok_signal_platform(int64_t id) {
#ifdef _WIN32
    return (int)id;  /* libuv's process kill takes Linux's numbers there (uv-win.h) */
#else
    switch (id) {
        case 0: return 0;
        case 1: return SIGHUP; case 2: return SIGINT; case 3: return SIGQUIT; case 4: return SIGILL; case 5: return SIGTRAP;
        case 6: return SIGABRT; case 7: return SIGBUS; case 8: return SIGFPE; case 9: return SIGKILL; case 10: return SIGUSR1;
        case 11: return SIGSEGV; case 12: return SIGUSR2; case 13: return SIGPIPE; case 14: return SIGALRM; case 15: return SIGTERM;
        case 17: return SIGCHLD; case 18: return SIGCONT; case 19: return SIGSTOP; case 20: return SIGTSTP; case 21: return SIGTTIN;
        case 22: return SIGTTOU; case 23: return SIGURG; case 24: return SIGXCPU; case 25: return SIGXFSZ; case 26: return SIGVTALRM;
        case 27: return SIGPROF; case 28: return SIGWINCH; case 31: return SIGSYS;
#ifdef SIGSTKFLT
        case 16: return SIGSTKFLT;
#endif
#ifdef SIGIO
        case 29: return SIGIO;
#endif
#ifdef SIGPWR
        case 30: return SIGPWR;
#endif
        default: return -1;
    }
#endif
}
int64_t vok_signal_id(int platform) {
    for (int64_t id = 1; id < 32; id++) if (vok_signal_platform(id) == platform) return id;
    return platform;
}
static int platform_signal(int64_t id) {
#ifdef _WIN32
    /* The C runtime raises only these two from a console (Ctrl+C; a close or shutdown ends the process). */
    return id == 2 ? SIGINT : id == 15 ? SIGTERM : 0;
#else
    switch (id) {
        case 4: case 7: case 8: case 9: case 11: case 17: case 19: return 0;
        default: { int platform = vok_signal_platform(id); return platform > 0 ? platform : 0; }
    }
#endif
}
enum { IDS = 32, SUBSCRIPTIONS = 64 };  /* language ids are the Linux numbers; WINCH is 28 */
/* Signals counted since the process started, by language id. */
static _Atomic uint64_t arrived[IDS];
static atomic_flag installing = ATOMIC_FLAG_INIT;
static _Atomic uint32_t installed;  /* bit per language id */
static pthread_mutex_t subscriptions_lock = PTHREAD_MUTEX_INITIALIZER;
typedef struct {
    _Atomic int used;
    _Atomic uint32_t ids;       /* bit per language id this subscription reads */
    uint64_t taken[IDS];        /* arrived[id] when this subscription last took one */
    _Atomic(Vok_IOOp *) parked;  /* the operation of its parked reader */
    Vok_TaskDefer defer;    /* closes it when the task that opened it ends */
    _Atomic uint32_t generation;
    uint32_t owner_tag;
    int closed, deferred;
} Subscription;
static Subscription subscriptions[SUBSCRIPTIONS];

#ifndef _WIN32
/* Async-signal-safe self-pipe: arrive() writes 1 byte to signal_pipe[1] instead of calling vok_io_signal()
 * (which locks signal_lock / touches profiler state / calls uv_async_send) inside a POSIX signal handler. */
static int signal_pipe[2] = {-1, -1};
static pthread_once_t signal_relay_once = PTHREAD_ONCE_INIT;
static void *signal_relay_loop(void *unused) {
    (void)unused;
    unsigned char buf[64];
    for (;;) {
        ssize_t n = read(signal_pipe[0], buf, sizeof buf);
        if (n < 0) { if (errno == EINTR) continue; break; }
        if (n == 0) break;
        for (int i = 0; i < SUBSCRIPTIONS; i++) {
            if (!atomic_load(&subscriptions[i].used)) continue;
            uint32_t ids = atomic_load(&subscriptions[i].ids);
            if (!ids) continue;
            Vok_IOOp *parked = atomic_exchange(&subscriptions[i].parked, NULL);
            if (parked) vok_io_signal(parked);
        }
    }
    return NULL;
}
static void signal_relay_setup(void) {
    if (pipe(signal_pipe) != 0) { signal_pipe[0] = signal_pipe[1] = -1; return; }
    for (int i = 0; i < 2; i++) fcntl(signal_pipe[i], F_SETFD, FD_CLOEXEC);
    fcntl(signal_pipe[1], F_SETFL, O_NONBLOCK);
    pthread_t thread;
    if (pthread_create(&thread, NULL, signal_relay_loop, NULL) == 0) pthread_detach(thread);
}
#endif
static void arrive(int platform) {
    int saved = errno;
#ifdef _WIN32
    signal(platform, arrive);  /* the C runtime resets a handler to SIG_DFL before it calls it */
    for (int64_t id = 0; id < IDS; id++) {
        if (platform_signal(id) != platform) continue;
        atomic_fetch_add(&arrived[id], 1);
        for (int i = 0; i < SUBSCRIPTIONS; i++) {
            if (!atomic_load(&subscriptions[i].used) || !(atomic_load(&subscriptions[i].ids) & (1u << id))) continue;
            Vok_IOOp *parked = atomic_exchange(&subscriptions[i].parked, NULL);
            if (parked) vok_io_signal(parked);
        }
    }
#else
    int matched = 0;
    for (int64_t id = 0; id < IDS; id++) {
        if (platform_signal(id) != platform) continue;
        atomic_fetch_add(&arrived[id], 1);
        matched = 1;
    }
    if (matched && signal_pipe[1] >= 0) {
        unsigned char b = (unsigned char)(platform & 0xff);
        ssize_t r = write(signal_pipe[1], &b, 1);
        (void)r;
    }
#endif
    errno = saved;
}
static int install(uint32_t ids) {
#ifndef _WIN32
    pthread_once(&signal_relay_once, signal_relay_setup);
#endif
    while (atomic_flag_test_and_set(&installing)) {
#if defined(__x86_64__)
        __builtin_ia32_pause();
#elif defined(__aarch64__)
        __asm__ __volatile__("yield");
#endif
    }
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
static int64_t handle_of(int index) { return (int64_t)atomic_load(&subscriptions[index].generation) << 8 | (int64_t)(index + 1); }
static Subscription *find_locked(int64_t handle) {
    int64_t index = (handle & 0xff) - 1;
    if (handle <= 0 || index < 0 || index >= SUBSCRIPTIONS) return NULL;
    Subscription *subscription = &subscriptions[index];
    if (!atomic_load(&subscription->used) || subscription->closed || (int64_t)atomic_load(&subscription->generation) != handle >> 8) return NULL;
    return subscription;
}
static void close_subscription_locked(Subscription *subscription) {
    atomic_store(&subscription->ids, 0);
    if (!subscription->closed) {
        subscription->closed = 1;
        atomic_fetch_add(&subscription->generation, 1);
    }
    /* A reader parked in another task wakes and finds the subscription closed. */
    Vok_IOOp *parked = atomic_exchange(&subscription->parked, NULL);
    if (parked) vok_io_signal(parked);
    if (!subscription->deferred) atomic_store(&subscription->used, 0);
}
static void ended(Vok_Context *context, Vok_TaskDefer *defer) {
    (void)context;
    Subscription *subscription = (Subscription *)((char *)defer - offsetof(Subscription, defer));
    pthread_mutex_lock(&subscriptions_lock);
    subscription->deferred = 0;
    close_subscription_locked(subscription);
    pthread_mutex_unlock(&subscriptions_lock);
}
/* A subscription to the signals in IDS (a bit per language id): a handle, or a negative error. */
int64_t vok_system_signals(int32_t *status, Vok_Context *context, int64_t ids) {
    (void)status;
    if (ids <= 0 || ids >= ((int64_t)1 << IDS)) return UV_EINVAL;
    for (int64_t id = 0; id < IDS; id++) if ((ids & ((int64_t)1 << id)) && !platform_signal(id)) return UV_EINVAL;
    pthread_mutex_lock(&subscriptions_lock);
    for (int i = 0; i < SUBSCRIPTIONS; i++) {
        if (atomic_load(&subscriptions[i].used)) continue;
        Subscription *subscription = &subscriptions[i];
        subscription->closed = 0;
        subscription->deferred = 0;
        subscription->owner_tag = vok_thread_tag();
        atomic_store(&subscription->parked, NULL);
        for (int64_t id = 0; id < IDS; id++) subscription->taken[id] = atomic_load(&arrived[id]);
        atomic_store(&subscription->ids, (uint32_t)ids);
        atomic_store(&subscription->used, 1);
        int error = install((uint32_t)ids);
        if (error) {
            close_subscription_locked(subscription);
            pthread_mutex_unlock(&subscriptions_lock);
            return error;
        }
        memset(&subscription->defer, 0, sizeof subscription->defer);
        subscription->defer.run = ended; vok_task_defer(context, &subscription->defer);
        subscription->deferred = 1;
        int64_t handle = handle_of(i);
        pthread_mutex_unlock(&subscriptions_lock);
        return handle;
    }
    pthread_mutex_unlock(&subscriptions_lock);
    return UV_EMFILE;
}
typedef struct { Vok_Task *task; int fired; } Reader;
static void woken(void *user, Vok_IOResult result) {
    (void)result; Reader *reader = user; reader->fired = 1; vok_task_wake(reader->task);
}
/* The language id of the next signal this subscription has not read, in the
 * order the ids are numbered when several wait; it parks until one comes. */
int64_t vok_system_signals_next(int32_t *status, Vok_Context *context, int64_t handle) {
    for (;;) {
        pthread_mutex_lock(&subscriptions_lock);
        Subscription *subscription = find_locked(handle);
        if (!subscription) { pthread_mutex_unlock(&subscriptions_lock); return UV_EBADF; }
        uint32_t ids = atomic_load(&subscription->ids);
        for (int64_t id = 0; id < IDS; id++) {
            if (!(ids & (1u << id))) continue;
            if (atomic_load(&arrived[id]) > subscription->taken[id]) {
                subscription->taken[id]++;
                pthread_mutex_unlock(&subscriptions_lock);
                return id;
            }
        }
        /* Reject concurrent readers on the same subscription handle instead of clobbering parked and leaking the first op. */
        if (atomic_load(&subscription->parked) != NULL) { pthread_mutex_unlock(&subscriptions_lock); return UV_EBUSY; }
        Reader reader = {vok_task_current(context), 0};
        Vok_IOOp *operation = NULL;
        if (vok_services_signal_open(context->world_services, 0, woken, &reader, &operation)) {
            pthread_mutex_unlock(&subscriptions_lock);
            *status = VOK_FAULT_MEMORY; return 0;
        }
        atomic_store(&subscription->parked, operation);
        /* A signal that came before the operation was parked would wake nothing: look again. */
        int early = 0;
        for (int64_t id = 0; id < IDS; id++) if ((ids & (1u << id)) && atomic_load(&arrived[id]) > subscription->taken[id]) early = 1;
        if (early) {
            Vok_IOOp *expected = operation;
            if (atomic_compare_exchange_strong(&subscription->parked, &expected, NULL)) vok_io_signal(operation);
        }
        pthread_mutex_unlock(&subscriptions_lock);
        int32_t fault = 0;
        while (!reader.fired && !fault) fault = vok_task_park(context);
        if (!reader.fired) {
            /* Cancelled: complete the operation ourselves unless the handler took it; it points at this frame. */
            Vok_IOOp *expected = operation;
            if (atomic_compare_exchange_strong(&subscription->parked, &expected, NULL)) vok_io_signal(operation);
            while (!reader.fired) vok_task_settle(context);
        }
        if (fault) { *status = fault; return 0; }
    }
}
int64_t vok_system_signals_close(int32_t *status, Vok_Context *context, int64_t handle) {
    (void)status; (void)context;
    pthread_mutex_lock(&subscriptions_lock);
    Subscription *subscription = find_locked(handle);
    if (!subscription) { pthread_mutex_unlock(&subscriptions_lock); return 0; }
    if (subscription->deferred && subscription->owner_tag == vok_thread_tag()) {
        vok_task_undefer(&subscription->defer);
        subscription->deferred = 0;
    }
    close_subscription_locked(subscription);
    pthread_mutex_unlock(&subscriptions_lock);
    return 1;
}
#include <unistd.h> /* access and X_OK, on Windows too (mingw), as replay.c reads them */
/* execvp's search for PROGRAM, as a child would run it: a path (from CWD when relative), or a file in the PATH of ENV
 * (this process's when ENV is NULL). The file goes to PATH (SIZE bytes): 1 when it is executable, 0 when there is none,
 * and -1 when the search met a relative PATH entry first, whose meaning depends on the folder the child starts in. A
 * program written with a slash leaves its path in PATH either way. */
int vok_program_path(const char *program,const char *cwd,char *const *env,char *path,size_t size) {
    if(strchr(program,'/')){
        int written=program[0]=='/'||!cwd?snprintf(path,size,"%s",program):snprintf(path,size,"%s/%s",cwd,program);
        return written>=0&&(size_t)written<size&&access(path,X_OK)==0;
    }
    const char *search=NULL;
    if(env){for(char *const *entry=env;*entry;entry++)if(strncmp(*entry,"PATH=",5)==0){search=*entry+5;break;}}
    else search=getenv("PATH");
    if(!search)search="/usr/local/bin:/usr/bin:/bin";
    int relative=0;
    for(const char *at=search;;){
        const char *end=strchr(at,':');size_t length=end?(size_t)(end-at):strlen(at);
        if(!length||at[0]!='/')relative=1;
        int written=snprintf(path,size,"%.*s/%s",(int)(length?length:1),length?at:".",program);
        if(written>=0&&(size_t)written<size&&access(path,X_OK)==0)return relative?-1:1;
        if(!end)return 0;
        at=end+1;
    }
}
