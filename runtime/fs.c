// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

#define _POSIX_C_SOURCE 200809L
#define _DEFAULT_SOURCE
#if defined(__APPLE__)
#define _DARWIN_C_SOURCE
#endif
#include "fs.h"
#include "task.h"
#include "replay.h"
#include <errno.h>
#include <stdatomic.h>
#include <stdlib.h>
#include <string.h>
#ifdef _WIN32
#include "win32.h"
#else
#include <sys/stat.h>
#include <sys/file.h>
#include <fcntl.h>
#include <unistd.h>
#include <dirent.h>
#include <limits.h>
#endif
#include <stdio.h>
#include <stdbool.h>
#if defined(__linux__)
#include <sys/syscall.h>
#include <sys/epoll.h>
#include <sys/socket.h>
#include <sys/ioctl.h>
#include <linux/fs.h>
/* statx by its system call: glibc wraps it only from 2.28, and a release runs on 2.27 (tools/native/payload.giz). */
#include <linux/stat.h>
#include <sys/uio.h>
#include <sys/xattr.h>
#include <sys/inotify.h>
#elif defined(__APPLE__)
#include <sys/xattr.h>
#include <sys/socket.h>
#include <sys/mount.h>
#endif
#if defined(__APPLE__)
#define XATTR_OPTIONS ,0,0
#define SET_OPTIONS ,0,0
#define REMOVE_OPTIONS ,0
#define NO_ATTRIBUTE ENOATTR
#else
#define XATTR_OPTIONS
#define SET_OPTIONS ,0
#define REMOVE_OPTIONS
#define NO_ATTRIBUTE ENODATA
#endif
#define FS_CAP_KIND UINT32_C(0xfffffff0)
#define FS_FILE_KIND UINT32_C(0xfffffff1)
#define FS_ENTRIES_KIND UINT32_C(0xfffffff2)
/* NOWAIT_REFUSED: the file system refused RWF_NOWAIT for this file (ZFS: EOPNOTSUPP), so gizlang_fs_read_now no longer
 * tries it: each try cost a failed syscall before the pool read. */
typedef struct {int fd;uint32_t permissions;int temporary_parent;char temporary_name[32];_Atomic int nowait_refused;} FileGrant;
/* fchmodat(PARENT, NAME, MODE, AT_SYMLINK_NOFOLLOW). glibc before 2.32 refuses that flag without a call (EOPNOTSUPP),
 * and a release runs on 2.27: every installer publish failed there. This is 2.32's own emulation, on all versions. */
static int chmod_entry(int parent,const char *name,mode_t mode) {
#if defined(__linux__)
    int fd=openat(parent,name,O_PATH|O_NOFOLLOW|O_CLOEXEC);if(fd<0)return -1;
    struct stat info;char at[32];int result=-1;
    if(fstat(fd,&info)<0){}
    else if(S_ISLNK(info.st_mode))errno=EOPNOTSUPP;
    else{snprintf(at,sizeof(at),"/proc/self/fd/%d",fd);result=chmod(at,mode);}
    int saved=errno;close(fd);errno=saved;return result;
#else
    return fchmodat(parent,name,mode,AT_SYMLINK_NOFOLLOW);
#endif
}
/* Resource destructor: descriptor-relative and never follows a symlink. */
static int32_t remove_contents(int fd) {
    /* The owner may have made its temporary directories unreadable. Restore
     * private traversal permission on the held inode, never on a linked target. */
    if(fchmod(fd,GIZLANG_FS_DIRECTORY_MODE)<0)return -errno;
    int copy=openat(fd,".",O_RDONLY|O_DIRECTORY|O_CLOEXEC);
    if(copy<0)return -errno;
    DIR *dir=fdopendir(copy);if(!dir){int error=-errno;close(copy);return error;}
    int32_t error=0;struct dirent *entry;
    for(;;){
        errno=0;entry=readdir(dir);if(!entry){if(errno&&!error)error=-errno;break;}
        if(!strcmp(entry->d_name,".")||!strcmp(entry->d_name,".."))continue;
        struct stat info;
        if(fstatat(fd,entry->d_name,&info,AT_SYMLINK_NOFOLLOW)<0){if(!error)error=-errno;continue;}
        if(S_ISDIR(info.st_mode)){
            if(chmod_entry(fd,entry->d_name,GIZLANG_FS_DIRECTORY_MODE)<0){if(!error)error=-errno;continue;}
            int child=openat(fd,entry->d_name,O_RDONLY|O_DIRECTORY|O_NOFOLLOW|O_CLOEXEC);
            if(child<0){if(!error)error=-errno;continue;}
            int32_t result=remove_contents(child);close(child);if(result&&!error)error=result;
            if(unlinkat(fd,entry->d_name,AT_REMOVEDIR)<0&&!error)error=-errno;
        }else if(unlinkat(fd,entry->d_name,0)<0&&!error)error=-errno;
    }
    closedir(dir);return error;
}
typedef struct {
    Gizlang_Resources *resources;
    Gizlang_Borrow file;
    Gizlang_IOCallback callback;
    void *user;
} FileOperation;
static int32_t permissions_valid(uint32_t permissions) {
    return permissions&&!(permissions&~GIZLANG_FS_PERMISSION_MASK)&&
        (!(permissions&(GIZLANG_FS_CREATE|GIZLANG_FS_TRUNCATE))||(permissions&GIZLANG_FS_WRITE));
}
static int32_t close_grant(void *value) {
    FileGrant *grant=value;int error=0;
    if(grant->temporary_parent>=0){
        error=remove_contents(grant->fd);
        struct stat original,named;
        if(fstat(grant->fd,&original)<0){if(!error)error=-errno;}
        else if(fstatat(grant->temporary_parent,grant->temporary_name,&named,AT_SYMLINK_NOFOLLOW)<0){if(errno!=ENOENT&&!error)error=-errno;}
        else if(original.st_dev==named.st_dev&&original.st_ino==named.st_ino&&unlinkat(grant->temporary_parent,grant->temporary_name,AT_REMOVEDIR)<0&&!error)error=-errno;
        close(grant->temporary_parent);
    }
    if(close(grant->fd)<0&&!error)error=-errno;
    /* Linux releases the descriptor even when close reports an error. Never
     * retry close on a potentially reused fd. See Linux close(2) notes. */
    free(grant);return error;
}
static int32_t add_grant(Gizlang_Resources *resources,int fd,uint32_t permissions,uint32_t kind,uint64_t world,Gizlang_Resource *output) {
    FileGrant *grant=malloc(sizeof(*grant));if(!grant){close(fd);return GIZLANG_IO_MEMORY;}
    grant->fd=fd;grant->permissions=permissions;grant->temporary_parent=-1;atomic_init(&grant->nowait_refused,0);
    int32_t error=gizlang_resource_add(resources,grant,kind,world,close_grant,output);
    if(error){close_grant(grant);return error;}return 0;
}
int32_t gizlang_fs_grant(Gizlang_Resources *resources,int32_t fd,uint32_t permissions,uint64_t world,Gizlang_FSCap *output) {
    if(output)*output=0;
    if(!resources||fd<0||!output||!permissions_valid(permissions))return GIZLANG_RESOURCE_ARGUMENT;
    struct stat info;if(fstat(fd,&info)<0)return -errno;
    if(!S_ISDIR(info.st_mode))return GIZLANG_RESOURCE_ARGUMENT;
    int duplicate=fcntl(fd,F_DUPFD_CLOEXEC,0);if(duplicate<0)return -errno;
    return add_grant(resources,duplicate,permissions,FS_CAP_KIND,world,output);
}
int32_t gizlang_fs_attenuate(Gizlang_Resources *resources,Gizlang_FSCap cap,uint64_t world,uint32_t permissions,Gizlang_FSCap *output) {
    if(output)*output=0;
    if(!output||!permissions_valid(permissions))return GIZLANG_RESOURCE_ARGUMENT;
    Gizlang_Borrow borrow={0};int32_t error=gizlang_resource_borrow(resources,cap,FS_CAP_KIND,world,0,&borrow);if(error)return error;
    FileGrant *parent=borrow.value;int duplicate=-1;
    if((permissions&parent->permissions)!=permissions)error=GIZLANG_FS_DENIED;
    else {duplicate=fcntl(parent->fd,F_DUPFD_CLOEXEC,0);if(duplicate<0)error=-errno;}
    int32_t returned=gizlang_resource_return(resources,&borrow);
    if(error||returned){if(duplicate>=0)close(duplicate);return error?error:returned;}
    return add_grant(resources,duplicate,permissions,FS_CAP_KIND,world,output);
}
static int32_t valid_path(const char *path,uint32_t length) {
    if(!gizlang_span_ok((uintptr_t)path,length)||!length||length>GIZLANG_FS_PATH_BYTES)return 0;
    uint32_t start=0;
    for(uint32_t i=0;i<=length;i++){
        /* POSIX names may contain backslashes and control bytes. Only slash
         * separates components; NUL and dot traversal cannot name a grant. */
        if(i<length&&path[i]=='\0')return 0;
#ifdef _WIN32
        /* Windows also separates at a backslash and names a drive or a stream at a colon: either would leave the grant. */
        if(i<length&&(path[i]=='\\'||path[i]==':'))return 0;
#endif
        if(i==length||path[i]=='/'){
            uint32_t size=i-start;
            if(!size||(size==1&&path[start]=='.')||(size==2&&path[start]=='.'&&path[start+1]=='.'))return 0;
            start=i+1;
        }
    }return 1;
}
#if defined(__linux__) && !defined(SYS_openat2)
#define SYS_openat2 437 /* the same number on every Linux CPU */
#endif
/* The directory holding the last component of `path` (opened without
 * following links) and that component, or a negative errno. */
static int open_parent(int root,char *path,char **last) {
#if defined(__linux__)
    /* The directory part in one openat2 (Linux 5.6): RESOLVE_BENEATH | RESOLVE_NO_SYMLINKS | RESOLVE_NO_MAGICLINKS
     * refuse what the walk by components below refuses. That walk opened each component: a build's stat of every
     * source in a deep tree spent most of its CPU in open. A kernel or filter without it takes the walk. */
    char *slash=strrchr(path,'/');
    if(slash){
        struct {uint64_t flags,mode,resolve;} how={O_RDONLY|O_DIRECTORY|O_CLOEXEC,0,0x08|0x04|0x02};
        *slash='\0';int parent=(int)syscall(SYS_openat2,root,path,&how,sizeof how);*slash='/';
        if(parent>=0){*last=slash+1;return parent;}
        if(errno!=ENOSYS&&errno!=EPERM)return -errno;
    }
#endif
    int parent=fcntl(root,F_DUPFD_CLOEXEC,0);if(parent<0)return -errno;
    char *component=path;
    for(char *cursor=path;;cursor++){
        if(*cursor!='/'&&*cursor!='\0')continue;
        if(*cursor=='\0'){*last=component;return parent;}
        *cursor='\0';
        int child=openat(parent,component,O_RDONLY|O_DIRECTORY|O_NOFOLLOW|O_CLOEXEC);
        int error=child<0?-errno:0;close(parent);if(error)return error;
        parent=child;component=cursor+1;
    }
}
/* O_NONBLOCK keeps an open of a FIFO from waiting for its peer. Linux then fails an open that must break another
 * file's lease (an NFS server's delegation of a file a client read) with EWOULDBLOCK; that open waits for the break as
 * a blocking open does, and the descriptor is made non-blocking after it. */
