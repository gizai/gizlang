// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

/* A process isolated from the machine: a process per tenant.
 * A program started with GIZLANG_ISOLATE=1 in its environment (gizlang/system
 * SpawnOptions.isolated) confines itself before any of its code runs, while
 * it still has one thread (gizlang_run_main):
 *
 * - new user, mount, network, IPC, UTS and cgroup namespaces, its user
 *   mapped to itself, so it is no one outside and owns nothing there;
 * - a PID namespace (below), so no process outside is in reach;
 * - its working directory as the whole filesystem (pivot_root), so no other
 *   file, device or /proc is visible; libraries are already loaded;
 * - a network namespace whose one interface is its own loopback: only
 *   descriptors it inherited (its pipes, a handed listener) and unix sockets
 *   in its folder reach anything outside;
 * - no capabilities, no_new_privs, and a seccomp filter refusing the calls
 *   that change namespaces, mounts or credentials, load kernel code, trace
 *   other processes, or reach kernel interfaces with a history of escapes
 *   (bpf, perf, userfaultfd, keyrings, io_uring);
 * - no new machine code: executable mappings come only from files, files are
 *   executable only in its code folder (gizlang_isolate's CODE, read-only
 *   inside: a live host's generations, written by its builder outside), and
 *   anonymous executable memory, mprotect to executable and memfd are refused.
 *
 * If any step fails the process exits with status 71 and runs nothing: it
 * never continues unconfined. Not reviewed independently yet (RUNTIME.md). */
#define _GNU_SOURCE
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <errno.h>
#include <pthread.h>
#include <stdint.h>
#include "memory.h"
#include <unistd.h>  /* _exit; mingw has it too */

#if defined(__linux__)
#include <sched.h>
#include <time.h>
#include <fcntl.h>
#include <dirent.h>
#include <stddef.h>
#include <sys/mount.h>
#include <sys/stat.h>
#include <sys/xattr.h>
#include <sys/mman.h>
#include <sys/prctl.h>
#include <sys/wait.h>
#include <sys/socket.h>
#include <sys/ioctl.h>
#include <net/if.h>
#include <signal.h>
#include <sys/syscall.h>
#include <linux/audit.h>
#include <linux/filter.h>
#include <linux/seccomp.h>
#include <linux/capability.h>
#include "replay.h"

static int write_file(const char *path, const char *text) {
    int fd = open(path, O_WRONLY | O_CLOEXEC);
    if (fd < 0) return -1;
    ssize_t n = write(fd, text, strlen(text));
    close(fd);
    return n == (ssize_t)strlen(text) ? 0 : -1;
}

#if defined(__x86_64__)
#define ISOLATE_ARCH AUDIT_ARCH_X86_64
#elif defined(__aarch64__)
#define ISOLATE_ARCH AUDIT_ARCH_AARCH64
#elif defined(__riscv) && (__riscv_xlen == 64)
#ifndef AUDIT_ARCH_RISCV64
#define AUDIT_ARCH_RISCV64 0xC00000F3U
#endif
#define ISOLATE_ARCH AUDIT_ARCH_RISCV64
#endif

/* Refused with EPERM; another architecture's calls kill the process. A call newer than glibc 2.27, which a release
 * builds against, has no SYS_ name there and takes the kernel's __NR_ one. */
static const long refused[] = {
    SYS_mount, SYS_umount2, SYS_pivot_root, SYS_unshare, SYS_setns, SYS_chroot,
    SYS_ptrace, SYS_process_vm_readv, SYS_process_vm_writev,
    SYS_kexec_load, SYS_kexec_file_load, SYS_init_module, SYS_finit_module, SYS_delete_module,
    SYS_bpf, SYS_perf_event_open, SYS_userfaultfd, SYS_keyctl, SYS_add_key, SYS_request_key,
    SYS_open_by_handle_at, SYS_name_to_handle_at, SYS_reboot, SYS_swapon, SYS_swapoff, SYS_acct,
    SYS_setuid, SYS_setgid, SYS_setreuid, SYS_setregid, SYS_setresuid, SYS_setresgid,
    SYS_setgroups, SYS_capset, __NR_io_uring_setup, __NR_io_uring_enter, __NR_io_uring_register,
    __NR_fsopen, __NR_fsmount, __NR_move_mount, __NR_open_tree, __NR_mount_setattr, SYS_memfd_create, SYS_pkey_mprotect,
};

/* TENANT adds the rules of an isolated tenant: sockets other than unix and IPv4, and new machine code, are refused. A
 * confined process (gizlang_confine_if_asked) keeps both: a renderer reaches the network and may compile code. OFFLINE
 * (a confined process asked for no network) refuses IPv4 and IPv6 sockets. */
