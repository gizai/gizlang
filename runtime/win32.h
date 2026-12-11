// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

/* Windows (x86_64-w64-windows-gnu, mingw-w64 with UCRT): the POSIX calls the runtime makes, on Win32.
 * A runtime file includes this under _WIN32 in place of the POSIX headers it names; no other platform sees it. Each
 * shim keeps the POSIX meaning the callers rely on (an munmap releases every allocation in its range, MADV_DONTNEED
 * leaves zero pages), so the callers stay one code path. winpthreads supplies pthread and clock_gettime. The build
 * passes -D_WIN32_WINNT=0x0A00 (Windows 10): pthread.h includes windows.h before this file can. */
#ifndef GIZLANG_WIN32_H
#define GIZLANG_WIN32_H
#ifdef _WIN32
#ifndef WIN32_LEAN_AND_MEAN
#define WIN32_LEAN_AND_MEAN
#endif
#include <winsock2.h>
#include <ws2tcpip.h>
#include <windows.h>
#include <bcrypt.h>
#include <psapi.h>
#include <io.h>
#include <unistd.h>  /* mingw-w64's: read, write, close, ftruncate on CRT descriptors */
#include <sys/stat.h>
#include <fcntl.h>
#include <errno.h>
#include <stddef.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

/* sys/mman.h */
#define PROT_NONE 0
#define PROT_READ 1
#define PROT_WRITE 2
#define MAP_PRIVATE 0x02
#define MAP_ANONYMOUS 0x20
#define MAP_ANON MAP_ANONYMOUS
#define MAP_NORESERVE 0
#define MAP_STACK 0
#define MAP_FAILED ((void *)-1)
#define MADV_DONTNEED 4
#define MADV_FREE 8
static inline DWORD gizlang_win32_protection(int prot) {
    return (prot & PROT_WRITE) ? PAGE_READWRITE : (prot & PROT_READ) ? PAGE_READONLY : PAGE_NOACCESS;
}
/* The runtime's mmap, munmap, madvise and dl* are these inline shims under their POSIX names; the functions of those names
 * (win32.c) take the Linux flag values a Gizlang declaration passes (vm/heap.giz). */
#define mmap gizlang_win32_mmap
#define munmap gizlang_win32_munmap
#define madvise gizlang_win32_madvise
#define dlopen gizlang_win32_dlopen
#define dlsym gizlang_win32_dlsym
#define dlerror gizlang_win32_dlerror
/* Anonymous memory only: the runtime maps no files. */
static inline void *mmap(void *address, size_t length, int prot, int flags, int fd, int64_t offset) {
    (void)address; (void)flags; (void)offset;
    if (fd != -1) { errno = ENODEV; return MAP_FAILED; }
    void *at = VirtualAlloc(NULL, length, MEM_RESERVE | MEM_COMMIT, gizlang_win32_protection(prot));
    if (!at) { errno = ENOMEM; return MAP_FAILED; }
    return at;
}
/* VirtualFree releases a whole allocation from its base: each allocation that starts in the range is released, so a
 * run of neighbouring stacks (task.c unmap_spares) unmaps in one call as on POSIX. */
static inline int munmap(void *address, size_t length) {
    char *at = (char *)address, *end = at + length;
    while (at < end) {
        MEMORY_BASIC_INFORMATION region;
        if (!VirtualQuery(at, &region, sizeof(region)) || region.State == MEM_FREE) { errno = EINVAL; return -1; }
        char *base = (char *)region.AllocationBase, *next = base;
        while (VirtualQuery(next, &region, sizeof(region)) && region.AllocationBase == base) next = (char *)region.BaseAddress + region.RegionSize;
        if (at == base && next <= end) {
            if (!VirtualFree(base, 0, MEM_RELEASE)) { errno = EINVAL; return -1; }
            at = next;
        } else {
            char *part_end = end < next ? end : next;
            if (!VirtualFree(at, (size_t)(part_end - at), MEM_DECOMMIT)) { errno = EINVAL; return -1; }
            at = part_end;
        }
    }
    return 0;
}
static inline int mprotect(void *address, size_t length, int prot) {
    DWORD old;
    if (!VirtualProtect(address, length, gizlang_win32_protection(prot), &old)) { errno = EACCES; return -1; }
    return 0;
}
/* MADV_DONTNEED decommits and commits again: the pages return to the system and read as zero after, as on Linux.
 * MADV_FREE is MEM_RESET: the system may drop the contents instead of writing them out, as on Linux. */