static int open_entry(int parent,const char *name,int flags,mode_t mode) {
    int fd=openat(parent,name,flags|O_NONBLOCK,mode);
    if(fd<0&&errno==EWOULDBLOCK){fd=openat(parent,name,flags,mode);if(fd>=0)fcntl(fd,F_SETFL,fcntl(fd,F_GETFL)|O_NONBLOCK);}
    return fd;
}
static int open_relative(int root,char *path,int flags) {
    char *last=NULL;int parent=open_parent(root,path,&last);if(parent<0)return parent;
    int child=open_entry(parent,last,flags|O_NOFOLLOW|O_CLOEXEC,GIZLANG_FS_FILE_MODE);
    int error=child<0?-errno:0;close(parent);return error?error:child;
}
/* A path call blocks on its file system, so it runs where its task waits, not its thread (task.c
 * gizlang_task_blocking): WORK(FD, STATE) on a grant's descriptor, an open under it, and one by the process's authority. */
typedef struct {int32_t (*work)(int fd,void *state);int fd;void *state;} RootWork;
static int32_t root_work(void *state){RootWork *w=state;return w->work(w->fd,w->state);}
static int32_t at_root(int fd,int32_t (*work)(int fd,void *state),void *state){RootWork w={work,fd,state};return gizlang_task_blocking(root_work,&w);}
typedef struct {char *path;int flags;} OpenWork;
static int32_t open_under(int root,void *state){OpenWork *w=state;return open_relative(root,w->path,w->flags);}
static int open_blocking(int root,char *path,int flags){OpenWork w={path,flags};return at_root(root,open_under,&w);}
static int32_t open_plain(int root,void *state){OpenWork *w=state;int fd=open_entry(root,w->path,w->flags,GIZLANG_FS_FILE_MODE);return fd<0?-errno:fd;}
/* Borrow a directory grant holding `permission` and run `work` on its fd; the path is noted as KIND (replay.h). */
static int32_t with_directory(Gizlang_Resources *resources,Gizlang_FSCap cap,uint64_t world,uint32_t permission,char kind,const char *path,uint32_t length,
                              int32_t (*work)(int fd,void *state),void *state) {
    Gizlang_Borrow borrow={0};int32_t error=gizlang_resource_borrow(resources,cap,FS_CAP_KIND,world,0,&borrow);if(error)return error;
    FileGrant *grant=borrow.value;gizlang_inputs_note(kind,grant->fd,path,length);
    error=(grant->permissions&permission)!=permission?GIZLANG_FS_DENIED:at_root(grant->fd,work,state);
    int32_t returned=gizlang_resource_return(resources,&borrow);return error?error:returned;
}
typedef struct {char path[GIZLANG_FS_PATH_CAPACITY];} PathWork;
static int32_t remove_entry(int root,void *state) {
    PathWork *work=state;char *last=NULL;int parent=open_parent(root,work->path,&last);if(parent<0)return parent;
    int result=unlinkat(parent,last,0);
    if(result<0&&(errno==EISDIR||errno==EPERM))result=unlinkat(parent,last,AT_REMOVEDIR);  /* an empty directory */
    int error=result<0?-errno:0;close(parent);return error;
}
static int32_t make_entry(int root,void *state) {
    PathWork *work=state;char *last=NULL;int parent=open_parent(root,work->path,&last);if(parent<0)return parent;
    int result=mkdirat(parent,last,GIZLANG_FS_DIRECTORY_MODE);int error=result<0?-errno:0;close(parent);return error;
}
int32_t gizlang_fs_make(Gizlang_Resources *resources,Gizlang_FSCap cap,uint64_t world,const char *path,uint32_t length) {
    if(!valid_path(path,length))return GIZLANG_FS_PATH;
    PathWork work;memcpy(work.path,path,length);work.path[length]='\0';
    return with_directory(resources,cap,world,GIZLANG_FS_CREATE,'w',path,length,make_entry,&work);
}
typedef struct {PathWork path;char target[GIZLANG_FS_PATH_CAPACITY];uint32_t length;} LinkWork;
static int32_t read_link_entry(int root,void *state){
    LinkWork *work=state;char *name=NULL;int parent=open_parent(root,work->path.path,&name);if(parent<0)return parent;
    ssize_t length=readlinkat(parent,name,work->target,sizeof(work->target));int32_t error=length<0?-errno:length>GIZLANG_FS_PATH_BYTES?-ENAMETOOLONG:0;
    if(!error)work->length=(uint32_t)length;close(parent);return error;
}
int32_t gizlang_fs_read_link(Gizlang_Resources *resources,Gizlang_FSCap cap,uint64_t world,const char *path,uint32_t length,char target[GIZLANG_FS_PATH_CAPACITY],uint32_t *size){
    *size=0;if(!valid_path(path,length))return GIZLANG_FS_PATH;LinkWork work={0};memcpy(work.path.path,path,length);
    int32_t error=with_directory(resources,cap,world,GIZLANG_FS_READ,'r',path,length,read_link_entry,&work);
    if(!error){memcpy(target,work.target,work.length);*size=work.length;}return error;
}
static int32_t make_link_entry(int root,void *state){
    LinkWork *work=state;char *name=NULL;int parent=open_parent(root,work->path.path,&name);if(parent<0)return parent;
    int32_t error=symlinkat(work->target,parent,name)<0?-errno:0;close(parent);return error;
}
int32_t gizlang_fs_make_link(Gizlang_Resources *resources,Gizlang_FSCap cap,uint64_t world,const char *path,uint32_t length,const char *target,uint32_t size){
    if(!valid_path(path,length)||!target||!size||size>GIZLANG_FS_PATH_BYTES||memchr(target,0,size))return GIZLANG_FS_PATH;
    LinkWork work={0};memcpy(work.path.path,path,length);memcpy(work.target,target,size);
    return with_directory(resources,cap,world,GIZLANG_FS_CREATE,'w',path,length,make_link_entry,&work);
}
/* Extended attributes: only "user." names, on the entry itself (a link at the end is not followed). */
typedef struct {PathWork path;char name[GIZLANG_FS_ENTRY_CAPACITY];char value[GIZLANG_FS_ATTRIBUTE_CAPACITY];uint32_t length;bool set;} AttributeWork;
static int32_t attribute_entry(int root,void *state){
#if defined(__linux__) || defined(__APPLE__)
    AttributeWork *work=state;char *name=NULL;int parent=open_parent(root,work->path.path,&name);if(parent<0)return parent;
    int fd=open_entry(parent,name,O_RDONLY|O_NOFOLLOW|O_CLOEXEC,0);int32_t error=fd<0?-errno:0;close(parent);if(error)return error;
    ssize_t done;
    if(!work->set)done=fgetxattr(fd,work->name,work->value,GIZLANG_FS_ATTRIBUTE_BYTES XATTR_OPTIONS);
    else if(work->length)done=fsetxattr(fd,work->name,work->value,work->length SET_OPTIONS);
    else done=fremovexattr(fd,work->name REMOVE_OPTIONS);
    /* No such attribute reads as empty, and removing it is done. */
    if(done<0&&errno==NO_ATTRIBUTE)done=0;
    error=done<0?(errno==ERANGE?-E2BIG:-errno):0;
    if(!error&&!work->set)work->length=(uint32_t)done;close(fd);return error;
#else
    (void)root;(void)state;return -ENOTSUP;
#endif
}
static int32_t attribute_work(AttributeWork *work,const char *path,uint32_t length,const char *name,uint32_t size){
    if(!valid_path(path,length))return GIZLANG_FS_PATH;
    if(!gizlang_span_ok((uintptr_t)name,size)||size<=5||size>GIZLANG_FS_NAME_BYTES||memcmp(name,"user.",5)
        ||memchr(name,0,size))return GIZLANG_FS_PATH;
    memcpy(work->path.path,path,length);memcpy(work->name,name,size);return 0;
}
int32_t gizlang_fs_attribute(Gizlang_Resources *resources,Gizlang_FSCap cap,uint64_t world,const char *path,uint32_t length,const char *name,uint32_t size,
                             char value[GIZLANG_FS_ATTRIBUTE_CAPACITY],uint32_t *read){
    *read=0;AttributeWork work={0};int32_t error=attribute_work(&work,path,length,name,size);if(error)return error;
    error=with_directory(resources,cap,world,GIZLANG_FS_READ,'r',path,length,attribute_entry,&work);
    if(!error){memcpy(value,work.value,work.length);*read=work.length;}return error;
}
int32_t gizlang_fs_set_attribute(Gizlang_Resources *resources,Gizlang_FSCap cap,uint64_t world,const char *path,uint32_t length,const char *name,uint32_t size,
                                 const char *value,uint32_t bytes){
    if(!gizlang_span_ok((uintptr_t)value,bytes))return GIZLANG_RESOURCE_ARGUMENT;
    if(bytes>GIZLANG_FS_ATTRIBUTE_BYTES)return -E2BIG;
    AttributeWork work={0};int32_t error=attribute_work(&work,path,length,name,size);if(error)return error;
    memcpy(work.value,value,bytes);work.length=bytes;work.set=true;
    return with_directory(resources,cap,world,GIZLANG_FS_WRITE,'w',path,length,attribute_entry,&work);
}
/* A watch on a folder's entries: an inotify descriptor with a watch on the folder (opened without following links,
 * then named by its /proc/self/fd link, so the watch stays inside the grant). INTO, when not -1, is an inotify
 * descriptor the watch is added to (its number goes to WD); else a new descriptor goes to FD. */
#if defined(__APPLE__)
#include <sys/event.h>
#include <pthread.h>
/* macOS has no inotify. A watch is a thread that waits in kqueue on each folder it watches and on each file in them,
 * and writes Linux's struct inotify_event records into a socket whose other end is the watch's descriptor
 * (sdk/core/system.giz Watch.events). A folder's change (NOTE_WRITE) lists it again against the last listing, both
 * sorted by name: an entry gone is a delete, a new one a create (a new file also CLOSE_WRITE: its bytes came before its
 * watch), so a move is a delete and a create. A file written is MODIFY and CLOSE_WRITE. The thread ends when every copy
 * of the other end is closed. A watch is found by that end's inode: the stream holds a duplicate of it. */
enum { WATCH_FOLDERS = 256, WATCH_FILES = 4096 };
enum { IN_MODIFY = 2, IN_ATTRIB = 4, IN_CLOSE_WRITE = 8, IN_CREATE = 256, IN_DELETE = 512, IN_DELETE_SELF = 1024,
       IN_MOVE_SELF = 2048, IN_IGNORED = 32768, IN_ISDIR = 0x40000000 };