static int filter(int tenant, int offline) {
#ifndef ISOLATE_ARCH
    (void)tenant; (void)offline;
    return -1;
#else
    enum { COUNT = sizeof(refused) / sizeof(refused[0]) };
    /* arch check, load nr, per call: jeq -> EPERM; clone with namespace
     * flags -> EPERM; allow. */
    struct sock_filter program[64 + 2 * COUNT];
    int n = 0;
    program[n++] = (struct sock_filter)BPF_STMT(BPF_LD | BPF_W | BPF_ABS, offsetof(struct seccomp_data, arch));
    program[n++] = (struct sock_filter)BPF_JUMP(BPF_JMP | BPF_JEQ | BPF_K, ISOLATE_ARCH, 1, 0);
    program[n++] = (struct sock_filter)BPF_STMT(BPF_RET | BPF_K, SECCOMP_RET_KILL_PROCESS);
    program[n++] = (struct sock_filter)BPF_STMT(BPF_LD | BPF_W | BPF_ABS, offsetof(struct seccomp_data, nr));
#if defined(__x86_64__)
    /* x32 shares the audit architecture but uses different syscall numbers. */
    program[n++] = (struct sock_filter)BPF_JUMP(BPF_JMP | BPF_JSET | BPF_K, 0x40000000, 0, 1);
    program[n++] = (struct sock_filter)BPF_STMT(BPF_RET | BPF_K, SECCOMP_RET_ERRNO | EPERM);
#endif
    for (int i = 0; i < COUNT; i++) {
        program[n++] = (struct sock_filter)BPF_JUMP(BPF_JMP | BPF_JEQ | BPF_K, (unsigned)refused[i], 0, 1);
        program[n++] = (struct sock_filter)BPF_STMT(BPF_RET | BPF_K, SECCOMP_RET_ERRNO | (EPERM & SECCOMP_RET_DATA));
    }
    if (offline && !tenant) {
        /* socket(AF_INET or AF_INET6, ...) fails with EACCES; every other family, and every other call, goes on. */
        program[n++] = (struct sock_filter)BPF_JUMP(BPF_JMP | BPF_JEQ | BPF_K, SYS_socket, 0, 5);
        program[n++] = (struct sock_filter)BPF_STMT(BPF_LD | BPF_W | BPF_ABS, offsetof(struct seccomp_data, args[0]));
        program[n++] = (struct sock_filter)BPF_JUMP(BPF_JMP | BPF_JEQ | BPF_K, AF_INET, 2, 0);
        program[n++] = (struct sock_filter)BPF_JUMP(BPF_JMP | BPF_JEQ | BPF_K, AF_INET6, 1, 0);
        program[n++] = (struct sock_filter)BPF_STMT(BPF_RET | BPF_K, SECCOMP_RET_ALLOW);
        program[n++] = (struct sock_filter)BPF_STMT(BPF_RET | BPF_K, SECCOMP_RET_ERRNO | (EACCES & SECCOMP_RET_DATA));
    }
    /* Only pathname unix sockets can add a capability after confinement.
     * Handed TCP listeners and their accepted sockets need no socket call. IPv4
     * sockets reach only the loopback of its own network namespace
     * (loopback_up), where an in-process GizDB's loops talk. */
    if (tenant) {
    program[n++] = (struct sock_filter)BPF_JUMP(BPF_JMP | BPF_JEQ | BPF_K, SYS_socket, 1, 0);
    program[n++] = (struct sock_filter)BPF_JUMP(BPF_JMP | BPF_JEQ | BPF_K, SYS_socketpair, 0, 5);
    program[n++] = (struct sock_filter)BPF_STMT(BPF_LD | BPF_W | BPF_ABS, offsetof(struct seccomp_data, args[0]));
    program[n++] = (struct sock_filter)BPF_JUMP(BPF_JMP | BPF_JEQ | BPF_K, AF_UNIX, 2, 0);
    program[n++] = (struct sock_filter)BPF_JUMP(BPF_JMP | BPF_JEQ | BPF_K, AF_INET, 1, 0);
    program[n++] = (struct sock_filter)BPF_STMT(BPF_RET | BPF_K, SECCOMP_RET_ERRNO | EPERM);
    program[n++] = (struct sock_filter)BPF_STMT(BPF_RET | BPF_K, SECCOMP_RET_ALLOW);
    /* New machine code: mprotect to executable, and executable memory not
     * backed by a file, are refused (files are executable only in CODE). */
    program[n++] = (struct sock_filter)BPF_JUMP(BPF_JMP | BPF_JEQ | BPF_K, SYS_mprotect, 0, 4);
    program[n++] = (struct sock_filter)BPF_STMT(BPF_LD | BPF_W | BPF_ABS, offsetof(struct seccomp_data, args[2]));
    program[n++] = (struct sock_filter)BPF_JUMP(BPF_JMP | BPF_JSET | BPF_K, PROT_EXEC, 0, 1);
    program[n++] = (struct sock_filter)BPF_STMT(BPF_RET | BPF_K, SECCOMP_RET_ERRNO | (EPERM & SECCOMP_RET_DATA));
    program[n++] = (struct sock_filter)BPF_STMT(BPF_RET | BPF_K, SECCOMP_RET_ALLOW);
    program[n++] = (struct sock_filter)BPF_JUMP(BPF_JMP | BPF_JEQ | BPF_K, SYS_mmap, 0, 6);
    program[n++] = (struct sock_filter)BPF_STMT(BPF_LD | BPF_W | BPF_ABS, offsetof(struct seccomp_data, args[2]));
    program[n++] = (struct sock_filter)BPF_JUMP(BPF_JMP | BPF_JSET | BPF_K, PROT_EXEC, 0, 3);
    program[n++] = (struct sock_filter)BPF_STMT(BPF_LD | BPF_W | BPF_ABS, offsetof(struct seccomp_data, args[3]));
    program[n++] = (struct sock_filter)BPF_JUMP(BPF_JMP | BPF_JSET | BPF_K, MAP_ANONYMOUS, 0, 1);
    program[n++] = (struct sock_filter)BPF_STMT(BPF_RET | BPF_K, SECCOMP_RET_ERRNO | (EPERM & SECCOMP_RET_DATA));
    program[n++] = (struct sock_filter)BPF_STMT(BPF_RET | BPF_K, SECCOMP_RET_ALLOW);
    }
    /* clone3 is not available, so threads come from clone (glibc falls back
     * on ENOSYS), whose flags in arg 0 the filter can see: threads are
     * allowed, new namespaces are not. */
    program[n++] = (struct sock_filter)BPF_JUMP(BPF_JMP | BPF_JEQ | BPF_K, __NR_clone3, 0, 1);
    program[n++] = (struct sock_filter)BPF_STMT(BPF_RET | BPF_K, SECCOMP_RET_ERRNO | (ENOSYS & SECCOMP_RET_DATA));
    program[n++] = (struct sock_filter)BPF_JUMP(BPF_JMP | BPF_JEQ | BPF_K, SYS_clone, 0, 3);
    program[n++] = (struct sock_filter)BPF_STMT(BPF_LD | BPF_W | BPF_ABS, offsetof(struct seccomp_data, args[0]));
    program[n++] = (struct sock_filter)BPF_JUMP(BPF_JMP | BPF_JSET | BPF_K,
        CLONE_NEWNS | CLONE_NEWUSER | CLONE_NEWPID | CLONE_NEWNET | CLONE_NEWIPC | CLONE_NEWUTS | CLONE_NEWCGROUP, 0, 1);
    program[n++] = (struct sock_filter)BPF_STMT(BPF_RET | BPF_K, SECCOMP_RET_ERRNO | (EPERM & SECCOMP_RET_DATA));
    program[n++] = (struct sock_filter)BPF_STMT(BPF_RET | BPF_K, SECCOMP_RET_ALLOW);
    struct sock_fprog fprog = { (unsigned short)n, program };
    if (prctl(PR_SET_NO_NEW_PRIVS, 1, 0, 0, 0)) return -1;
    return (int)syscall(SYS_seccomp, SECCOMP_SET_MODE_FILTER, 0, &fprog);
#endif
}

