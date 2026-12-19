// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

#ifndef VOK_FS_V1_H
#define VOK_FS_V1_H
#include "resources.h"
#include "io.h"
#ifdef __cplusplus
extern "C" {
#endif
typedef Vok_Resource Vok_FSCap;
typedef Vok_Resource Vok_File;
enum {VOK_FS_READ=1,VOK_FS_WRITE=2,VOK_FS_CREATE=4,VOK_FS_TRUNCATE=8,
      VOK_FS_APPEND=16,VOK_FS_PERMISSION_MASK=15,VOK_FS_OPEN_MASK=31};
enum {VOK_FS_DENIED=-40301,VOK_FS_PATH=-40302,VOK_FS_LATER=-40303};
enum {
    VOK_FS_PATH_BYTES = 4096, VOK_FS_PATH_CAPACITY = VOK_FS_PATH_BYTES + 1,
    VOK_TEMPORARY_PATH = VOK_FS_PATH_BYTES,
    VOK_FS_NAME_BYTES = 255, VOK_FS_ENTRY_CAPACITY = VOK_FS_NAME_BYTES + 1,
    VOK_FS_ENTRIES_MAX = 4096,
    VOK_FS_ATTRIBUTE_BYTES = 4096, VOK_FS_ATTRIBUTE_CAPACITY = VOK_FS_ATTRIBUTE_BYTES + 1,
    VOK_FS_DIRECTORY_MODE = 0700, VOK_FS_FILE_MODE = 0600,
    VOK_FS_MODE_MASK = 07777
};
/* Trusted host grant only: duplicate an already opened directory descriptor.
 * No implicit cwd/home/root, ambient grant, symlink traversal or absolute paths.
 * POSIX implementation; this is a common SDK adapter, not a language runtime.
 * CREATE/TRUNCATE require WRITE. Permissions only decrease on attenuation. */
/* Trusted standard descriptor grant; duplicates fd, like the directory grant. */
int32_t vok_fs_file_grant(Vok_Resources *,int fd,uint32_t permissions,uint64_t world,Vok_File *);
/* Trusted OS interoperability: borrowed descriptor for the duration of the
 * caller's synchronous native operation. Never close or retain this fd. */
int32_t vok_fs_file_descriptor(Vok_Resources *,Vok_File,uint64_t world,uint32_t permission,int *);
int32_t vok_fs_grant(Vok_Resources *,int32_t root_fd,uint32_t permissions,
                      uint64_t world,Vok_FSCap *);
int32_t vok_fs_attenuate(Vok_Resources *,Vok_FSCap,uint64_t world,
                          uint32_t permissions,Vok_FSCap *);
/* Path is length-delimited UTF-8 supplied by a checked caller. Reject embedded
 * NUL, empty/dot/dot-dot components, backslashes and paths above 4096 bytes.
 * Every intermediate component is opened relative to its retained parent fd
 * with O_DIRECTORY|O_NOFOLLOW. Files must be regular files; no FIFO/device IO.
 * A path call can block on the file system: it runs where its task waits, not its thread (vok_task_blocking).
 * On success the independent File grant survives closing its parent capability.
 * Revocation of a parent does not retroactively revoke delegated open files. */
int32_t vok_fs_open(Vok_Resources *,Vok_FSCap,uint64_t world,
                     const char *path,uint32_t length,uint32_t permissions,Vok_File *);
/* The file PATH (NUL-terminated) by the process's authority: relative to the working directory or absolute, links followed. */
int32_t vok_fs_open_path(Vok_Resources *,uint64_t world,const char *path,uint32_t length,uint32_t permissions,Vok_File *);
/* Remove a file (WRITE), with the same path rules as open. */
int32_t vok_fs_remove(Vok_Resources *,Vok_FSCap,uint64_t world,const char *path,uint32_t length);
int32_t vok_fs_touch(Vok_Resources *,Vok_FSCap,uint64_t world,const char *path,uint32_t length);
/* A new directory; needs the CREATE permission. */
int32_t vok_fs_make(Vok_Resources *,Vok_FSCap,uint64_t world,const char *path,uint32_t length);
int32_t vok_fs_read_link(Vok_Resources *,Vok_FSCap,uint64_t world,const char *,uint32_t,char target[VOK_FS_PATH_CAPACITY],uint32_t *size);
int32_t vok_fs_make_link(Vok_Resources *,Vok_FSCap,uint64_t world,const char *,uint32_t,const char *,uint32_t);
/* Extended attribute NAME (a "user." one, at most 255 bytes) of the entry at PATH, without following a link at its end.
 * Reading needs READ and gives at most VOK_FS_ATTRIBUTE_BYTES (none reads as empty); setting needs WRITE, and an
 * empty value removes it. */
int32_t vok_fs_attribute(Vok_Resources *,Vok_FSCap,uint64_t world,const char *path,uint32_t length,const char *name,uint32_t size,
                             char value[VOK_FS_ATTRIBUTE_CAPACITY],uint32_t *read);
int32_t vok_fs_set_attribute(Vok_Resources *,Vok_FSCap,uint64_t world,const char *path,uint32_t length,const char *name,uint32_t size,
                                 const char *value,uint32_t bytes);
/* A descriptor that becomes readable with the changes to the entries of folder PATH ("" is the grant's own folder):
 * Linux inotify events (creates, removes, moves, writes, attributes, and the folder itself removed or moved). READ. The
 * caller closes *fd. */
int32_t vok_fs_watch(Vok_Resources *,Vok_FSCap,uint64_t world,const char *path,uint32_t length,int *fd);
int32_t vok_fs_watch_add(Vok_Resources *,Vok_FSCap,uint64_t world,const char *path,uint32_t length,int into,int *wd);
/* Runs WORK(STATE) to completion for a caller that must not block its thread (vok_native_work); its result. */
typedef int32_t (*Vok_FSOffload)(void *offload_state,Vok_NativeWork work,void *state);
int32_t vok_fs_clone_file(Vok_Resources *,Vok_FSCap,Vok_FSCap,uint64_t,const char *,uint32_t,const char *,uint32_t,uint32_t,
                              Vok_FSOffload,void *);
/* An open file's size in bytes and last modification in milliseconds since 1970 UTC. */
int32_t vok_fs_info(Vok_Resources *,Vok_File,uint64_t world,uint64_t *size,int64_t *modified);
/* Retained independent directory cursor (READ); batches of at most limit
 * unsorted names, joined by '/'. No full listing or sort in the OS primitive.
 * *names is malloc'd data of *size bytes for the caller to free. */
int32_t vok_fs_entries(Vok_Resources *,Vok_FSCap,uint64_t world,const char *path,uint32_t length,Vok_Resource *);
int32_t vok_fs_entries_read(Vok_Resources *,Vok_Resource,uint64_t world,uint32_t limit,char **names,size_t *size);
/* Metadata: size, modified milliseconds, kind (file=0/dir=1/link=2/other=3), mode. */
int32_t vok_fs_path_info(Vok_Resources *,Vok_FSCap,uint64_t world,const char *,uint32_t length,int64_t out[4]);
int32_t vok_fs_stat_path(const char *path,size_t length,int64_t out[4]);
int32_t vok_fs_file_info(Vok_Resources *,Vok_File,uint64_t world,int64_t out[4]);
/* An exclusive lock on the open file without waiting: *taken 1 when held now. */
int32_t vok_fs_file_lock(Vok_Resources *,Vok_File,uint64_t world,int32_t *taken);
int32_t vok_fs_set_mode(Vok_Resources *,Vok_FSCap,uint64_t world,const char *,uint32_t length,uint32_t mode);
int32_t vok_fs_rename(Vok_Resources *,Vok_FSCap,uint64_t world,const char *,uint32_t,const char *,uint32_t);
int32_t vok_fs_rename_to(Vok_Resources *,Vok_FSCap,Vok_FSCap,uint64_t world,const char *,uint32_t,const char *,uint32_t,uint32_t no_replace);
int32_t vok_fs_file_mode(Vok_Resources *,Vok_File,uint64_t world,uint32_t mode);
int32_t vok_fs_file_touch(Vok_Resources *,Vok_File,uint64_t world);
int32_t vok_fs_sub(Vok_Resources *,Vok_FSCap,uint64_t world,const char *,uint32_t length,Vok_FSCap *);
/* Kind 11 syncs a file's data (WRITE) or a directory's entries; kind 12 sets a file's length (WRITE). */
int32_t vok_fs_control(Vok_Resources *,Vok_IO *,Vok_Resource,uint64_t world,uint32_t directory,uint32_t kind,int64_t length,
                        Vok_IOCallback,void *,Vok_IOOp **);
int32_t vok_fs_temporary(Vok_Resources *,uint64_t world,Vok_FSCap *,char path[VOK_TEMPORARY_PATH]);
int32_t vok_fs_stage(Vok_Resources *,Vok_FSCap,uint64_t world,const char *,uint32_t length,Vok_File *);
/* Uses the existing common loop, buffer leases and callback ABI. Shared file
 * leases prevent descriptor close/reuse during an operation. Close delegates to
 * vok_resource_close(), whose BUSY means deferred destruction, not cancellation.
 * Error/cancel/partial byte results come from the common IO backend unchanged,
 * except an otherwise successful completion reports a deferred close error.
 * No operation pointer remains valid after its callback. */
int32_t vok_fs_read(Vok_Resources *,Vok_IO *,Vok_File,uint64_t world,
                     Vok_Buffer *,uint64_t start,uint64_t size,int64_t offset,
                     Vok_IOCallback,void *,Vok_IOOp **);
/* The read at once on the calling thread when its bytes are in the page cache
 * (Linux RWF_NOWAIT), so a small cached file costs no thread-pool hop:
 * 0 and the count, or VOK_FS_LATER when the read must go to vok_fs_read
 * (not cached, not supported, or any error, which that read reports). */
int32_t vok_fs_read_now(Vok_Resources *,Vok_File,uint64_t world,
                     Vok_Buffer *,uint64_t start,uint64_t size,int64_t offset,uint64_t *transferred);
/* SIZE bytes from each of OFFSETS[0..COUNT) into the buffer from its start, in one io_uring batch on the calling
 * thread's ring (runtime/uring.vok), which waits for the device: 0 when every read gave SIZE bytes, or VOK_FS_LATER
 * (no ring, an error or a short read) for the caller to read them one by one. */
int32_t vok_fs_read_many_now(Vok_Resources *,Vok_File,uint64_t world,Vok_Buffer *,const int64_t *parts,int64_t count,uint64_t total);
/* runtime/uring.vok, in the package convention (io.h): a thread's batch ring, 0 for none, and one batch on it. */
int64_t vok_uring_reader(int32_t *status,void *context);
int64_t vok_uring_read_many(int32_t *status,void *context,int64_t ring,int64_t fd,int64_t data,int64_t parts,int64_t count);
int32_t vok_fs_write(Vok_Resources *,Vok_IO *,Vok_File,uint64_t world,
                      Vok_Buffer *,uint64_t start,uint64_t size,int64_t offset,
                      Vok_IOCallback,void *,Vok_IOOp **);
/* A write of at most VOK_FS_WRITE_NOW_BYTES at once on the calling thread: a buffered write into the page
 * cache takes 2-3 us, a thread-pool hop 20-60 us, and ext4 and ZFS refuse RWF_NOWAIT for buffered writes
 * (EOPNOTSUPP). 0 and the count, or VOK_FS_LATER when the write must go to vok_fs_write (larger, an
 * append grant, or any error, which that write reports). */
#define VOK_FS_WRITE_NOW_BYTES 65536
int32_t vok_fs_write_now(Vok_Resources *,Vok_File,uint64_t world,
                     Vok_Buffer *,uint64_t start,uint64_t size,int64_t offset,uint64_t *transferred);
#ifdef __cplusplus
}
#endif
#endif