typedef struct { char *name; ino_t inode; int fd; bool folder; } WatchedEntry;
typedef struct { int fd; WatchedEntry *entries; int count; } WatchedFolder;
typedef struct DarwinWatch {
    int queue, out, files; dev_t device; ino_t inode; pthread_mutex_t lock; int used;
    WatchedFolder folders[WATCH_FOLDERS]; struct DarwinWatch *next;
} DarwinWatch;
static DarwinWatch *darwin_watches; static pthread_mutex_t darwin_watches_lock=PTHREAD_MUTEX_INITIALIZER;
/* One event of folder WD (its index + 1), with NAME (NULL: the folder itself). The write waits for room: a record cut
 * short would misframe every one after it. */
static void watch_event(DarwinWatch *w,int wd,uint32_t mask,const char *name){
    size_t length=name?strlen(name):0;
    if(length>256)length=256;
    size_t padded=length?(length+4)&~(size_t)3:0;
    uint8_t record[16+260];int32_t head[4]={wd,(int32_t)mask,0,(int32_t)padded};
    memcpy(record,head,16);memset(record+16,0,padded);if(length)memcpy(record+16,name,length);
    size_t total=16+padded,sent=0;
    while(sent<total){
        ssize_t n=write(w->out,record+sent,total-sent);
        if(n<0){if(errno==EINTR)continue;break;}
        if(n==0)break;
        sent+=(size_t)n;
    }
}
static int entry_order(const void *a,const void *b){return strcmp(((const WatchedEntry *)a)->name,((const WatchedEntry *)b)->name);}
/* FOLDER's entries now, sorted by name, or -1. */
static int watch_list(int folder,WatchedEntry **out){
    *out=NULL;int fd=openat(folder,".",O_RDONLY|O_DIRECTORY|O_CLOEXEC);if(fd<0)return -1;
    DIR *d=fdopendir(fd);if(!d){close(fd);return -1;}
    int count=0,room=0;WatchedEntry *list=NULL;struct dirent *e;
    while((e=readdir(d))){
        if(!strcmp(e->d_name,".")||!strcmp(e->d_name,".."))continue;
        if(count==room){room=room?room*2:32;WatchedEntry *grown=realloc(list,(size_t)room*sizeof *list);if(!grown)break;list=grown;}
        list[count]=(WatchedEntry){strdup(e->d_name),e->d_ino,-1,e->d_type==DT_DIR};
        if(list[count].name)count++;
    }
    closedir(d);if(count)qsort(list,(size_t)count,sizeof *list,entry_order);*out=list;return count;
}
/* A file of folder WD watched for its writes, while the watch holds fewer than WATCH_FILES. */
static void watch_file(DarwinWatch *w,int wd,WatchedEntry *e){
    if(e->folder||w->files>=WATCH_FILES)return;
    int fd=openat(w->folders[wd-1].fd,e->name,O_EVTONLY|O_NOFOLLOW|O_CLOEXEC);if(fd<0)return;
    struct kevent change;EV_SET(&change,fd,EVFILT_VNODE,EV_ADD|EV_CLEAR,NOTE_WRITE|NOTE_EXTEND|NOTE_ATTRIB,0,(void *)(intptr_t)-wd);
    if(kevent(w->queue,&change,1,NULL,0,NULL)<0){close(fd);return;}
    e->fd=fd;w->files++;
}
static void watch_forget(DarwinWatch *w,WatchedEntry *e){if(e->fd>=0){close(e->fd);w->files--;}free(e->name);}
static void watch_refresh(DarwinWatch *w,int wd){
    WatchedFolder *f=&w->folders[wd-1];WatchedEntry *now=NULL;int count=watch_list(f->fd,&now);if(count<0)return;
    int i=0,k=0;
    while(i<f->count||k<count){
        int order=i==f->count?1:k==count?-1:strcmp(f->entries[i].name,now[k].name);
        if(order==0&&f->entries[i].inode==now[k].inode){now[k].fd=f->entries[i].fd;f->entries[i].fd=-1;free(f->entries[i].name);i++;k++;continue;}
        if(order<=0){watch_event(w,wd,IN_DELETE|(f->entries[i].folder?IN_ISDIR:0),f->entries[i].name);watch_forget(w,&f->entries[i]);i++;}
        if(order>=0){
            watch_event(w,wd,IN_CREATE|(now[k].folder?IN_ISDIR:0),now[k].name);
            if(!now[k].folder)watch_event(w,wd,IN_CLOSE_WRITE,now[k].name);
            watch_file(w,wd,&now[k]);k++;
        }
    }
    free(f->entries);f->entries=now;f->count=count;
}
static void watch_close_folder(DarwinWatch *w,int wd){
    WatchedFolder *f=&w->folders[wd-1];
    for(int i=0;i<f->count;i++)watch_forget(w,&f->entries[i]);
    free(f->entries);f->entries=NULL;f->count=0;if(f->fd>=0)close(f->fd);f->fd=-1;
}
static void *watch_run(void *argument){
    DarwinWatch *w=argument;struct kevent got[64];bool open=true;
    while(open){
        int n=kevent(w->queue,NULL,0,got,64,NULL);if(n<0){if(errno==EINTR)continue;break;}
        pthread_mutex_lock(&w->lock);
        for(int i=0;i<n;i++){
            if(got[i].filter==EVFILT_READ){if(got[i].flags&EV_EOF)open=false;continue;}
            intptr_t tag=(intptr_t)got[i].udata;int wd=(int)(tag>0?tag:-tag);
            if(wd<1||wd>w->used||w->folders[wd-1].fd<0)continue;
            WatchedFolder *f=&w->folders[wd-1];uint32_t notes=got[i].fflags;
            if(tag<0){
                for(int k=0;k<f->count;k++)if(f->entries[k].fd==(int)got[i].ident){
                    if(notes&(NOTE_WRITE|NOTE_EXTEND))watch_event(w,wd,IN_MODIFY|IN_CLOSE_WRITE,f->entries[k].name);
                    if(notes&NOTE_ATTRIB)watch_event(w,wd,IN_ATTRIB,f->entries[k].name);
                    break;
                }
                continue;
            }
            if(notes&(NOTE_DELETE|NOTE_REVOKE)){
                watch_event(w,wd,IN_DELETE_SELF,NULL);watch_event(w,wd,IN_IGNORED,NULL);watch_close_folder(w,wd);continue;
            }
            if(notes&NOTE_RENAME)watch_event(w,wd,IN_MOVE_SELF,NULL);
            if(notes&NOTE_WRITE)watch_refresh(w,wd);
            if(notes&NOTE_ATTRIB)watch_event(w,wd,IN_ATTRIB,NULL);
        }
        pthread_mutex_unlock(&w->lock);
    }
    pthread_mutex_lock(&darwin_watches_lock);
    for(DarwinWatch **at=&darwin_watches;*at;at=&(*at)->next)if(*at==w){*at=w->next;break;}
    pthread_mutex_unlock(&darwin_watches_lock);
    for(int wd=1;wd<=w->used;wd++)watch_close_folder(w,wd);
    close(w->queue);close(w->out);pthread_mutex_destroy(&w->lock);free(w);
    return NULL;
}
/* FOLDER (taken) as the next folder of W: its number, or a negative errno. */
static int watch_folder(DarwinWatch *w,int folder){
    pthread_mutex_lock(&w->lock);
    struct stat seen;int wd=-ENOSPC;
    if(fstat(folder,&seen)<0)wd=-errno;
    for(int k=1;wd==-ENOSPC&&k<=w->used;k++){
        struct stat other;if(w->folders[k-1].fd>=0&&!fstat(w->folders[k-1].fd,&other)&&other.st_ino==seen.st_ino&&other.st_dev==seen.st_dev)wd=k;
    }
    if(wd>0){close(folder);pthread_mutex_unlock(&w->lock);return wd;}
    if(wd==-ENOSPC&&w->used<WATCH_FOLDERS){
        wd=++w->used;w->folders[wd-1]=(WatchedFolder){folder,NULL,0};
        struct kevent change;EV_SET(&change,folder,EVFILT_VNODE,EV_ADD|EV_CLEAR,NOTE_WRITE|NOTE_DELETE|NOTE_RENAME|NOTE_REVOKE|NOTE_ATTRIB,0,(void *)(intptr_t)wd);
        if(kevent(w->queue,&change,1,NULL,0,NULL)<0){wd=-errno;w->used--;}
        else{
            int count=watch_list(folder,&w->folders[wd-1].entries);w->folders[wd-1].count=count<0?0:count;
            for(int i=0;i<w->folders[wd-1].count;i++)watch_file(w,wd,&w->folders[wd-1].entries[i]);
        }
    }
    if(wd<0)close(folder);
    pthread_mutex_unlock(&w->lock);return wd;
}
/* A new watch of FOLDER (taken): the descriptor its events are read from, or a negative errno. */
static int watch_open(int folder){
    DarwinWatch *w=calloc(1,sizeof *w);int ends[2];if(!w){close(folder);return -ENOMEM;}
    if(socketpair(AF_UNIX,SOCK_STREAM,0,ends)<0){int error=-errno;free(w);close(folder);return error;}
    w->queue=kqueue();w->out=ends[0];pthread_mutex_init(&w->lock,NULL);
    struct stat end;struct kevent change;EV_SET(&change,ends[0],EVFILT_READ,EV_ADD,0,0,NULL);
    int error=w->queue<0||fstat(ends[1],&end)||kevent(w->queue,&change,1,NULL,0,NULL)<0?-errno:0;
    for(int i=0;i<2&&!error;i++)if(fcntl(ends[i],F_SETFD,FD_CLOEXEC)<0)error=-errno;
    /* Room for a burst of events while the reader adds a folder (watch_add waits for the lock a full write holds). */
    int on=1,room=1<<20;if(!error&&setsockopt(ends[0],SOL_SOCKET,SO_NOSIGPIPE,&on,sizeof on)<0)error=-errno;
    if(!error)setsockopt(ends[0],SOL_SOCKET,SO_SNDBUF,&room,sizeof room);
    if(!error){w->device=end.st_dev;w->inode=end.st_ino;int wd=watch_folder(w,folder);folder=-1;if(wd<0)error=wd;}
    pthread_t thread;
    if(!error){
        pthread_mutex_lock(&darwin_watches_lock);w->next=darwin_watches;darwin_watches=w;pthread_mutex_unlock(&darwin_watches_lock);
        if(pthread_create(&thread,NULL,watch_run,w)){
            pthread_mutex_lock(&darwin_watches_lock);
            for(DarwinWatch **at=&darwin_watches;*at;at=&(*at)->next)if(*at==w){*at=w->next;break;}
            pthread_mutex_unlock(&darwin_watches_lock);
            error=-EAGAIN;
        }else{
            pthread_detach(thread);return ends[1];
        }
    }
    if(folder>=0)close(folder);
    for(int wd=1;wd<=w->used;wd++)watch_close_folder(w,wd);
    if(w->queue>=0)close(w->queue);close(ends[0]);close(ends[1]);pthread_mutex_destroy(&w->lock);free(w);return error;
}
/* FOLDER (taken) added to the watch whose descriptor INTO is a copy of: its number, or a negative errno. */
static int watch_add(int into,int folder){
    struct stat end;if(fstat(into,&end)<0){int error=-errno;close(folder);return error;}
    pthread_mutex_lock(&darwin_watches_lock);DarwinWatch *w=darwin_watches;
    while(w&&!(w->inode==end.st_ino&&w->device==end.st_dev))w=w->next;
    int wd=w?watch_folder(w,folder):-EINVAL;if(!w)close(folder);
    pthread_mutex_unlock(&darwin_watches_lock);return wd;
}
#endif
typedef struct {PathWork path;bool root;int fd;int into;int wd;} WatchWork;
static int32_t watch_entry(int root,void *state){
#if defined(__APPLE__)
    WatchWork *work=state;int target=-1;
    if(work->root)target=openat(root,".",O_RDONLY|O_DIRECTORY|O_CLOEXEC);
    else{
        char *name=NULL;int parent=open_parent(root,work->path.path,&name);if(parent<0)return parent;
        target=openat(parent,name,O_RDONLY|O_DIRECTORY|O_NOFOLLOW|O_CLOEXEC);int error=target<0?-errno:0;close(parent);
        if(error)return error;
    }
    if(target<0)return -errno;
    if(work->into>=0){int wd=watch_add(work->into,target);if(wd<0)return wd;work->wd=wd;return 0;}
    int fd=watch_open(target);if(fd<0)return fd;
    work->fd=fd;return 0;
#elif defined(__linux__)
    WatchWork *work=state;int target=-1;
    if(work->root)target=fcntl(root,F_DUPFD_CLOEXEC,0);
    else{
        char *name=NULL;int parent=open_parent(root,work->path.path,&name);if(parent<0)return parent;
        target=openat(parent,name,O_PATH|O_DIRECTORY|O_NOFOLLOW|O_CLOEXEC);if(target<0){int32_t error=-errno;close(parent);return error;}close(parent);
    }
    if(target<0)return -errno;
    int fd=work->into>=0?work->into:inotify_init1(IN_NONBLOCK|IN_CLOEXEC);if(fd<0){int32_t error=-errno;close(target);return error;}
    char at[32];snprintf(at,sizeof(at),"/proc/self/fd/%d",target);
    uint32_t mask=IN_CREATE|IN_DELETE|IN_MOVED_FROM|IN_MOVED_TO|IN_MODIFY|IN_CLOSE_WRITE|IN_ATTRIB|IN_DELETE_SELF|IN_MOVE_SELF|IN_ONLYDIR;
    int wd=inotify_add_watch(fd,at,mask);int32_t error=wd<0?-errno:0;close(target);
    if(work->into>=0){work->wd=wd;return error;}
    if(error){close(fd);return error;}
    work->fd=fd;return 0;
#else
    (void)root;(void)state;return -ENOTSUP;
#endif
}
int32_t gizlang_fs_watch(Gizlang_Resources *resources,Gizlang_FSCap cap,uint64_t world,const char *path,uint32_t length,int *fd){
    *fd=-1;WatchWork work={0};work.fd=-1;work.into=-1;work.root=length==0;
    if(!work.root){if(!valid_path(path,length))return GIZLANG_FS_PATH;memcpy(work.path.path,path,length);}
    int32_t error=with_directory(resources,cap,world,GIZLANG_FS_READ,'r',path,length,watch_entry,&work);
    if(!error)*fd=work.fd;return error;
}
int32_t gizlang_fs_watch_add(Gizlang_Resources *resources,Gizlang_FSCap cap,uint64_t world,const char *path,uint32_t length,int into,int *wd){
    *wd=-1;WatchWork work={0};work.fd=-1;work.into=into;work.root=length==0;
    if(!work.root){if(!valid_path(path,length))return GIZLANG_FS_PATH;memcpy(work.path.path,path,length);}
    int32_t error=with_directory(resources,cap,world,GIZLANG_FS_READ,'r',path,length,watch_entry,&work);
    if(!error)*wd=work.wd;return error;
}
typedef struct { DIR *folder; } EntryCursor;
static int32_t close_entries(void *value) { EntryCursor *cursor=value; int error=closedir(cursor->folder)<0?-errno:0;free(cursor);return error; }
typedef struct { PathWork path; DIR *folder; } EntryWork;
static int32_t open_entries(int root,void *state) {
    EntryWork *entry_work=state;PathWork *work=&entry_work->path;
    int fd=work->path[0]?open_relative(root,work->path,O_RDONLY|O_DIRECTORY):openat(root,".",O_RDONLY|O_DIRECTORY|O_CLOEXEC);
    if(fd<0)return work->path[0]?fd:-errno;
    DIR *folder=fdopendir(fd);if(!folder){int error=-errno;close(fd);return error;}
    entry_work->folder=folder;return 0;
}
int32_t gizlang_fs_remove(Gizlang_Resources *resources,Gizlang_FSCap cap,uint64_t world,const char *path,uint32_t length) {
    if(!valid_path(path,length))return GIZLANG_FS_PATH;
    PathWork work;memcpy(work.path,path,length);work.path[length]='\0';
    return with_directory(resources,cap,world,GIZLANG_FS_WRITE,'w',path,length,remove_entry,&work);
}
/* The entry's times are set through its directory, so no descriptor holds it open for writing: a run of an executable
 * that a writer holds open fails with ETXTBSY. */