/* A PID namespace of its own: every app runs as the same user, so without
 * one an app could signal another app or the platform (kill(pid, 0) of a
 * process outside succeeded). The process the spawner started stays outside
 * and waits; inside, a small init (PID 1, which reaps what the program leaves
 * and ignores signals it has no handler for) runs the program as PID 2. Both
 * relay SIGTERM, SIGINT, SIGHUP, SIGQUIT, SIGUSR1 and SIGUSR2 to the program,
 * end with its status (128 + signal when one ended it), and the program and
 * init die with their parent (PR_SET_PDEATHSIG). */
static pid_t relayed;
static void relay(int sig) { if (relayed > 0) kill(relayed, sig); }
static void relay_to(pid_t pid) {
    static const int signals[] = { SIGTERM, SIGINT, SIGHUP, SIGQUIT, SIGUSR1, SIGUSR2 };
    struct sigaction action; memset(&action, 0, sizeof(action)); action.sa_handler = relay;
    relayed = pid;
    for (unsigned i = 0; i < sizeof(signals) / sizeof(signals[0]); i++) sigaction(signals[i], &action, NULL);
}
static int status_of(int state) { return WIFEXITED(state) ? WEXITSTATUS(state) : 128 + WTERMSIG(state); }
static int separate(void) {
    pid_t init = fork();
    if (init < 0) return -1;
    if (init > 0) {
        relay_to(init);
        int state;
        while (waitpid(init, &state, 0) < 0) if (errno != EINTR) _exit(70);
        _exit(status_of(state));
    }
    /* Linux only (PID namespaces): the kernel parent-death signal ends init and the program with their parent.
     * Note: init is PID 1 in the new PID namespace so its getppid() is always 0; program is in init's namespace
     * so checking getppid() != init_pid closes the fork-to-prctl race for program. */
    prctl(PR_SET_PDEATHSIG, SIGKILL);
    pid_t init_pid = getpid();
    pid_t program = fork();
    if (program < 0) _exit(71);
    if (program == 0) {
        prctl(PR_SET_PDEATHSIG, SIGKILL);
        if (getppid() != init_pid) _exit(0);
        return 0;
    }
    relay_to(program);
    for (;;) {
        int state; pid_t done = wait(&state);
        if (done == program) _exit(status_of(state));
        if (done < 0 && errno != EINTR) _exit(70);
    }
}
/* A pivot does not revoke an open file or socket. Retain only explicit
 * capabilities: stdio, handed resource grants, and the live builder's two pipes. */
static int descriptors(int input, int output) {
    gizlang_replay_confined();
    const char *text = getenv("GIZLANG_HANDED");
    char *end; long handed = text ? strtol(text, &end, 10) : 0;
    if (text && (!*text || *end || handed < 0 || handed > 16)) { errno = EINVAL; return -1; }
    for (int fd = 3; fd < 3 + handed; fd++) {
        struct stat info;
        if (fstat(fd,&info)<0 || S_ISDIR(info.st_mode)) { errno = EINVAL; return -1; }
    }
    DIR *folder = opendir("/proc/self/fd");
    if (!folder) return -1;
    struct dirent *entry;
    while ((entry = readdir(folder))) {
        char *tail; long fd = strtol(entry->d_name, &tail, 10);
        if (*tail || fd < 3 || fd < 3 + handed || fd == input || fd == output || fd == dirfd(folder)) continue;
        close((int)fd);
    }
    closedir(folder);
    return 0;
}
/* Its loopback comes up, alone in its network namespace, which routes no address outside: without it an in-process
 * GizDB, whose loops talk over 127.0.0.1, does not start in a hosted app. */
static int loopback_up(void) {
    int fd = socket(AF_INET, SOCK_DGRAM | SOCK_CLOEXEC, 0);
    if (fd < 0) return -1;
    struct ifreq request;
    memset(&request, 0, sizeof(request));
    strncpy(request.ifr_name, "lo", IFNAMSIZ - 1);
    int r = ioctl(fd, SIOCGIFFLAGS, &request);
    if (r == 0) { request.ifr_flags |= IFF_UP; r = ioctl(fd, SIOCSIFFLAGS, &request); }
    close(fd);
    return r;
}
static int confine(const char *code, int input, int output) {
    uid_t uid = getuid(); gid_t gid = getgid();
    char map[64];
    if (descriptors(input, output)) return -1;
    if (unshare(CLONE_NEWUSER | CLONE_NEWNS | CLONE_NEWNET | CLONE_NEWIPC | CLONE_NEWUTS | CLONE_NEWCGROUP | CLONE_NEWPID)) return -1;
    if (write_file("/proc/self/setgroups", "deny")) return -1;
    snprintf(map, sizeof(map), "%u %u 1\n", (unsigned)uid, (unsigned)uid);
    if (write_file("/proc/self/uid_map", map)) return -1;
    snprintf(map, sizeof(map), "%u %u 1\n", (unsigned)gid, (unsigned)gid);
    if (write_file("/proc/self/gid_map", map)) return -1;
    if (loopback_up()) return -1;
    /* The working directory becomes "/": a bind mount of itself, pivoted to,
     * and the old root detached (pivot_root(2): new and put_old the same). */
    if (mount(NULL, "/", NULL, MS_REC | MS_PRIVATE, NULL)) return -1;
    char here[4096];
    if (!getcwd(here, sizeof(here))) return -1;
    /* Do not import submounts (a proc/device/host bind under an app folder). */
    if (mount(here, here, NULL, MS_BIND, NULL) || chdir(here)) return -1;
    if (mount(NULL, here, NULL, MS_REMOUNT | MS_BIND | MS_NOSUID | MS_NODEV | MS_NOEXEC, NULL)) return -1;
    if (code) {
        /* CODE, inside the folder: a real directory (never a symlink), executable, and read-only from inside. */
        char path[8200];
        struct stat st;
        snprintf(path, sizeof(path), "%s/%s", here, code);
        if (lstat(path, &st) || !S_ISDIR(st.st_mode)) { errno = ENOTDIR; return -1; }
        if (mount(path, path, NULL, MS_BIND, NULL)) return -1;
        if (mount(NULL, path, NULL, MS_REMOUNT | MS_BIND | MS_RDONLY | MS_NOSUID | MS_NODEV, NULL)) return -1;
    }
    /* Its temporary files (System.temporaryDir: an in-process GizDB's pending
     * pages) stay in the folder, on its disk and quota: no /tmp is inside, and
     * without this every hosted app's store failed to start (QA 2026-10-16). */
    if (mkdir(".tmp", 0700) && errno != EEXIST) return -1;
    if (syscall(SYS_pivot_root, ".", ".")) return -1;
    if (umount2(".", MNT_DETACH)) return -1;
    if (chdir("/")) return -1;
    if (setenv("TMPDIR", "/.tmp", 1)) return -1;
    /* The namespace's capabilities, which the steps above used, go. */
    struct __user_cap_header_struct header = { _LINUX_CAPABILITY_VERSION_3, 0 };
    struct __user_cap_data_struct none[2] = {{0}};
    if (syscall(SYS_capset, &header, none)) return -1;
    if (filter(1, 0)) return -1;
    return separate();
}
#endif