static inline int madvise(void *address, size_t length, int advice) {
    MEMORY_BASIC_INFORMATION region;
    DWORD protect = PAGE_READWRITE;
    if (VirtualQuery(address, &region, sizeof(region))) {
        if (region.State == MEM_COMMIT && region.Protect && !(region.Protect & PAGE_GUARD)) protect = region.Protect;
        else if (region.AllocationProtect) protect = region.AllocationProtect;
    }
    if (advice == MADV_FREE) return VirtualAlloc(address, length, MEM_RESET, protect) ? 0 : (errno = EINVAL, -1);
    if (advice != MADV_DONTNEED) return 0;
    if (!VirtualFree(address, length, MEM_DECOMMIT) || !VirtualAlloc(address, length, MEM_COMMIT, protect)) { errno = EINVAL; return -1; }
    return 0;
}

/* unistd.h sysconf */
#define _SC_PAGESIZE 30
#define _SC_PAGE_SIZE _SC_PAGESIZE
#define _SC_NPROCESSORS_ONLN 84
#define _SC_NPROCESSORS_CONF 83
static inline long sysconf(int name) {
    SYSTEM_INFO info; GetSystemInfo(&info);
    if (name == _SC_PAGESIZE) return (long)info.dwPageSize;
    if (name == _SC_NPROCESSORS_ONLN || name == _SC_NPROCESSORS_CONF) return (long)GetActiveProcessorCount(ALL_PROCESSOR_GROUPS);
    errno = EINVAL; return -1;
}

/* stdlib.h: UCRT has no aligned_alloc; its blocks are freed by _aligned_free (native.c gizlang_native_free). */
#define aligned_alloc(alignment, size) _aligned_malloc((size), (alignment))

/* string.h: UCRT has no memmem. */
static inline void *memmem(const void *haystack, size_t length, const void *needle, size_t size) {
    if (size == 0) return (void *)haystack;
    const char *at = (const char *)haystack, *end = at + length;
    while ((size_t)(end - at) >= size) {
        const char *found = memchr(at, *(const char *)needle, (size_t)(end - at) - size + 1);
        if (!found) return NULL;
        if (memcmp(found, needle, size) == 0) return (void *)found;
        at = found + 1;
    }
    return NULL;
}

/* fcntl.h, unistd.h, sys/stat.h, dirent.h: files and directories by CRT descriptor, implemented in win32.c on
 * Win32 handles. A directory is a descriptor too (a handle opened with backup semantics), so fs.c's confinement by
 * parent descriptor holds: an *at call names one entry of the directory the handle has open, resolved from that
 * handle's final path. Every file opens in binary mode and shares read, write and delete as POSIX does (an open file
 * can be renamed or unlinked, with POSIX semantics). A path is UTF-8. */
#define O_CLOEXEC _O_NOINHERIT
#define O_DIRECTORY 0x1000000
#define O_NOFOLLOW 0x2000000
#define O_NONBLOCK 0x4000000
#define O_ACCMODE (_O_RDONLY | _O_WRONLY | _O_RDWR)
#define AT_FDCWD (-100)
#define AT_SYMLINK_NOFOLLOW 0x100
#define AT_REMOVEDIR 0x200
/* errno.h: the Linux number the SDK reads (sdk/core/system.giz STALE_RESOURCE); the CRT has none. */
#ifndef ESTALE
#define ESTALE 116
#endif
int gizlang_win32_openat(int directory, const char *path, int flags, ...);
#define open(...) gizlang_win32_openat(AT_FDCWD, __VA_ARGS__)
#define openat gizlang_win32_openat
/* struct stat with the fields fs.c compares: the volume and file id (st_dev, st_ino) and the write time in
 * nanoseconds (st_mtim). The macro renames both the type and the call. */