static int32_t touch_entry(int root,void *state) {
    PathWork *work=state;char *last=NULL;int parent=open_parent(root,work->path,&last);if(parent<0)return parent;
    int error=utimensat(parent,last,NULL,AT_SYMLINK_NOFOLLOW)<0?-errno:0;close(parent);return error;
}
int32_t gizlang_fs_touch(Gizlang_Resources *resources,Gizlang_FSCap cap,uint64_t world,const char *path,uint32_t length) {
    if(!valid_path(path,length))return GIZLANG_FS_PATH;
    PathWork work;memcpy(work.path,path,length);work.path[length]='\0';
    return with_directory(resources,cap,world,GIZLANG_FS_WRITE,'w',path,length,touch_entry,&work);
}
int32_t gizlang_fs_entries(Gizlang_Resources *resources,Gizlang_FSCap cap,uint64_t world,const char *path,uint32_t length,Gizlang_Resource *out) {
    *out=0;
    if(length&&!valid_path(path,length))return GIZLANG_FS_PATH;
    EntryWork work={0};if(length)memcpy(work.path.path,path,length);work.path.path[length]='\0';
    int32_t error=with_directory(resources,cap,world,GIZLANG_FS_READ,'l',path,length,open_entries,&work);if(error)return error;
    EntryCursor *cursor=malloc(sizeof(*cursor));if(!cursor){closedir(work.folder);return GIZLANG_IO_MEMORY;}cursor->folder=work.folder;
    error=gizlang_resource_add(resources,cursor,FS_ENTRIES_KIND,world,close_entries,out);if(error)close_entries(cursor);return error;
}
typedef struct {DIR *folder;char *buffer;uint32_t limit;size_t used;} EntriesWork;
static int32_t read_entries(void *state){
    EntriesWork *w=state;uint32_t count=0;
    while(count<w->limit){errno=0;struct dirent *entry=readdir(w->folder);if(!entry)return errno?-errno:0;
        if(!strcmp(entry->d_name,".")||!strcmp(entry->d_name,".."))continue;
        size_t length=strlen(entry->d_name);if(length>GIZLANG_FS_NAME_BYTES)return GIZLANG_FS_PATH;
        if(count)w->buffer[w->used++]='/';memcpy(w->buffer+w->used,entry->d_name,length);w->used+=length;count++;
    }
    return 0;
}
int32_t gizlang_fs_entries_read(Gizlang_Resources *resources,Gizlang_Resource entries,uint64_t world,uint32_t limit,char **names,size_t *size){
    *names=NULL;*size=0;if(limit<1||limit>GIZLANG_FS_ENTRIES_MAX)return GIZLANG_RESOURCE_ARGUMENT;
    Gizlang_Borrow borrow={0};int32_t error=gizlang_resource_borrow(resources,entries,FS_ENTRIES_KIND,world,0,&borrow);if(error)return error;
    EntryCursor *cursor=borrow.value;size_t capacity=(size_t)limit*GIZLANG_FS_ENTRY_CAPACITY;char *buffer=malloc(capacity);if(!buffer){gizlang_resource_return(resources,&borrow);return GIZLANG_IO_MEMORY;}
    EntriesWork work={cursor->folder,buffer,limit,0};error=gizlang_task_blocking(read_entries,&work);size_t used=work.used;
    int32_t returned=gizlang_resource_return(resources,&borrow);if(!error)error=returned;
    if(error){free(buffer);return error;}*names=buffer;*size=used;return 0;
}
/* The open(2) flags of PERMISSIONS. */
static int open_flags(uint32_t permissions) {
    int flags=O_RDONLY;
    if(permissions&GIZLANG_FS_WRITE)flags=(permissions&GIZLANG_FS_READ)?O_RDWR:O_WRONLY;
    if(permissions&GIZLANG_FS_CREATE)flags|=O_CREAT;
    if(permissions&GIZLANG_FS_TRUNCATE)flags|=O_TRUNC;
    if(permissions&GIZLANG_FS_APPEND)flags|=O_APPEND;
    return flags;
}
static int open_valid(uint32_t permissions) {
    uint32_t authority=permissions&GIZLANG_FS_PERMISSION_MASK;
    return !(permissions&~GIZLANG_FS_OPEN_MASK)&&permissions_valid(authority)
        &&(!(permissions&GIZLANG_FS_APPEND)||(authority&GIZLANG_FS_WRITE));
}
/* FD as a file grant of PERMISSIONS, or its error. A block device is a disk a storage service opens (GizOS /dev/vda);
 * character devices, FIFOs and sockets stay out. FD is closed on an error. */
static int32_t file_granted(Gizlang_Resources *resources,int fd,uint32_t permissions,uint64_t world,Gizlang_File *output) {
    struct stat info;int32_t error=fstat(fd,&info)<0?-errno:0;
    if(!error&&!S_ISREG(info.st_mode)&&!S_ISBLK(info.st_mode))error=GIZLANG_FS_DENIED;
    if(error){close(fd);return error;}
    return add_grant(resources,fd,permissions,FS_FILE_KIND,world,output);
}
int32_t gizlang_fs_open(Gizlang_Resources *resources,Gizlang_FSCap cap,uint64_t world,const char *path,uint32_t length,uint32_t permissions,Gizlang_File *output) {
    if(output)*output=0;
    if(!output||!open_valid(permissions))return GIZLANG_RESOURCE_ARGUMENT;
    if(!valid_path(path,length))return GIZLANG_FS_PATH;
    Gizlang_Borrow borrow={0};int32_t error=gizlang_resource_borrow(resources,cap,FS_CAP_KIND,world,0,&borrow);if(error)return error;
    FileGrant *parent=borrow.value;int fd=-1;
    if((permissions&GIZLANG_FS_PERMISSION_MASK&parent->permissions)!=(permissions&GIZLANG_FS_PERMISSION_MASK))error=GIZLANG_FS_DENIED;
    else {
        char local[GIZLANG_FS_PATH_CAPACITY];memcpy(local,path,length);local[length]='\0';
        gizlang_inputs_note((permissions&(GIZLANG_FS_WRITE|GIZLANG_FS_CREATE|GIZLANG_FS_TRUNCATE|GIZLANG_FS_APPEND))?'w':'r',parent->fd,path,length);
        fd=open_blocking(parent->fd,local,open_flags(permissions));
        if(fd<0)error=fd;
    }
    int32_t returned=gizlang_resource_return(resources,&borrow);
    if(error||returned){if(fd>=0)close(fd);return error?error:returned;}
    return file_granted(resources,fd,permissions,world,output);
}
/* The file PATH (NUL-terminated, LENGTH bytes) opened by the process's authority (System), as any program opens it: a
 * path relative to the working directory or absolute, links followed. Without the grant of its directory that each
 * System.readFile opened (open, fstat, dup and close more), and a file behind a link (/etc/resolv.conf) reads. */