/* CODE: a folder under the working directory whose files may be executed
 * (NULL: none). */
void gizlang_isolate_if_asked(const char *code, int input, int output) {
    const char *asked = getenv("GIZLANG_ISOLATE");
    if (!asked || strcmp(asked, "1")) return;
#if defined(__linux__)
    /* Only a folder below the working directory: an absolute or upward CODE would make outside files executable. */
    if (code && (!code[0] || code[0] == '/' || strchr(code, '/') || strstr(code, ".."))) { fprintf(stderr, "gizlang: the isolated code folder must be a name under the working directory\n"); exit(71); }
    if (confine(code, input, output) == 0) { unsetenv("GIZLANG_ISOLATE"); unsetenv("GIZLANG_ISOLATE_CODE"); return; }
    fprintf(stderr, "gizlang: cannot isolate this process: %s\n", strerror(errno));
#else
    (void)code;
    (void)input; (void)output;
    fprintf(stderr, "gizlang: cannot isolate this process: only Linux can\n");
#endif
    exit(71);
}

/* A confined process: a program that runs untrusted content, such as a browser's renderer or the commands an agent
 * runs for a person. It is started with GIZLANG_CONFINE_READ and GIZLANG_CONFINE_WRITE, each a list of paths separated
 * by ':' (';' on Windows), and GIZLANG_CONFINE_NETWORK=0 when it may not reach the network, and confines itself before
 * any of its code runs; what it starts is confined the same way:
 *
 * - Linux: files (Landlock, where the kernel has it): only below the READ paths, read and executed, and below the WRITE
 *   paths, also written, made, removed and controlled (ioctl). Nothing else, such as the user's home, is reached. A
 *   path that does not exist is skipped. A kernel without Landlock (before Linux 5.13, and GizOS) leaves files as they
 *   were. no_new_privs, and the seccomp filter of an isolated tenant without its socket and machine-code rules: no
 *   tracing or reading another process, no namespaces or mounts, no bpf, perf, userfaultfd, keyrings or io_uring; and,
 *   offline, no IPv4 or IPv6 socket;
 * - macOS: a sandbox profile (sandbox_init): files are written only below the WRITE paths, the temporary folders and
 *   the terminal devices; offline, no IP connection is made or taken. Files are read everywhere;
 * - Windows: the process starts itself again at Low integrity and ends with its status, so it writes only where Low
 *   may: each WRITE folder is labeled Low first (inherited by what is below it). Files are read everywhere, and the
 *   network stays.
 *
 * A child that a Gizlang program starts with these variables, whatever its program, is confined before its program
 * starts: the start goes through this executable first (io.c gizlang_io_spawn; process.c exec_child on Linux and
 * macOS, confined_child below on Windows), which confines itself and then becomes, or starts, the program. If it cannot
 * be confined, or the program does not start, it exits with status 71 or 127 and runs nothing. */
#if defined(__linux__)
#define LANDLOCK_EXECUTE (1ull << 0)
#define LANDLOCK_WRITE_FILE (1ull << 1)
#define LANDLOCK_READ_FILE (1ull << 2)
#define LANDLOCK_READ_DIR (1ull << 3)
#define LANDLOCK_REFER (1ull << 13)
#define LANDLOCK_TRUNCATE (1ull << 14)
#define LANDLOCK_IOCTL_DEV (1ull << 15)
/* The rights a regular file (not a folder) takes: the others are of folders, and add_rule refuses them on a file. */
#define LANDLOCK_FILE_RIGHTS (LANDLOCK_EXECUTE | LANDLOCK_WRITE_FILE | LANDLOCK_READ_FILE | LANDLOCK_TRUNCATE | LANDLOCK_IOCTL_DEV)
struct landlock_beneath { uint64_t allowed; int32_t parent; } __attribute__((packed));
/* Each path of LIST (':'-separated) granted RIGHTS of HANDLED in RULESET. */
static int landlock_paths(int ruleset, const char *list, uint64_t rights, uint64_t handled) {
    char path[4096];
    for (const char *at = list; at && *at;) {
        const char *end = strchr(at, ':'); size_t length = end ? (size_t)(end - at) : strlen(at);
        if (length > 0 && length < sizeof(path)) {
            memcpy(path, at, length); path[length] = 0;
            int fd = open(path, O_PATH | O_CLOEXEC);
            if (fd >= 0) {
                struct stat info;
                uint64_t allowed = rights & handled;
                if (fstat(fd, &info) == 0 && !S_ISDIR(info.st_mode)) allowed &= LANDLOCK_FILE_RIGHTS;
                struct landlock_beneath rule = { allowed, fd };
                long done = syscall(445 /* landlock_add_rule */, ruleset, 1 /* PATH_BENEATH */, &rule, 0);
                close(fd);
                if (done) return -1;
            } else if (errno != ENOENT && errno != ENOTDIR && errno != EACCES) return -1;
        }
        at = end ? end + 1 : NULL;
    }
    return 0;
}
/* 0 when files are confined, 1 when the kernel has no Landlock, -1 with errno on a failure. */
static int landlock(const char *reads, const char *writes) {
    long abi = syscall(444 /* landlock_create_ruleset */, NULL, 0, 1 /* VERSION */);
    if (abi < 0) return errno == ENOSYS || errno == EOPNOTSUPP ? 1 : -1;
    uint64_t handled = (1ull << 13) - 1;
    if (abi >= 2) handled |= LANDLOCK_REFER;
    if (abi >= 3) handled |= LANDLOCK_TRUNCATE;
    if (abi >= 5) handled |= LANDLOCK_IOCTL_DEV;
    uint64_t attr = handled;
    int ruleset = (int)syscall(444, &attr, sizeof(attr), 0);
    if (ruleset < 0) return -1;
    int failed = landlock_paths(ruleset, reads, LANDLOCK_EXECUTE | LANDLOCK_READ_FILE | LANDLOCK_READ_DIR, handled)
        || landlock_paths(ruleset, writes, handled, handled)
        || prctl(PR_SET_NO_NEW_PRIVS, 1, 0, 0, 0)
        || syscall(446 /* landlock_restrict_self */, ruleset, 0);
    int saved = errno; close(ruleset); errno = saved;
    return failed ? -1 : 0;
}
#endif
/* GIZLANG_REFUSE_CALLS=NAME[:ERRNO],...: the kernel refuses each named system call of this process and its children
 * with ERRNO (12, ENOMEM, when not given), so a test walks the path of a refusal that otherwise comes only under load:
 * a thread's io_uring ring was refused only when six test programs ran at once, and the path after it ended the
 * server. NAME is one of refusable[] or a call's number. The filter is the kernel's: it sees every call, whoever
 * makes it, and a program without the variable pays nothing. A name it does not know ends the program (status 71). */