#undef stat
#undef fstat
struct gizlang_win32_stat { uint64_t st_dev, st_ino; uint32_t st_mode, st_nlink; int64_t st_size; struct timespec st_mtim; };
#define stat gizlang_win32_stat
#define fstat gizlang_win32_fstat
int gizlang_win32_stat(const char *path, struct gizlang_win32_stat *out);
int gizlang_win32_fstat(int fd, struct gizlang_win32_stat *out);
int fstatat(int directory, const char *name, struct gizlang_win32_stat *out, int flags);
#ifndef S_IFLNK
#define S_IFLNK 0xA000
#endif
#ifndef S_ISLNK
#define S_ISLNK(mode) (((mode) & S_IFMT) == S_IFLNK)
#endif
int unlinkat(int directory, const char *name, int flags);
int mkdirat(int directory, const char *name, int mode);
int renameat(int from_directory, const char *from, int to_directory, const char *to);
/* renameat2 RENAME_NOREPLACE when REPLACE is 0. */
int gizlang_win32_rename(int from_directory, const char *from, int to_directory, const char *to, int replace);
int linkat(int from_directory, const char *from, int to_directory, const char *to, int flags);
int symlinkat(const char *target, int directory, const char *name);
ssize_t readlinkat(int directory, const char *name, char *out, size_t size);
int fchmod(int fd, int mode);
int fchmodat(int directory, const char *name, int mode, int flags);
int fsync(int fd);
int fdatasync(int fd);
ssize_t pwrite(int fd, const void *data, size_t size, int64_t offset);
ssize_t pread(int fd, void *data, size_t size, int64_t offset);
#define LOCK_EX 2
#define LOCK_NB 4
#define LOCK_UN 8
int flock(int fd, int operation);
int futimens(int fd, const struct timespec times[2]);
int utimensat(int directory, const char *name, const struct timespec times[2], int flags);
int link(const char *from, const char *to);
int statfs(const char *path, uint8_t *out);
char *mkdtemp(char *pattern);
/* glibc's layout up to d_name (d_type at 18, d_name at 19), which the SDK reads by offset (system.giz readDir). */
struct dirent { uint64_t d_ino; int64_t d_off; unsigned short d_reclen; unsigned char d_type; char d_name[MAX_PATH * 3 + 1]; };
typedef struct gizlang_win32_dir DIR;
DIR *fdopendir(int fd);
DIR *opendir(const char *path);
struct dirent *readdir(DIR *folder);
int closedir(DIR *folder);
/* A directory descriptor's path, UTF-8 with forward slashes and no \\?\ prefix: what gizlang_inputs_note records. */
int gizlang_win32_descriptor_path(int fd, char *out, size_t size);
char **gizlang_win32_utf8_arguments(int *argc);
/* The console prints UTF-8 while the program runs (win32.c). */
void gizlang_win32_utf8_console(void);
/* The module that holds the runtime: an installed toolchain's gizlang.dll, or a static program itself. Its exports are
 * what a loaded unit, plugin or generation binds to (gizlang_win32_dlopen, tls.c, memory.giz). */
HMODULE gizlang_win32_runtime(void);
static inline int unsetenv(const char *name) { return _putenv_s(name, "") == 0 ? 0 : -1; }
static inline int setenv(const char *name, const char *value, int overwrite) {
    if (!overwrite && getenv(name)) return 0;
    return _putenv_s(name, value) == 0 ? 0 : -1;
}
/* No /proc: readlink of a /proc path fails, so the build-input record (replay.c GIZLANG_INPUTS) is off, as on any read
 * it cannot attribute. */
ssize_t readlink(const char *path, char *out, size_t size);
/* The final path of an existing file (links resolved, as realpath), with / separators, in RESOLVED (4096 bytes)
 * or, when it is null, in a new block the caller frees (win32.c). */
char *realpath(const char *path, char *resolved);
/* signal.h: the Linux number, for the exit status of a closed console (text.c). */
#ifndef SIGPIPE
#define SIGPIPE 13
#endif
/* fcntl.h: a duplicate (F_DUPFD_CLOEXEC), and the access mode of a descriptor's handle (F_GETFL, from the access the
 * handle was opened with). F_SETFL changes nothing: a CRT descriptor is always blocking. */
#define F_DUPFD_CLOEXEC 1030
#define F_GETFL 3
#define F_SETFL 4
int fcntl(int fd, int command, ...);

/* unistd.h pipe: binary, not inherited (posix_spawnp hands a child only its standard handles). */
static inline int pipe(int fds[2]) { return _pipe(fds, 65536, _O_BINARY | _O_NOINHERIT); }

/* sys/resource.h: the process's CPU times and peak working set (ru_maxrss in KiB, as on Linux). */
#define RUSAGE_SELF 0
struct rusage { struct timeval ru_utime, ru_stime; long ru_maxrss; };
static inline void gizlang_win32_times(FILETIME time, struct timeval *out) {
    uint64_t ticks = ((uint64_t)time.dwHighDateTime << 32 | time.dwLowDateTime) / 10;
    out->tv_sec = (long)(ticks / 1000000); out->tv_usec = (long)(ticks % 1000000);
}
static inline int getrusage(int who, struct rusage *usage) {
    FILETIME created, exited, kernel, user; PROCESS_MEMORY_COUNTERS memory;
    if (who != RUSAGE_SELF) { errno = EINVAL; return -1; }
    if (!GetProcessTimes(GetCurrentProcess(), &created, &exited, &kernel, &user)
        || !K32GetProcessMemoryInfo(GetCurrentProcess(), &memory, sizeof(memory))) { errno = EIO; return -1; }
    gizlang_win32_times(user, &usage->ru_utime); gizlang_win32_times(kernel, &usage->ru_stime);
    usage->ru_maxrss = (long)(memory.PeakWorkingSetSize / 1024); return 0;
}

/* unistd.h getentropy: the system's preferred generator (bcrypt), at most 256 bytes a call as on POSIX. */
static inline int getentropy(void *buffer, size_t length) {
    if (length > 256) { errno = EIO; return -1; }
    if (BCryptGenRandom(NULL, (PUCHAR)buffer, (ULONG)length, BCRYPT_USE_SYSTEM_PREFERRED_RNG) != 0) { errno = EIO; return -1; }
    return 0;
}