int32_t gizlang_fs_open_path(Gizlang_Resources *resources,uint64_t world,const char *path,uint32_t length,uint32_t permissions,Gizlang_File *output) {
    if(output)*output=0;
    if(!output||!open_valid(permissions))return GIZLANG_RESOURCE_ARGUMENT;
    if(!length||!gizlang_span_ok((uintptr_t)path,length)||memchr(path,'\0',length))return GIZLANG_FS_PATH;
    gizlang_inputs_note((permissions&(GIZLANG_FS_WRITE|GIZLANG_FS_CREATE|GIZLANG_FS_TRUNCATE|GIZLANG_FS_APPEND))?'w':'r',-1,path,length);
    OpenWork work={(char *)path,open_flags(permissions)|O_CLOEXEC};int fd=at_root(AT_FDCWD,open_plain,&work);
    if(fd<0)return fd;
    return file_granted(resources,fd,permissions,world,output);
}
int32_t gizlang_fs_file_info(Gizlang_Resources *,Gizlang_File,uint64_t,int64_t out[4]);
int32_t gizlang_fs_info(Gizlang_Resources *resources,Gizlang_File file,uint64_t world,uint64_t *size,int64_t *modified) {
    *size=0;*modified=0;
    int64_t info[4];int32_t error=gizlang_fs_file_info(resources,file,world,info);
    if(!error){*size=(uint64_t)info[0];*modified=info[1];}return error;
}
static void file_completed(void *state,Gizlang_IOResult result) {
    FileOperation *operation=state;Gizlang_IOCallback callback=operation->callback;void *user=operation->user;
    int32_t returned=gizlang_resource_return(operation->resources,&operation->file);
    if(returned&&!result.status)result.status=returned;
    free(operation);callback(user,result);
}
static int32_t file_submit(Gizlang_Resources *resources,Gizlang_IO *io,Gizlang_File file,uint64_t world,Gizlang_Buffer *buffer,uint64_t start,uint64_t size,int64_t offset,Gizlang_IOCallback callback,void *user,Gizlang_IOOp **output,uint32_t permission) {
    if(output)*output=NULL;
    if(!callback||!output)return GIZLANG_RESOURCE_ARGUMENT;
    Gizlang_Borrow borrow={0};int32_t error=gizlang_resource_borrow(resources,file,FS_FILE_KIND,world,0,&borrow);if(error)return error;
    FileGrant *grant=borrow.value;
    if(!(grant->permissions&permission)){gizlang_resource_return(resources,&borrow);return GIZLANG_FS_DENIED;}
    FileOperation *operation=malloc(sizeof(*operation));if(!operation){gizlang_resource_return(resources,&borrow);return GIZLANG_IO_MEMORY;}
    operation->resources=resources;operation->file=borrow;operation->callback=callback;operation->user=user;
    if(permission==GIZLANG_FS_READ)error=gizlang_io_read(io,grant->fd,buffer,start,size,offset,world,file_completed,operation,output);
    else error=gizlang_io_write(io,grant->fd,buffer,start,size,(grant->permissions&GIZLANG_FS_APPEND)?-1:offset,world,file_completed,operation,output);
    if(error){gizlang_resource_return(resources,&operation->file);free(operation);}return error;
}
int32_t gizlang_fs_read(Gizlang_Resources *resources,Gizlang_IO *io,Gizlang_File file,uint64_t world,Gizlang_Buffer *buffer,uint64_t start,uint64_t size,int64_t offset,Gizlang_IOCallback callback,void *user,Gizlang_IOOp **output) {
    return file_submit(resources,io,file,world,buffer,start,size,offset,callback,user,output,GIZLANG_FS_READ);
}
int32_t gizlang_fs_read_now(Gizlang_Resources *resources,Gizlang_File file,uint64_t world,Gizlang_Buffer *buffer,uint64_t start,uint64_t size,int64_t offset,uint64_t *transferred) {
#if defined(__linux__) && defined(RWF_NOWAIT) && defined(SYS_preadv2)
    /* No bytes while another operation leases the buffer: a pool read may still write into it. */
    char *data=gizlang_buffer_data(buffer);
    if(!data||start>gizlang_buffer_size(buffer)||size>gizlang_buffer_size(buffer)-start||offset< -1)return GIZLANG_FS_LATER;
    Gizlang_Borrow borrow={0};if(gizlang_resource_borrow(resources,file,FS_FILE_KIND,world,0,&borrow))return GIZLANG_FS_LATER;
    FileGrant *grant=borrow.value;ssize_t count=-1;
    if((grant->permissions&GIZLANG_FS_READ)&&!atomic_load_explicit(&grant->nowait_refused,memory_order_relaxed)){
        struct iovec bytes={data+start,(size_t)size};
        /* Each argument a long: the last goes on the stack, where an int left flags unknown, which EOPNOTSUPP refused for good. */
        count=syscall(SYS_preadv2,(long)grant->fd,(long)&bytes,1L,(long)offset,(long)((uint64_t)offset>>32),(long)RWF_NOWAIT);
        if(count<0&&errno==EOPNOTSUPP)atomic_store_explicit(&grant->nowait_refused,1,memory_order_relaxed);
    }
    int32_t returned=gizlang_resource_return(resources,&borrow);
    if(count<0||returned)return GIZLANG_FS_LATER;
    *transferred=(uint64_t)count;return 0;
#else
    (void)resources;(void)file;(void)world;(void)buffer;(void)start;(void)size;(void)offset;(void)transferred;return GIZLANG_FS_LATER;
#endif
}
#if defined(__linux__)
#include <pthread.h>
/* The calling thread's batch ring (runtime/uring.giz gizlang_uring_reader), made at its first batch and closed with the
 * thread; (void *)-1 marks a thread the kernel gave none. */
static pthread_key_t read_ring_key;
static pthread_once_t read_ring_once=PTHREAD_ONCE_INIT;
static void read_ring_end(void *ring){int32_t s=0;if(ring&&ring!=(void *)-1)gizlang_file_ring_close(&s,NULL,(int64_t)(uintptr_t)ring);}
static void read_ring_key_make(void){pthread_key_create(&read_ring_key,read_ring_end);}
static int64_t read_ring(void){
    pthread_once(&read_ring_once,read_ring_key_make);
    void *ring=pthread_getspecific(read_ring_key);
    if(ring)return ring==(void *)-1?0:(int64_t)(uintptr_t)ring;
    int32_t s=0;int64_t made=gizlang_uring_reader(&s,NULL);
    pthread_setspecific(read_ring_key,made?(void *)(uintptr_t)made:(void *)-1);
    return made;
}
#else
static int64_t read_ring(void){return 0;}
#endif
int32_t gizlang_fs_read_many_now(Gizlang_Resources *resources,Gizlang_File file,uint64_t world,Gizlang_Buffer *buffer,const int64_t *parts,int64_t count,uint64_t total) {
    char *data=gizlang_buffer_data(buffer);
    if(!data||count<=0||total>gizlang_buffer_size(buffer))return GIZLANG_FS_LATER;
    Gizlang_Borrow borrow={0};if(gizlang_resource_borrow(resources,file,FS_FILE_KIND,world,0,&borrow))return GIZLANG_FS_LATER;
    FileGrant *grant=borrow.value;int failed=1;
    int32_t s=0;
    if(grant->permissions&GIZLANG_FS_READ)failed=gizlang_uring_read_many(&s,NULL,read_ring(),grant->fd,(int64_t)(uintptr_t)data,(int64_t)(uintptr_t)parts,count)!=0;
    int32_t returned=gizlang_resource_return(resources,&borrow);
    return failed||returned?GIZLANG_FS_LATER:0;
}
int32_t gizlang_fs_write(Gizlang_Resources *resources,Gizlang_IO *io,Gizlang_File file,uint64_t world,Gizlang_Buffer *buffer,uint64_t start,uint64_t size,int64_t offset,Gizlang_IOCallback callback,void *user,Gizlang_IOOp **output) {
    return file_submit(resources,io,file,world,buffer,start,size,offset,callback,user,output,GIZLANG_FS_WRITE);
}
int32_t gizlang_fs_write_now(Gizlang_Resources *resources,Gizlang_File file,uint64_t world,Gizlang_Buffer *buffer,uint64_t start,uint64_t size,int64_t offset,uint64_t *transferred) {
    /* No bytes while another operation leases the buffer, as gizlang_fs_read_now. A metadata commit of the storage
     * node wrote about 27 small pages, each a pool hop (2026-10-15). */
    const char *data=gizlang_buffer_data(buffer);
    if(!data||size==0||size>GIZLANG_FS_WRITE_NOW_BYTES||start>gizlang_buffer_size(buffer)||size>gizlang_buffer_size(buffer)-start||offset<0)return GIZLANG_FS_LATER;
    Gizlang_Borrow borrow={0};if(gizlang_resource_borrow(resources,file,FS_FILE_KIND,world,0,&borrow))return GIZLANG_FS_LATER;
    FileGrant *grant=borrow.value;ssize_t count=-1;
    if((grant->permissions&GIZLANG_FS_WRITE)&&!(grant->permissions&GIZLANG_FS_APPEND))count=pwrite(grant->fd,data+start,(size_t)size,(off_t)offset);
    int32_t returned=gizlang_resource_return(resources,&borrow);
    if(count<=0||returned)return GIZLANG_FS_LATER;
    *transferred=(uint64_t)count;return 0;
}

/* Durability and length on the loop: a file's data synced (WRITE) or its
 * length set (WRITE), or a directory's entries synced (any grant), each as
 * io.c's control operation holding a borrow of the grant until it completes. */