void gizlang_refuse_calls_if_asked(void) {
    const char *asked = getenv("GIZLANG_REFUSE_CALLS");
    if (!asked || !*asked) return;
#if defined(__linux__) && defined(ISOLATE_ARCH)
    static const struct { const char *name; long number; } refusable[] = {
        {"io_uring_setup", 425}, {"clone3", 435}, {"openat", SYS_openat}, {"socket", SYS_socket}, {"connect", SYS_connect},
        {"accept4", SYS_accept4}, {"mmap", SYS_mmap}, {"epoll_create1", SYS_epoll_create1}, {"eventfd2", SYS_eventfd2},
        {"pipe2", SYS_pipe2}, {"memfd_create", SYS_memfd_create}, {"fsync", SYS_fsync}, {"fdatasync", SYS_fdatasync},
        {"ftruncate", SYS_ftruncate}, {"fallocate", SYS_fallocate}, {"clone", SYS_clone},
    };
    struct sock_filter program[4 + 2 * 32 + 1]; int n = 0;
    program[n++] = (struct sock_filter)BPF_STMT(BPF_LD | BPF_W | BPF_ABS, offsetof(struct seccomp_data, arch));
    program[n++] = (struct sock_filter)BPF_JUMP(BPF_JMP | BPF_JEQ | BPF_K, ISOLATE_ARCH, 1, 0);
    program[n++] = (struct sock_filter)BPF_STMT(BPF_RET | BPF_K, SECCOMP_RET_ALLOW);
    program[n++] = (struct sock_filter)BPF_STMT(BPF_LD | BPF_W | BPF_ABS, offsetof(struct seccomp_data, nr));
    int count = 0;
    const char *at = asked;
    for (; *at && count < 32; count++) {
        size_t size = strcspn(at, ":,"); long number = -1; long error = ENOMEM;
        if (size && at[0] >= '0' && at[0] <= '9') number = strtol(at, NULL, 10);
        for (unsigned i = 0; number < 0 && i < sizeof(refusable) / sizeof(refusable[0]); i++)
            if (strlen(refusable[i].name) == size && !strncmp(refusable[i].name, at, size)) number = refusable[i].number;
        at += size;
        if (*at == ':') { error = strtol(at + 1, NULL, 10); at += 1 + strcspn(at + 1, ","); }
        if (number < 0 || error <= 0 || error > 4095 || (*at && *at != ',')) {
            fprintf(stderr, "gizlang: GIZLANG_REFUSE_CALLS=%s names a system call or an error number this runtime does not know\n", asked);
            _exit(71);
        }
        if (*at == ',') at++;
        program[n++] = (struct sock_filter)BPF_JUMP(BPF_JMP | BPF_JEQ | BPF_K, (unsigned)number, 0, 1);
        program[n++] = (struct sock_filter)BPF_STMT(BPF_RET | BPF_K, SECCOMP_RET_ERRNO | ((unsigned)error & SECCOMP_RET_DATA));
    }
    if (*at) {
        fprintf(stderr, "gizlang: GIZLANG_REFUSE_CALLS=%s names more than 32 system calls\n", asked);
        _exit(71);
    }
    program[n++] = (struct sock_filter)BPF_STMT(BPF_RET | BPF_K, SECCOMP_RET_ALLOW);
    struct sock_fprog fprog = { (unsigned short)n, program };
    if (!prctl(PR_SET_NO_NEW_PRIVS, 1, 0, 0, 0) && !syscall(SYS_seccomp, SECCOMP_SET_MODE_FILTER, 0, &fprog)) return;
#endif
    fprintf(stderr, "gizlang: GIZLANG_REFUSE_CALLS: this system cannot refuse calls\n");
    _exit(71);
}
#if defined(__APPLE__)
/* libsandbox, part of libSystem. Apple marks sandbox_init deprecated, but it is the one call that confines a process
 * without an entitlement. */