/* signal.h kill: signal 0 checks that PID exists; any other signal ends it (Windows has no signals to deliver), with
 * exit code 128+signal as a POSIX shell reports a signalled child. */
static inline int kill(int pid, int signal) {
    HANDLE process = OpenProcess(signal ? PROCESS_TERMINATE : PROCESS_QUERY_LIMITED_INFORMATION, FALSE, (DWORD)pid);
    if (!process) { errno = GetLastError() == ERROR_ACCESS_DENIED ? EPERM : ESRCH; return -1; }
    BOOL done = signal ? TerminateProcess(process, 128 + (UINT)signal) : TRUE;
    CloseHandle(process);
    if (!done) { errno = EPERM; return -1; }
    return 0;
}

/* dlfcn.h: a null path is the program itself, whose exports GetProcAddress searches (not every loaded module, as
 * POSIX's global namespace). A DLL that lists imports from the program (gizlang_unit_import_*, tools/cli/functions.giz
 * windowsImports) gets them bound at load from the program's exports, as an ELF unit binds to its host. */
#define RTLD_LAZY 1
#define RTLD_NOW 2
#define RTLD_LOCAL 0
#define RTLD_GLOBAL 0x100
#define RTLD_DEFAULT NULL
void *gizlang_win32_dlopen(const char *path, int flags);
/* poll.h: WSAPoll on sockets; no descriptors and a timeout is a sleep (live.c, the VM's timers). */
int poll(struct pollfd *fds, unsigned long count, int timeout);
#ifndef SIGKILL
#define SIGKILL 9
#endif
static inline void *gizlang_win32_dlsym(void *library, const char *name) {
    return (void *)GetProcAddress(library ? (HMODULE)library : gizlang_win32_runtime(), name);
}
static inline int dlclose(void *library) { return library == (void *)gizlang_win32_runtime() || FreeLibrary((HMODULE)library) ? 0 : -1; }
char *gizlang_win32_dlerror(void);

/* spawn.h: the subset the runtime uses (functions.c): standard input and output from descriptors, PATH
 * searched, the child given exactly its three standard handles. waitpid takes the pid of a child posix_spawnp made. */
/* `opened`: the descriptors an open action made here, closed with the actions. */
typedef struct { int standard[3]; int opened[3]; } posix_spawn_file_actions_t;
typedef int posix_spawnattr_t;
static inline int posix_spawn_file_actions_init(posix_spawn_file_actions_t *actions) {
    for (int i = 0; i < 3; i++) actions->standard[i] = actions->opened[i] = -1;
    return 0;
}
static inline int posix_spawn_file_actions_destroy(posix_spawn_file_actions_t *actions) {
    for (int i = 0; i < 3; i++) if (actions->opened[i] >= 0) close(actions->opened[i]);
    return 0;
}
static inline int posix_spawn_file_actions_adddup2(posix_spawn_file_actions_t *actions, int fd, int to) {
    if (to < 0 || to > 2) return EINVAL;
    actions->standard[to] = fd; return 0;
}
/* The child inherits no other handle, so a close action has nothing to do. */
static inline int posix_spawn_file_actions_addclose(posix_spawn_file_actions_t *actions, int fd) { (void)actions; (void)fd; return 0; }
/* A standard handle from a file, opened here: Windows has no /dev/null, its NUL device is the same. */
static inline int posix_spawn_file_actions_addopen(posix_spawn_file_actions_t *actions, int fd, const char *path, int flags, int mode) {
    if (fd < 0 || fd > 2) return EINVAL;
    const int opened = open(path[0] == '/' && !strcmp(path, "/dev/null") ? "NUL" : path, flags, mode);
    if (opened < 0) return errno;
    if (actions->opened[fd] >= 0) close(actions->opened[fd]);
    actions->standard[fd] = actions->opened[fd] = opened; return 0;
}
int posix_spawnp(pid_t *pid, const char *file, const posix_spawn_file_actions_t *actions, const posix_spawnattr_t *attributes, char *const argv[], char *const environment[]);
/* sys/wait.h: the exit code; a code over 255 (an NTSTATUS) is kept whole. */
#define WIFEXITED(status) 1
#define WEXITSTATUS(status) ((status) & 0xff)
#define WIFSIGNALED(status) 0
#define WTERMSIG(status) 0
pid_t waitpid(pid_t pid, int *status, int options);

/* The calling thread's stack: [low, high) of its reservation. */
static inline int gizlang_win32_stack(void **low, size_t *size) {
    ULONG_PTR bottom, top; GetCurrentThreadStackLimits(&bottom, &top);
    *low = (void *)bottom; *size = (size_t)(top - bottom); return 1;
}
#endif
#endif