int32_t gizlang_fs_control(Gizlang_Resources *resources,Gizlang_IO *io,Gizlang_Resource resource,uint64_t world,uint32_t directory,uint32_t kind,int64_t length,Gizlang_IOCallback callback,void *user,Gizlang_IOOp **output) {
    if(output)*output=NULL;
    if(!callback||!output||(directory&&kind!=11&&kind!=15)||(!directory&&kind==15))return GIZLANG_RESOURCE_ARGUMENT;
    Gizlang_Borrow borrow={0};int32_t error=gizlang_resource_borrow(resources,resource,directory?FS_CAP_KIND:FS_FILE_KIND,world,0,&borrow);if(error)return error;
    FileGrant *grant=borrow.value;
    // A file control and a file system sync (15, all its data) need write authority.
    if((!directory||kind==15)&&!(grant->permissions&GIZLANG_FS_WRITE)){gizlang_resource_return(resources,&borrow);return GIZLANG_FS_DENIED;}
    FileOperation *operation=malloc(sizeof(*operation));if(!operation){gizlang_resource_return(resources,&borrow);return GIZLANG_IO_MEMORY;}
    operation->resources=resources;operation->file=borrow;operation->callback=callback;operation->user=user;
    error=gizlang_io_file_control(io,grant->fd,kind,length,world,file_completed,operation,output);
    if(error){gizlang_resource_return(resources,&operation->file);free(operation);}return error;
}
int32_t gizlang_fs_file_grant(Gizlang_Resources *resources,int fd,uint32_t permissions,uint64_t world,Gizlang_File *out){
    if(out)*out=0;
    if(!resources||fd<0||!out||!permissions_valid(permissions))return GIZLANG_RESOURCE_ARGUMENT;
    int flags=fcntl(fd,F_GETFL);if(flags<0)return -errno;
    int access=flags&O_ACCMODE;
    if(((permissions&GIZLANG_FS_READ)&&access==O_WRONLY)||((permissions&GIZLANG_FS_WRITE)&&access==O_RDONLY))return GIZLANG_FS_DENIED;
    int duplicate=fcntl(fd,F_DUPFD_CLOEXEC,0);if(duplicate<0)return -errno;
    return add_grant(resources,duplicate,permissions,FS_FILE_KIND,world,out);
}
int32_t gizlang_fs_file_descriptor(Gizlang_Resources *resources,Gizlang_File file,uint64_t world,uint32_t permission,int *out){
    *out=-1;Gizlang_Borrow borrow={0};
    int32_t error=gizlang_resource_borrow(resources,file,FS_FILE_KIND,world,0,&borrow);if(error)return error;
    FileGrant *grant=borrow.value;
    if(permission==0){
        int flags=fcntl(grant->fd,F_GETFL);
        if(flags<0)error=-errno;
        else{
            int access=flags&O_ACCMODE;
            uint32_t needed=access==O_RDONLY?GIZLANG_FS_READ:access==O_WRONLY?GIZLANG_FS_WRITE:GIZLANG_FS_READ|GIZLANG_FS_WRITE;
            if((grant->permissions&needed)!=needed)error=GIZLANG_FS_DENIED;
        }
    }else if((grant->permissions&permission)!=permission)error=GIZLANG_FS_DENIED;
    if(!error)*out=grant->fd;
    int32_t returned=gizlang_resource_return(resources,&borrow);return error?error:returned;
}

/* The same parent-fd confinement for metadata, delegation and mutation.
 * A final link is inspected or renamed as an entry, never followed. */
static void stat_values(const struct stat *info,int64_t out[4]) {
    out[0]=info->st_size;
#ifdef __APPLE__
    out[1]=(int64_t)info->st_mtimespec.tv_sec*1000+info->st_mtimespec.tv_nsec/1000000;
#else
    out[1]=(int64_t)info->st_mtim.tv_sec*1000+info->st_mtim.tv_nsec/1000000;
#endif
    out[2]=S_ISREG(info->st_mode)?0:S_ISDIR(info->st_mode)?1:S_ISLNK(info->st_mode)?2:
#ifdef S_ISSOCK
        S_ISSOCK(info->st_mode)?4:
#endif
        3;
    out[3]=info->st_mode&GIZLANG_FS_MODE_MASK;
}
typedef struct {const char *path;struct stat info;} StatWork;
static int32_t stat_plain(int root,void *state){StatWork *w=state;return fstatat(root,w->path,&w->info,AT_SYMLINK_NOFOLLOW)<0?-errno:0;}
/* What path_info says of PATH (relative to the working directory, or absolute) by the process's own authority: one
 * fstatat. System.info opened the directory as a grant for each path, used it once and closed it. */
int32_t gizlang_fs_stat_path(const char *path,size_t length,int64_t out[4]) {
    memset(out,0,4*sizeof(*out));
    if(!path||!gizlang_span_ok((uintptr_t)path,(int64_t)length))return GIZLANG_FS_PATH;
    gizlang_inputs_note('i',-1,path,length);
    StatWork work={path};int32_t error=at_root(AT_FDCWD,stat_plain,&work);if(error)return error;
    stat_values(&work.info,out);return 0;
}
typedef struct {char path[GIZLANG_FS_PATH_CAPACITY];int64_t *info;uint32_t mode;} MetadataWork;
static int32_t inspect_entry(int root,void *state) {
    MetadataWork *work=state;struct stat info;int result;
    if(!work->path[0])result=fstat(root,&info);
    else {
        char *last=NULL;int parent=open_parent(root,work->path,&last);if(parent<0)return parent;
        result=fstatat(parent,last,&info,AT_SYMLINK_NOFOLLOW);
        int error=result<0?-errno:0;close(parent);if(error)return error;
    }
    if(result<0)return -errno;
    stat_values(&info,work->info);return 0;
}
int32_t gizlang_fs_path_info(Gizlang_Resources *resources,Gizlang_FSCap cap,uint64_t world,const char *path,uint32_t length,int64_t out[4]) {
    memset(out,0,4*sizeof(*out));
    if(length&&!valid_path(path,length))return GIZLANG_FS_PATH;
    MetadataWork work;if(length)memcpy(work.path,path,length);work.path[length]=0;work.info=out;
    return with_directory(resources,cap,world,GIZLANG_FS_READ,'i',path,length,inspect_entry,&work);
}
int32_t gizlang_fs_file_info(Gizlang_Resources *resources,Gizlang_File file,uint64_t world,int64_t out[4]) {
    memset(out,0,4*sizeof(*out));Gizlang_Borrow borrow={0};
    int32_t error=gizlang_resource_borrow(resources,file,FS_FILE_KIND,world,0,&borrow);if(error)return error;
    FileGrant *grant=borrow.value;struct stat info;
    if(fstat(grant->fd,&info)<0)error=-errno;else stat_values(&info,out);
    int32_t returned=gizlang_resource_return(resources,&borrow);return error?error:returned;
}
/* An exclusive lock on the open file, without waiting (flock): *taken 1 when
 * this process now holds it, 0 when another does. It lasts while the file is
 * open, however the process ends: one engine per data folder (GizDB). */
int32_t gizlang_fs_file_lock(Gizlang_Resources *resources,Gizlang_File file,uint64_t world,int32_t *taken) {
    *taken=0;Gizlang_Borrow borrow={0};
    int32_t error=gizlang_resource_borrow(resources,file,FS_FILE_KIND,world,0,&borrow);if(error)return error;
    FileGrant *grant=borrow.value;
    if(flock(grant->fd,LOCK_EX|LOCK_NB)==0)*taken=1;else if(errno!=EWOULDBLOCK)error=-errno;
    int32_t returned=gizlang_resource_return(resources,&borrow);return error?error:returned;
}
static int32_t mode_entry(int root,void *state) {
    MetadataWork *work=state;
    if(!work->path[0])return fchmod(root,work->mode)<0?-errno:0;
    char *last=NULL;int parent=open_parent(root,work->path,&last);if(parent<0)return parent;
    struct stat info;int32_t error=0;
    if(fstatat(parent,last,&info,AT_SYMLINK_NOFOLLOW)<0)error=-errno;
    else if(!S_ISREG(info.st_mode)&&!S_ISDIR(info.st_mode))error=GIZLANG_FS_DENIED;
    else if(chmod_entry(parent,last,work->mode)<0)error=-errno;
    close(parent);return error;
}
int32_t gizlang_fs_set_mode(Gizlang_Resources *resources,Gizlang_FSCap cap,uint64_t world,const char *path,uint32_t length,uint32_t mode) {
    if(length&&!valid_path(path,length))return GIZLANG_FS_PATH;
    if(mode>GIZLANG_FS_MODE_MASK)return -EINVAL;
    MetadataWork work;if(length)memcpy(work.path,path,length);work.path[length]=0;work.mode=mode;
    return with_directory(resources,cap,world,GIZLANG_FS_WRITE,'w',path,length,mode_entry,&work);
}
typedef struct {char from[GIZLANG_FS_PATH_CAPACITY],to[GIZLANG_FS_PATH_CAPACITY];int source,target;uint32_t no_replace;} RenameWork;
/* The blocking half of a clone, on descriptors already opened under the grants: for an immutable file a hard link, else
 * FICLONE, then the clone and its folder made durable. It touches no resource table, so it runs on the I/O pool.
 * The hard link goes first: it names the same blocks at once. A clone of a file just written waits until the filesystem
 * has written it out (ZFS: 0.25 to 8 s for each 1 MB run of a database log, 2026-11-11). */
typedef struct {int input,output,source_parent,target_parent;const char *source_name,*target_name;uint32_t linkable;struct stat original;bool created;int kind;} CloneWork;
static int32_t clone_work(void *state){
    CloneWork *w=state;int32_t error=0;
    if(w->linkable){
        if(unlinkat(w->target_parent,w->target_name,0)<0)error=-errno;
        else{w->created=false;
            if(linkat(w->source_parent,w->source_name,w->target_parent,w->target_name,0)==0){
                w->created=true;close(w->output);w->output=-1;struct stat linked;
                if(fstatat(w->target_parent,w->target_name,&linked,AT_SYMLINK_NOFOLLOW)<0)error=-errno;
                else if(!S_ISREG(linked.st_mode)||linked.st_dev!=w->original.st_dev||linked.st_ino!=w->original.st_ino)error=-ESTALE;
                else w->kind=1;
            }else{
                /* No link here (another filesystem, a link limit): the clone takes the name again. */
                int again=openat(w->target_parent,w->target_name,O_WRONLY|O_CREAT|O_EXCL|O_NOFOLLOW|O_CLOEXEC,0600);
                if(again<0)error=-errno;else{close(w->output);w->output=again;w->created=true;}
            }
        }
    }
    if(!error&&w->kind!=1){
#if defined(__linux__)
        if(ioctl(w->output,FICLONE,w->input)<0)error=-errno;
#else
        error=-ENOTSUP;
#endif
    }
    if(!error&&w->output>=0){if(fchmod(w->output,w->original.st_mode&0777)<0||fsync(w->output)<0)error=-errno;}
    if(!error&&fsync(w->target_parent)<0)error=-errno;
    return error;
}
/* No full copy. Only the caller can certify lifetime immutability for link fallback.
 * Exclusive creation and retained parent descriptors preserve capability confinement. OFFLOAD runs the blocking half
 * (clone_work) so that the calling task, not its thread, waits; NULL runs it here. */