#include <sandbox.h>
/* PATH as an SBPL string literal, appended to OUT (of SIZE): quotes and backslashes escaped. 0, or -1 when it does not fit. */
static int sbpl_quoted(char *out, size_t size, const char *path, size_t length) {
    size_t at = strlen(out);
    if (at + 2 * length + 3 >= size) return -1;
    out[at++] = '"';
    for (size_t i = 0; i < length; i++) {
        if (path[i] == '"' || path[i] == '\\') out[at++] = '\\';
        out[at++] = path[i];
    }
    out[at++] = '"'; out[at] = 0;
    return 0;
}
static int sandboxed(const char *writes, int offline) {
    static char profile[65536];
    snprintf(profile, sizeof(profile), "(version 1)(allow default)(deny file-write*)(allow file-write* "
        "(subpath \"/private/tmp\") (subpath \"/private/var/folders\") (literal \"/dev/null\") (literal \"/dev/zero\") "
        "(literal \"/dev/tty\") (regex #\"^/dev/ttys[0-9]+$\") (literal \"/dev/dtracehelper\")");
    for (const char *at = writes; at && *at;) {
        const char *end = strchr(at, ':'); size_t length = end ? (size_t)(end - at) : strlen(at);
        if (length > 0) {
            if (strlen(profile) + 12 >= sizeof(profile) - 2) return -1;
            strcat(profile, " (subpath ");
            if (sbpl_quoted(profile, sizeof(profile) - 3, at, length)) return -1;
            strcat(profile, ")");
        }
        at = end ? end + 1 : NULL;
    }
    if (strlen(profile) + 1 >= sizeof(profile)) return -1;
    strcat(profile, ")");
    if (offline) {
        if (strlen(profile) + 68 >= sizeof(profile)) return -1;
        strcat(profile, "(deny network-outbound (remote ip))(deny network-inbound (local ip))");
    }
    char *error = NULL;
#pragma clang diagnostic push
#pragma clang diagnostic ignored "-Wdeprecated-declarations"
    int failed = sandbox_init(profile, 0, &error);
    if (error) sandbox_free_error(error);
#pragma clang diagnostic pop
    return failed ? -1 : 0;
}
#endif
#if defined(_WIN32)
#include <windows.h>
#include <sddl.h>
#include <aclapi.h>
/* Each of PATHS (';'-separated) labeled as LABEL says, inherited below each folder: L"S:(ML;OICI;NW;;;LW)" labels it
 * Low, so a process at Low integrity may write there; L"S:" takes the label away (Medium again). */
static int labeled(const char *paths, const wchar_t *label) {
    PSECURITY_DESCRIPTOR descriptor = NULL;
    if (!ConvertStringSecurityDescriptorToSecurityDescriptorW(label, SDDL_REVISION_1, &descriptor, NULL)) return -1;
    PACL sacl = NULL; BOOL present = FALSE, defaulted = FALSE;
    int failed = !GetSecurityDescriptorSacl(descriptor, &present, &sacl, &defaulted);
    for (const char *at = paths; !failed && at && *at;) {
        const char *end = strchr(at, ';'); size_t length = end ? (size_t)(end - at) : strlen(at);
        if (length > 0 && length < 4096) {
            wchar_t wide[4096];
            int n = MultiByteToWideChar(CP_UTF8, 0, at, (int)length, wide, 4095);
            if (n > 0) {
                wide[n] = 0;
                for (int i = 0; i < n; i++) if (wide[i] == L'/') wide[i] = L'\\';
                DWORD done = SetNamedSecurityInfoW(wide, SE_FILE_OBJECT, LABEL_SECURITY_INFORMATION, NULL, NULL, NULL, sacl);
                if (done != ERROR_SUCCESS && done != ERROR_FILE_NOT_FOUND && done != ERROR_PATH_NOT_FOUND) failed = 1;
            }
        }
        at = end ? end + 1 : NULL;
    }
    LocalFree(descriptor);
    return failed ? -1 : 0;
}
/* LINE at Low integrity, with this program's streams and environment; its exit status, or -1 when it could not start. */
static int run_low(const wchar_t *command) {
    HANDLE token = NULL, low = NULL;
    if (!OpenProcessToken(GetCurrentProcess(), TOKEN_DUPLICATE | TOKEN_QUERY | TOKEN_ASSIGN_PRIMARY | TOKEN_ADJUST_DEFAULT, &token)) return -1;
    BOOL duplicated = DuplicateTokenEx(token, 0, NULL, SecurityImpersonation, TokenPrimary, &low);
    CloseHandle(token);
    if (!duplicated) return -1;
    PSID sid = NULL;
    if (!ConvertStringSidToSidW(L"S-1-16-4096", &sid)) { CloseHandle(low); return -1; }
    TOKEN_MANDATORY_LABEL label; label.Label.Attributes = SE_GROUP_INTEGRITY; label.Label.Sid = sid;
    BOOL set = SetTokenInformation(low, TokenIntegrityLevel, &label, sizeof(label) + GetLengthSid(sid));
    LocalFree(sid);
    if (!set) { CloseHandle(low); return -1; }
    STARTUPINFOW start; memset(&start, 0, sizeof(start)); start.cb = sizeof(start);
    start.dwFlags = STARTF_USESTDHANDLES;
    start.hStdInput = GetStdHandle(STD_INPUT_HANDLE); start.hStdOutput = GetStdHandle(STD_OUTPUT_HANDLE);
    start.hStdError = GetStdHandle(STD_ERROR_HANDLE);
    PROCESS_INFORMATION made; memset(&made, 0, sizeof(made));
    wchar_t *line = _wcsdup(command);
    /* The command is in a job of its own that ends with this process: a step killed at its time limit ends it too. */
    HANDLE job = CreateJobObjectW(NULL, NULL);
    JOBOBJECT_EXTENDED_LIMIT_INFORMATION limits; memset(&limits, 0, sizeof(limits));
    limits.BasicLimitInformation.LimitFlags = JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE;
    if (!job || !SetInformationJobObject(job, JobObjectExtendedLimitInformation, &limits, sizeof(limits))) {
        if (job) CloseHandle(job);
        free(line); CloseHandle(low); return -1;
    }
    DWORD create_flags = CREATE_SUSPENDED | (GetConsoleWindow() == NULL ? CREATE_NO_WINDOW : 0u);
    BOOL started = line && CreateProcessAsUserW(low, NULL, line, NULL, NULL, TRUE, create_flags, NULL, NULL, &start, &made);
    free(line); CloseHandle(low);
    if (!started) { CloseHandle(job); return -1; }
    if (!AssignProcessToJobObject(job, made.hProcess)) {
        TerminateProcess(made.hProcess, 1); CloseHandle(made.hThread); CloseHandle(made.hProcess); CloseHandle(job); return -1;
    }
    ResumeThread(made.hThread);
    CloseHandle(made.hThread);
    WaitForSingleObject(made.hProcess, INFINITE);
    DWORD status = 1; GetExitCodeProcess(made.hProcess, &status); CloseHandle(made.hProcess); CloseHandle(job);
    return (int)status;
}
#endif
#if defined(_WIN32)
/* The command line after its first word, as the C runtime splits words. */
static const wchar_t *after_word(const wchar_t *line) {
    int quoted = 0;
    for (; *line && (quoted || (*line != L' ' && *line != L'\t')); line++) { if (*line == L'"') quoted = !quoted; }
    while (*line == L' ' || *line == L'\t') line++;
    return line;
}
/* PLACES (';'-separated) without a Low label: what the parent of a confined child that it killed does, as the child's
 * first step could not (io.c process_exited). 0, or -1. */
int gizlang_confine_release(const char *places) { return labeled(places, L"S:"); }
/* LINE at Low integrity, confined to the variables: READ (the places of the scope) without a label before and after it,
 * so no label that an earlier command left lets it write, and none stays; WRITE labeled Low while it runs. Its status;
 * on failure the program ends with 71. A command killed in the middle leaves its labels to the next one. */
static int confined_low(const char *reads, const char *writes, const wchar_t *line) {
    if (labeled(reads, L"S:") == 0 && labeled(writes, L"S:(ML;OICI;NW;;;LW)") == 0) {
        int status = run_low(line);
        int cleared_reads = labeled(reads, L"S:");
        int cleared_writes = labeled(writes, L"S:");
        if (status >= 0 && cleared_reads == 0 && cleared_writes == 0) return status;
        if (status >= 0) { fprintf(stderr, "gizlang: cannot take the Low label away again: Windows error %lu\n", (unsigned long)GetLastError()); return 71; }
        fprintf(stderr, "gizlang: cannot start the confined program: Windows error %lu\n", (unsigned long)GetLastError());
        return 127;
    }
    fprintf(stderr, "gizlang: cannot confine this process: Windows error %lu\n", (unsigned long)GetLastError());
    return 71;
}
/* The first step of a child that gizlang_io_spawn starts confined on Windows: this executable, as `SELF
 * gizlang:confined-child PROGRAM ARGS...`. Called from gizlang_run_main (outside DllMain and after UTF-8 argv setup)
 * so DLL loader lock and uninitialized __argc/__argv never skip confinement. */
int gizlang_win32_confined_child(void) {
    const char *r = getenv("GIZLANG_CONFINE_READ"); const char *w = getenv("GIZLANG_CONFINE_WRITE");
    char *reads = r ? _strdup(r) : NULL; char *writes = w ? _strdup(w) : NULL;
    _putenv("GIZLANG_CONFINE_READ="); _putenv("GIZLANG_CONFINE_WRITE="); _putenv("GIZLANG_CONFINE_NETWORK=");
    int status = confined_low(reads, writes, after_word(after_word(GetCommandLineW())));
    free(reads); free(writes);
    return status;
}
#endif
void gizlang_confine_if_asked(void) {
    const char *reads = getenv("GIZLANG_CONFINE_READ"); const char *writes = getenv("GIZLANG_CONFINE_WRITE");
    if (!reads && !writes) return;
    const char *network = getenv("GIZLANG_CONFINE_NETWORK");
    int offline = network && strcmp(network, "0") == 0;
#if defined(__linux__)
    int confined = landlock(reads, writes);
    if (confined == 1) {
        const char *strict = getenv("GIZLANG_CONFINE_STRICT");
        if (strict && strcmp(strict, "1") == 0) {
            errno = ENOSYS;
            confined = -1;
        }
    }
    if (confined >= 0 && filter(0, offline) == 0) {
        unsetenv("GIZLANG_CONFINE_READ"); unsetenv("GIZLANG_CONFINE_WRITE"); unsetenv("GIZLANG_CONFINE_NETWORK");
        return;
    }
    fprintf(stderr, "gizlang: cannot confine this process: %s\n", strerror(errno));
#elif defined(__APPLE__)
    (void)reads;
    if (sandboxed(writes, offline) == 0) {
        unsetenv("GIZLANG_CONFINE_READ"); unsetenv("GIZLANG_CONFINE_WRITE"); unsetenv("GIZLANG_CONFINE_NETWORK");
        return;
    }
    fprintf(stderr, "gizlang: cannot confine this process: the sandbox profile was refused\n");
#elif defined(_WIN32)
    (void)offline;
    /* A program started with the variables by another program: it starts itself again at Low integrity. */
    const char *low = getenv("GIZLANG_CONFINE_LOW");
    char *kept = writes ? _strdup(writes) : NULL; char *places = reads ? _strdup(reads) : NULL;
    /* _putenv changes the C library's environment and the system's, which a started program inherits. */
    _putenv("GIZLANG_CONFINE_READ="); _putenv("GIZLANG_CONFINE_WRITE=");
    _putenv("GIZLANG_CONFINE_NETWORK="); _putenv("GIZLANG_CONFINE_LOW=");
    if (low && strcmp(low, "1") == 0) return;  /* this program again, at Low integrity */
    _putenv("GIZLANG_CONFINE_LOW=1");
    exit(confined_low(places, kept, GetCommandLineW()));
#else
    (void)reads; (void)writes; (void)offline;
    fprintf(stderr, "gizlang: cannot confine this process on this system\n");
#endif
    exit(71);
}

/* Resource limits for a process per tenant (SpawnOptions.limits): the child
 * runs in a cgroup (v2) of its own below the spawner's, which must be
 * delegated (systemd Delegate=yes): memory.max, cpu.max in thousandths of
 * a core, pids.max. The spawner makes the cgroup and passes it as
 * GIZLANG_CGROUP; the child moves itself in before any of its code runs
 * (gizlang_limits_enter_if_asked), so nothing it forks starts outside. A child that cannot move in exits 71 and runs nothing.
 * An OOM kills the cgroup's largest process, not the whole cgroup: a live
 * host's optimizer (clang, 2 GB for gizstack.com's www) dies alone and the host
 * goes on serving its unoptimized generation; with memory.oom.group the host
 * died with it, restarted cold and optimized again (10/14, every ~10 min).
 * A child that dies leaves no process behind: gizlang_limits_remove kills them. */