int32_t gizlang_fs_clone_file(Gizlang_Resources *resources,Gizlang_FSCap cap,Gizlang_FSCap destination,uint64_t world,const char *from,uint32_t from_length,const char *to,uint32_t to_length,uint32_t immutable,Gizlang_FSOffload offload,void *offload_state){
    if(immutable>1)return -EINVAL;
    if(!valid_path(from,from_length)||!valid_path(to,to_length))return GIZLANG_FS_PATH;
    RenameWork work;memcpy(work.from,from,from_length);work.from[from_length]=0;memcpy(work.to,to,to_length);work.to[to_length]=0;
    Gizlang_Borrow source_borrow={0},target_borrow={0};
    int32_t error=gizlang_resource_borrow(resources,cap,FS_CAP_KIND,world,0,&source_borrow);if(error)return error;
    FileGrant *source_grant=source_borrow.value,*target_grant=source_grant;
    if(destination!=cap){error=gizlang_resource_borrow(resources,destination,FS_CAP_KIND,world,0,&target_borrow);if(!error)target_grant=target_borrow.value;}
    if(!error&&(!(source_grant->permissions&GIZLANG_FS_READ)||(target_grant->permissions&(GIZLANG_FS_WRITE|GIZLANG_FS_CREATE))!=(GIZLANG_FS_WRITE|GIZLANG_FS_CREATE)))error=GIZLANG_FS_DENIED;
    if(!error){gizlang_inputs_note('r',source_grant->fd,from,from_length);gizlang_inputs_note('w',target_grant->fd,to,to_length);}
    int source_parent=-1,target_parent=-1,input=-1,output=-1,kind=0;bool created=false;char *source_name=NULL,*target_name=NULL;
    struct stat original;
    if(!error){source_parent=open_parent(source_grant->fd,work.from,&source_name);if(source_parent<0)error=source_parent;}
    if(!error){target_parent=open_parent(target_grant->fd,work.to,&target_name);if(target_parent<0)error=target_parent;}
    if(!error){input=open_entry(source_parent,source_name,O_RDONLY|O_NOFOLLOW|O_CLOEXEC,0);if(input<0)error=-errno;else if(fstat(input,&original)<0)error=-errno;else if(!S_ISREG(original.st_mode))error=GIZLANG_FS_DENIED;}
    if(!error){output=openat(target_parent,target_name,O_WRONLY|O_CREAT|O_EXCL|O_NOFOLLOW|O_CLOEXEC,0600);if(output<0)error=-errno;else created=true;}
    if(!error){
        CloneWork work={input,output,source_parent,target_parent,source_name,target_name,immutable&&(source_grant->permissions&GIZLANG_FS_WRITE),original,created,kind};
        error=offload?offload(offload_state,clone_work,&work):clone_work(&work);
        output=work.output;created=work.created;kind=work.kind;
    }
    if(output>=0&&close(output)<0&&!error)error=-errno;
    if(error&&created)unlinkat(target_parent,target_name,0);
    if(input>=0)close(input);if(source_parent>=0)close(source_parent);if(target_parent>=0)close(target_parent);
    if(target_borrow.value){int32_t returned=gizlang_resource_return(resources,&target_borrow);if(!error)error=returned;}
    int32_t returned=gizlang_resource_return(resources,&source_borrow);if(!error)error=returned;return error?error:kind;
}
/* The blocking half of a rename, on the grants' descriptors. */
static int32_t rename_work(void *state){
    RenameWork *w=state;int32_t error=0;
    {char *from_name=NULL,*to_name=NULL;int source=open_parent(w->source,w->from,&from_name);
        if(source<0)error=source;else{int target=open_parent(w->target,w->to,&to_name);
            if(target<0)error=target;else{
                int renamed;
                if(!w->no_replace){renamed=renameat(source,from_name,target,to_name);}
#if defined(__linux__) && defined(SYS_renameat2)
                else{renamed=(int)syscall(SYS_renameat2,source,from_name,target,to_name,1u);}
#elif defined(__APPLE__) && defined(RENAME_EXCL)
                else{renamed=renameatx_np(source,from_name,target,to_name,RENAME_EXCL);}
#elif defined(_WIN32)
                else{renamed=gizlang_win32_rename(source,from_name,target,to_name,0);}
#else
                else{renamed=-1;errno=ENOTSUP;}
#endif
                // A filesystem without the no-replace flag (NFS gives EINVAL, others ENOTSUP or ENOSYS) refused every
                // store publish on an NFS home (a build host, 2026-10-14). A file publishes with link, atomic and no-replace on
                // every filesystem, then the staging name goes; a directory cannot be linked, and a plain rename refuses
                // a destination that is not an empty directory. EEXIST stays "someone else published it".
                if(renamed<0&&w->no_replace&&(errno==EINVAL||errno==ENOTSUP||errno==ENOSYS)){
                    struct stat staged;
                    if(fstatat(source,from_name,&staged,AT_SYMLINK_NOFOLLOW)<0){renamed=-1;}
                    else if(S_ISDIR(staged.st_mode)){renamed=renameat(source,from_name,target,to_name);if(renamed<0&&errno==ENOTEMPTY)errno=EEXIST;}
                    else{renamed=linkat(source,from_name,target,to_name,0);if(renamed==0)unlinkat(source,from_name,0);}
                }
                if(renamed<0)error=-errno;close(target);}close(source);}}
    return error;
}
int32_t gizlang_fs_rename_to(Gizlang_Resources *resources,Gizlang_FSCap cap,Gizlang_FSCap destination,uint64_t world,const char *from,uint32_t from_length,const char *to,uint32_t to_length,uint32_t no_replace) {
    if(no_replace>1)return -EINVAL;
    if(!valid_path(from,from_length)||!valid_path(to,to_length))return GIZLANG_FS_PATH;
    RenameWork work;memcpy(work.from,from,from_length);work.from[from_length]=0;
    memcpy(work.to,to,to_length);work.to[to_length]=0;
    Gizlang_Borrow source_borrow={0},target_borrow={0};
    int32_t error=gizlang_resource_borrow(resources,cap,FS_CAP_KIND,world,0,&source_borrow);if(error)return error;
    FileGrant *source_grant=source_borrow.value,*target_grant=source_grant;
    if(destination!=cap){error=gizlang_resource_borrow(resources,destination,FS_CAP_KIND,world,0,&target_borrow);if(!error)target_grant=target_borrow.value;}
    if(!error&&(!(source_grant->permissions&GIZLANG_FS_WRITE)||!(target_grant->permissions&GIZLANG_FS_WRITE)))error=GIZLANG_FS_DENIED;
    if(!error){gizlang_inputs_note('w',source_grant->fd,from,from_length);gizlang_inputs_note('w',target_grant->fd,to,to_length);}
    if(!error){work.source=source_grant->fd;work.target=target_grant->fd;work.no_replace=no_replace;error=gizlang_task_blocking(rename_work,&work);}
    if(target_borrow.value){int32_t returned=gizlang_resource_return(resources,&target_borrow);if(!error)error=returned;}
    int32_t returned=gizlang_resource_return(resources,&source_borrow);return error?error:returned;
}
int32_t gizlang_fs_rename(Gizlang_Resources *resources,Gizlang_FSCap cap,uint64_t world,const char *from,uint32_t from_length,const char *to,uint32_t to_length) {
    return gizlang_fs_rename_to(resources,cap,cap,world,from,from_length,to,to_length,0);
}
int32_t gizlang_fs_file_mode(Gizlang_Resources *resources,Gizlang_File file,uint64_t world,uint32_t mode) {
    if(mode>GIZLANG_FS_MODE_MASK)return -EINVAL;Gizlang_Borrow borrow={0};
    int32_t error=gizlang_resource_borrow(resources,file,FS_FILE_KIND,world,0,&borrow);if(error)return error;
    FileGrant *grant=borrow.value;
    if(!(grant->permissions&GIZLANG_FS_WRITE))error=GIZLANG_FS_DENIED;else if(fchmod(grant->fd,mode)<0)error=-errno;
    int32_t returned=gizlang_resource_return(resources,&borrow);return error?error:returned;
}
int32_t gizlang_fs_file_touch(Gizlang_Resources *resources,Gizlang_File file,uint64_t world) {
    Gizlang_Borrow borrow={0};int32_t error=gizlang_resource_borrow(resources,file,FS_FILE_KIND,world,0,&borrow);if(error)return error;
    FileGrant *grant=borrow.value;
    if(!(grant->permissions&GIZLANG_FS_WRITE))error=GIZLANG_FS_DENIED;else if(futimens(grant->fd,NULL)<0)error=-errno;
    int32_t returned=gizlang_resource_return(resources,&borrow);return error?error:returned;
}
int32_t gizlang_fs_sub(Gizlang_Resources *resources,Gizlang_FSCap cap,uint64_t world,const char *path,uint32_t length,Gizlang_FSCap *output) {
    *output=0;if(length&&!valid_path(path,length))return GIZLANG_FS_PATH;
    Gizlang_Borrow borrow={0};int32_t error=gizlang_resource_borrow(resources,cap,FS_CAP_KIND,world,0,&borrow);if(error)return error;
    FileGrant *parent=borrow.value;uint32_t permissions=parent->permissions;int fd;
    if(!length){fd=fcntl(parent->fd,F_DUPFD_CLOEXEC,0);if(fd<0)error=-errno;}
    else {char local[GIZLANG_FS_PATH_CAPACITY];memcpy(local,path,length);local[length]=0;fd=open_blocking(parent->fd,local,O_RDONLY|O_DIRECTORY);if(fd<0)error=fd;}
    int32_t returned=gizlang_resource_return(resources,&borrow);
    if(error||returned){if(fd>=0)close(fd);return error?error:returned;}
    return add_grant(resources,fd,permissions,FS_CAP_KIND,world,output);
}

/* The blocking half of a temporary folder: the folder made from the template PATH, and descriptors of it and of its
 * parent (the first LENGTH bytes of PATH). */
typedef struct {char *path;size_t length;int parent,fd;} TemporaryWork;
static int32_t make_temporary(void *state){
    TemporaryWork *w=state;if(!mkdtemp(w->path))return -errno;
    char parent_path[GIZLANG_TEMPORARY_PATH];memcpy(parent_path,w->path,w->length);parent_path[w->length]=0;
    w->parent=open(parent_path,O_RDONLY|O_DIRECTORY|O_CLOEXEC);
    w->fd=w->parent<0?-1:openat(w->parent,w->path+w->length+1,O_RDONLY|O_DIRECTORY|O_NOFOLLOW|O_CLOEXEC);
    if(w->fd<0){int error=-errno;if(w->parent>=0)close(w->parent);rmdir(w->path);return error;}
    return 0;
}
/* A private directory's destructor is the same callback used by World teardown. */
int32_t gizlang_fs_temporary(Gizlang_Resources *resources,uint64_t world,Gizlang_FSCap *out,char path[GIZLANG_TEMPORARY_PATH]) {
    /* A caller's TMPDIR confines compiler/test scratch to its build area. */
    *out=0;const char *folder=gizlang_inputs_getenv("TMPDIR");
#ifdef _WIN32
    /* The user's temporary folder (TEMP), as an absolute path with a drive. */
    char system_folder[GIZLANG_TEMPORARY_PATH];
    if(!folder||!*folder){DWORD n=GetTempPathA(sizeof(system_folder),system_folder);if(!n||n>=sizeof(system_folder))return GIZLANG_FS_PATH;folder=system_folder;}
    size_t length=strlen(folder);while(length>3&&(folder[length-1]=='/'||folder[length-1]=='\\'))length--;
    if(length<3||folder[1]!=':'||length+sizeof("/gizlang-XXXXXX")>GIZLANG_TEMPORARY_PATH)return GIZLANG_FS_PATH;
#else
    if(!folder||!*folder)folder="/tmp";
    /* The folder without links: a grant's paths follow none (open_parent), and macOS's is below the link /var. */
    char resolved[PATH_MAX];if(realpath(folder,resolved))folder=resolved;
    size_t length=strlen(folder);while(length>1&&folder[length-1]=='/')length--;
    if(folder[0]!='/'||length+sizeof("/gizlang-XXXXXX")>GIZLANG_TEMPORARY_PATH)return GIZLANG_FS_PATH;
#endif
    memcpy(path,folder,length);memcpy(path+length,"/gizlang-XXXXXX",sizeof("/gizlang-XXXXXX"));
#ifdef _WIN32
    for(size_t i=0;i<length;i++)if(path[i]=='\\')path[i]='/';  /* the SDK's paths separate with / (sdk/core/path.giz) */
#endif
    TemporaryWork work={path,length,-1,-1};int32_t made=gizlang_task_blocking(make_temporary,&work);if(made)return made;
    gizlang_inputs_note('w',-1,path,strlen(path));
    int parent=work.parent,fd=work.fd;const char *name=path+length+1;
    FileGrant *grant=malloc(sizeof(*grant));
    if(!grant){close(fd);close(parent);rmdir(path);return GIZLANG_IO_MEMORY;}
    grant->fd=fd;grant->permissions=15;grant->temporary_parent=parent;strcpy(grant->temporary_name,name);
    atomic_init(&grant->nowait_refused,0);
    int32_t error=gizlang_resource_add(resources,grant,FS_CAP_KIND,world,close_grant,out);
    if(error)close_grant(grant);return error;
}
/* Exclusive file creation: staging names and retry policy live in Gizlang. */
int32_t gizlang_fs_stage(Gizlang_Resources *resources,Gizlang_FSCap cap,uint64_t world,const char *name,uint32_t length,Gizlang_File *out) {
    *out=0;if(!valid_path(name,length))return GIZLANG_FS_PATH;
    Gizlang_Borrow borrow={0};int32_t error=gizlang_resource_borrow(resources,cap,FS_CAP_KIND,world,0,&borrow);if(error)return error;
    FileGrant *parent=borrow.value;int fd=-1;
    if((parent->permissions&(GIZLANG_FS_WRITE|GIZLANG_FS_CREATE))!=(GIZLANG_FS_WRITE|GIZLANG_FS_CREATE))error=GIZLANG_FS_DENIED;
    else {
        char path[GIZLANG_FS_PATH_CAPACITY];memcpy(path,name,length);path[length]=0;
        gizlang_inputs_note('w',parent->fd,name,length);
        fd=open_blocking(parent->fd,path,O_WRONLY|O_CREAT|O_EXCL);
        if(fd<0)error=fd;
    }
    int32_t returned=gizlang_resource_return(resources,&borrow);
    if(error||returned){if(fd>=0)close(fd);return error?error:returned;}
    error=add_grant(resources,fd,GIZLANG_FS_WRITE,FS_FILE_KIND,world,out);
    if(error)gizlang_fs_remove(resources,cap,world,name,length);
    return error;
}

/* The calls of the SDK's POSIX layer (sdk/core/system.giz) whose C interface differs by OS: errno (a macro over
 * __errno_location on glibc, __error on macOS) and stat, given in the layout of Linux's struct statx, which the SDK
 * reads by offset. They are plain C calls: a gizlang_ name would take the runtime's calling convention
 * (compiler/checker.giz runtimeSymbol). */
int32_t giz_posix_errno(void) { return errno; }
void giz_posix_clear_errno(void) { errno = 0; }
#if defined(__APPLE__)
/* glibc's name of errno's address, as win32.c gives it on Windows: an SDK object that a macOS program carries but does
 * not run (the Wayland client of gizlang/window) names it in the Linux branch of runtime/os.giz errorNumber. */
int *__errno_location(void) { return __error(); }
#endif
#if defined(__APPLE__) || defined(_WIN32)
static void posix_put32(uint8_t *out, int at, uint32_t value) { memcpy(out + at, &value, 4); }
static void posix_put64(uint8_t *out, int at, uint64_t value) { memcpy(out + at, &value, 8); }
static void posix_time(uint8_t *out, int at, struct timespec t) {
    posix_put64(out, at, (uint64_t)t.tv_sec); posix_put32(out, at + 8, (uint32_t)t.tv_nsec);
}
#endif
#if defined(__APPLE__)
/* ST in statx's layout: every basic field and the birth time (STATX_BASIC_STATS | STATX_BTIME). */
static void posix_statx(const struct stat *st, uint8_t *out) {
    memset(out, 0, 256);
    posix_put32(out, 0, 0x7ffu | 0x800u); posix_put32(out, 4, (uint32_t)st->st_blksize);
    posix_put32(out, 16, (uint32_t)st->st_nlink); posix_put32(out, 20, st->st_uid); posix_put32(out, 24, st->st_gid);
    uint16_t mode = st->st_mode; memcpy(out + 28, &mode, 2);
    posix_put64(out, 32, st->st_ino); posix_put64(out, 40, (uint64_t)st->st_size); posix_put64(out, 48, (uint64_t)st->st_blocks);
    posix_time(out, 64, st->st_atimespec); posix_time(out, 80, st->st_birthtimespec);
    posix_time(out, 96, st->st_ctimespec); posix_time(out, 112, st->st_mtimespec);
    posix_put32(out, 128, major(st->st_rdev)); posix_put32(out, 132, minor(st->st_rdev));
    posix_put32(out, 136, major(st->st_dev)); posix_put32(out, 140, minor(st->st_dev));
}
#endif
#if defined(_WIN32)
/* Windows' fields in statx's layout (win32.h struct stat): the write time stands for the access, change and birth
 * times it does not keep, and the volume serial for the device. */
static void posix_statx(const struct stat *st, uint8_t *out) {
    memset(out, 0, 256);
    posix_put32(out, 0, 0x7ffu); posix_put32(out, 4, 4096); posix_put32(out, 16, st->st_nlink);
    uint16_t mode = (uint16_t)st->st_mode; memcpy(out + 28, &mode, 2);
    posix_put64(out, 32, st->st_ino); posix_put64(out, 40, (uint64_t)st->st_size); posix_put64(out, 48, ((uint64_t)st->st_size + 511) / 512);
    for (int at = 64; at <= 112; at += 16) posix_time(out, at, st->st_mtim);
    posix_put32(out, 140, (uint32_t)st->st_dev);
}
#endif
/* stat(2) of PATH, or lstat(2) when FOLLOW is 0, into OUT (256 bytes). */
int32_t giz_posix_stat(const char *path, int32_t follow, uint8_t *out) {
#if defined(__linux__)
    return (int32_t)syscall(SYS_statx, AT_FDCWD, path, follow ? 0 : AT_SYMLINK_NOFOLLOW, STATX_BASIC_STATS | STATX_BTIME, out);
#elif defined(__APPLE__) || defined(_WIN32)
    struct stat st;
    if (fstatat(AT_FDCWD, path, &st, follow ? 0 : AT_SYMLINK_NOFOLLOW) < 0) return -1;
    posix_statx(&st, out); return 0;
#else
    (void)path; (void)follow; (void)out; errno = ENOSYS; return -1;
#endif
}
/* fstat(2) of FD into OUT (256 bytes). */
int32_t giz_posix_stat_fd(int32_t fd, uint8_t *out) {
#if defined(__linux__)
    return (int32_t)syscall(SYS_statx, fd, "", AT_EMPTY_PATH, STATX_BASIC_STATS | STATX_BTIME, out);
#elif defined(__APPLE__) || defined(_WIN32)
    struct stat st;
    if (fstat(fd, &st) < 0) return -1;
    posix_statx(&st, out); return 0;
#else
    (void)fd; (void)out; errno = ENOSYS; return -1;
#endif
}
/* statfs(2) of PATH into OUT (120 bytes) as Linux's struct: type, bsize, blocks, bfree, bavail, files and ffree first,
 * 64-bit words (sdk/sys/system.giz statFileSystem). macOS's struct is another layout of 2,168 bytes: read into OUT, its
 * mount paths wrote past it, over the heap. */
int32_t giz_posix_statfs(const char *path, uint8_t *out) {
#if defined(__linux__)
    return (int32_t)syscall(SYS_statfs, path, out);
#elif defined(__APPLE__)
    struct statfs fs;
    if (statfs(path, &fs) < 0) return -1;
    memset(out, 0, 120);
    uint64_t words[7] = {fs.f_type, fs.f_bsize, fs.f_blocks, fs.f_bfree, fs.f_bavail, fs.f_files, fs.f_ffree};
    memcpy(out, words, sizeof words); return 0;
#elif defined(_WIN32)
    return statfs(path, out);
#else
    (void)path; (void)out; errno = ENOSYS; return -1;
#endif
}
/* The next entry of folder DIR: its name, with its d_type in KIND[0]; NULL at the end or on a failure (errno). The
 * SDK reads no struct dirent by offset: macOS's d_type and d_name sit 2 bytes later than Linux's. */
const char *giz_posix_readdir(DIR *dir, uint8_t *kind) {
    struct dirent *entry = readdir(dir);
    if (!entry) return NULL;
    kind[0] = entry->d_type; return entry->d_name;
}
/* open(2)'s and fcntl(2)'s file flags as Linux's values, which the SDK passes; macOS's, Windows' and AArch64 glibc's
 * values differ. Windows (win32.h) has no terminal, close-on-exec (no descriptor is inherited) or synchronous-write
 * flags. */
#if defined(__APPLE__) || defined(_WIN32) || (defined(__linux__) && defined(__aarch64__))
static int posix_native_flags(int32_t flags) {
    int out = flags & 3;
    if (flags & 0x40) out |= O_CREAT;
    if (flags & 0x80) out |= O_EXCL;
    if (flags & 0x200) out |= O_TRUNC;
    if (flags & 0x400) out |= O_APPEND;
    if (flags & 0x800) out |= O_NONBLOCK;
#ifdef O_DIRECT
    if (flags & 0x4000) out |= O_DIRECT;
#endif
    if (flags & 0x10000) out |= O_DIRECTORY;
    if (flags & 0x20000) out |= O_NOFOLLOW;
#ifdef O_NOATIME
    if (flags & 0x40000) out |= O_NOATIME;
#endif
#ifdef O_PATH
    if (flags & 0x200000) out |= O_PATH;
#endif
#ifndef _WIN32
    if (flags & 0x100) out |= O_NOCTTY;
    if (flags & 0x80000) out |= O_CLOEXEC;
    if ((flags & 0x101000) == 0x101000) out |= O_SYNC; else if (flags & 0x1000) out |= O_DSYNC;
#endif
    return out;
}
#endif
int32_t giz_posix_open(const char *path, int32_t flags, int32_t mode) {
#if defined(__APPLE__) || defined(_WIN32) || (defined(__linux__) && defined(__aarch64__))
    return open(path, posix_native_flags(flags), mode);
#else
    return open(path, flags, mode);
#endif
}