#if defined(__linux__)
static char limits_base[4096];
static pthread_mutex_t limits_lock = PTHREAD_MUTEX_INITIALIZER;
/* Whether cgroup DIR is ours to divide: it or a cgroup above it carries systemd's delegate mark (Delegate=yes), or a
 * user's manager gave it to this user by owner. A cgroup that is not (an `incus exec` runs in the container's `.lxc`,
 * which lxc then could not attach to: every later exec failed) is never changed: the limit is refused (EPERM). */
static int limits_delegated(const char *dir) {
    char up[4096], mark[8]; struct stat st;
    if (geteuid() != 0 && stat(dir, &st) == 0 && st.st_uid == geteuid()) return 1;
    snprintf(up, sizeof(up), "%s", dir);
    for (char *slash; strlen(up) > strlen("/sys/fs/cgroup"); *slash = 0) {
        if (getxattr(up, "trusted.delegate", mark, sizeof(mark)) > 0 || getxattr(up, "user.delegate", mark, sizeof(mark)) > 0) return 1;
        if (!(slash = strrchr(up, '/'))) break;
    }
    return 0;
}
/* The spawner's own cgroup, once made a parent: its processes move to a leaf
 * ("self"), since cgroup v2 enables controllers for children only in a cgroup
 * without processes of its own. A spawner already in such a leaf (a child of one, or a later run) divides its parent:
 * a "self" in a "self" would nest one more each run (64 deep on a host, 11/10). */
static int limits_prepare(void) {
    if (__atomic_load_n(&limits_base[0], __ATOMIC_ACQUIRE)) return 0;
    char base[4096], leaf[4200];
    if (gizlang_cgroup_folder(base, sizeof(base))) { errno = ENOTSUP; return -1; }
    size_t length = strlen(base);
    if (length > 5 && strcmp(base + length - 5, "/self") == 0) base[length - 5] = 0;
    if (!limits_delegated(base)) { errno = EPERM; return -1; }
    snprintf(leaf, sizeof(leaf), "%s/cgroup.subtree_control", base);
    /* Every process in it moves (the service's others too); one started
     * meanwhile is moved on the next round. */
    for (int round = 0; write_file(leaf, "+cpu +memory +pids"); round++) {
        /* The kernel answers ENOENT for a controller the cgroup was not given (cpu, in a user scope of systemd
         * before 252 unless the user manager delegates it): limits are not supported here, no file is missing. */
        if (errno == ENOENT) errno = ENOTSUP;
        /* A process whose threads all exit is no longer listed in cgroup.procs, but counts until the kernel has freed
         * its memory, which takes up to seconds for a large one: the write is refused (EBUSY) and nothing is left to
         * move. Eight rounds with no wait failed a code run in a suite that had just ended a big process (2026-12-03). */
        if (errno != EBUSY || round == 500) return -1;
        if (round > 0) nanosleep(&(struct timespec){0, 10000000}, NULL);
        char self[4200], procs[4200], pid[32];
        snprintf(self, sizeof(self), "%s/self", base);
        if (mkdir(self, 0755) && errno != EEXIST) return -1;
        snprintf(self, sizeof(self), "%s/self/cgroup.procs", base);
        snprintf(procs, sizeof(procs), "%s/cgroup.procs", base);
        FILE *members = fopen(procs, "r");
        if (!members) return -1;
        while (fgets(pid, sizeof(pid), members)) { pid[strcspn(pid, "\n")] = 0; write_file(self, pid); }
        fclose(members);
    }
    snprintf(limits_base + 1, sizeof(limits_base) - 1, "%s", base + 1);
    __atomic_store_n(&limits_base[0], base[0], __ATOMIC_RELEASE);
    return 0;
}
static int limit_file(const char *dir, const char *name, const char *value) {
    char path[4200]; snprintf(path, sizeof(path), "%s/%s", dir, name);
    return write_file(path, value);
}
#endif
/* A new cgroup with these limits (0: that one unlimited) in PATH (size
 * bytes); 0, or -1 with errno. */
int gizlang_limits_create(int64_t memory, int64_t millicores, int64_t processes, char *path, size_t size) {
#if defined(__linux__)
    static unsigned long sequence;
    if (memory < 0 || millicores < 0 || processes < 0) { errno = EINVAL; return -1; }
    pthread_mutex_lock(&limits_lock);
    int prepared = limits_prepare();
    pthread_mutex_unlock(&limits_lock);
    if (prepared) return -1;
    unsigned long seq = __atomic_add_fetch(&sequence, 1, __ATOMIC_RELAXED);
    snprintf(path, size, "%s/child-%ld-%lu", limits_base, (long)getpid(), seq);
    if (mkdir(path, 0755)) return -1;
    char value[64];
    int failed = 0;
    if (memory) {
        snprintf(value, sizeof(value), "%lld", (long long)memory);
        failed |= limit_file(path, "memory.max", value);
        /* Swap would let it pass memory.max; absent without swap accounting. */
        if (limit_file(path, "memory.swap.max", "0") && errno != ENOENT) failed = 1;
    }
    if (millicores) { snprintf(value, sizeof(value), "%lld 100000", (long long)millicores * 100); failed |= limit_file(path, "cpu.max", value); }
    if (processes) { snprintf(value, sizeof(value), "%lld", (long long)processes); failed |= limit_file(path, "pids.max", value); }
    if (failed) { int error = errno; rmdir(path); errno = error; return -1; }
    return 0;
#else
    (void)memory; (void)millicores; (void)processes; (void)path; (void)size;
    errno = ENOTSUP; return -1;
#endif
}
/* The cgroup's processes killed (the child's leftover descendants) and the
 * cgroup removed, once the child has ended. */
void gizlang_limits_remove(const char *path) {
#if defined(__linux__)
    limit_file(path, "cgroup.kill", "1");
    for (int tries = 0; tries < 100 && rmdir(path) && errno == EBUSY; tries++) usleep(1000);
#else
    (void)path;
#endif
}
void gizlang_limits_enter_if_asked(void) {
    const char *path = getenv("GIZLANG_CGROUP");
    if (!path) return;
#if defined(__linux__)
    if (limit_file(path, "cgroup.procs", "0") == 0) { unsetenv("GIZLANG_CGROUP"); return; }
    fprintf(stderr, "gizlang: cannot enter its resource limits: %s\n", strerror(errno));
#else
    fprintf(stderr, "gizlang: cannot enter its resource limits: only Linux can\n");
#endif
    exit(71);
}
