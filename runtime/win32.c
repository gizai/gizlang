// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

/* Windows: the POSIX file, directory, descriptor and process calls win32.h declares, on Win32 handles.
 * Empty on every other platform. A descriptor is a CRT descriptor over a handle this file opened
 * (never inheritable); a directory descriptor is a handle opened with backup semantics, and an *at call resolves its
 * name under that handle's final path, so fs.c's parent-descriptor confinement stays one code path. errno takes the
 * POSIX meaning of each Win32 error (errno_of). */
#ifdef _WIN32
#include "win32.h"
#include <winioctl.h>
#include <winternl.h>
#include <shellapi.h>
#include <math.h>
#include <pthread.h>
#include <stdarg.h>
#include <time.h>

enum { WIDE_PATH = 32768 };  /* UTF-16 units of the longest \\?\ path */

static int errno_of(DWORD error) {
    switch (error) {
        case ERROR_FILE_NOT_FOUND: case ERROR_PATH_NOT_FOUND: case ERROR_INVALID_DRIVE: case ERROR_BAD_NETPATH: return ENOENT;
        case ERROR_ACCESS_DENIED: case ERROR_SHARING_VIOLATION: case ERROR_LOCK_VIOLATION: return EACCES;
        case ERROR_FILE_EXISTS: case ERROR_ALREADY_EXISTS: return EEXIST;
        case ERROR_DIR_NOT_EMPTY: return ENOTEMPTY;
        case ERROR_DIRECTORY: return ENOTDIR;
        case ERROR_NOT_SAME_DEVICE: return EXDEV;
        case ERROR_DISK_FULL: case ERROR_HANDLE_DISK_FULL: return ENOSPC;
        case ERROR_NOT_ENOUGH_MEMORY: case ERROR_OUTOFMEMORY: return ENOMEM;
        case ERROR_INVALID_HANDLE: return EBADF;
        case ERROR_PRIVILEGE_NOT_HELD: return EPERM;
        case ERROR_CANT_RESOLVE_FILENAME: return ELOOP;
        case ERROR_FILENAME_EXCED_RANGE: return ENAMETOOLONG;
        case ERROR_NOT_SUPPORTED: case ERROR_INVALID_FUNCTION: return ENOTSUP;
        case ERROR_INVALID_NAME: case ERROR_INVALID_PARAMETER: case ERROR_NOT_A_REPARSE_POINT: return EINVAL;
        default: return EIO;
    }
}
static int failed(DWORD error) { errno = errno_of(error); return -1; }
static HANDLE handle_of(int fd) { return (HANDLE)_get_osfhandle(fd); }

/* UTF-8 to UTF-16 at OUT (WIDE_PATH units), forward slashes as backslashes: a \\?\ path takes no forward slash. */
static int widen(const char *text, wchar_t *out, int capacity) {
    int n = MultiByteToWideChar(CP_UTF8, MB_ERR_INVALID_CHARS, text, -1, out, capacity);
    if (n <= 0) { errno = GetLastError() == ERROR_INSUFFICIENT_BUFFER ? ENAMETOOLONG : EINVAL; return -1; }
    for (wchar_t *at = out; *at; at++) if (*at == L'/') *at = L'\\';
    return n - 1;
}
/* A Windows GUI subsystem binary (/SUBSYSTEM:WINDOWS) starts with no console and no redirected standard handles
 * unless the parent attached pipes or files; UCRT leaves _fileno(stdout/stderr) at -2 so console.log fails with EBADF.
 * Bind any disconnected standard stream to NUL while leaving attached consoles, pipes and files untouched. */
static void attach_detached_stream(FILE *stream, const char *mode) {
    int fd = _fileno(stream);
    if (fd >= 0) {
        intptr_t os = _get_osfhandle(fd);
        if (os != -1 && os != 0 && (GetFileType((HANDLE)os) != FILE_TYPE_UNKNOWN || GetLastError() != NO_ERROR)) return;
    }
    (void)freopen("NUL", mode, stream);
}
/* The console's output code page while this program runs: UTF-8, as the text it prints is. In the ANSI page (949 on
 * a Korean Windows) the console read the bytes of a UTF-8 character as other ones: a check mark showed as two "?".
 * The page the shell had comes back at exit, so the programs after this one see the console they had. */
static UINT console_page;
static void console_page_back(void) { SetConsoleOutputCP(console_page); }
void gizlang_win32_utf8_console(void) {
    attach_detached_stream(stdin, "r");
    attach_detached_stream(stdout, "w");
    attach_detached_stream(stderr, "w");
    DWORD mode;
    if (!GetConsoleMode(GetStdHandle(STD_OUTPUT_HANDLE), &mode) && !GetConsoleMode(GetStdHandle(STD_ERROR_HANDLE), &mode)) return;
    console_page = GetConsoleOutputCP();
    if (console_page == CP_UTF8 || !SetConsoleOutputCP(CP_UTF8)) return;
    atexit(console_page_back);
}
/* mingw's argv is in the ANSI code page, which loses non-ASCII arguments: the command line's words as UTF-8, each
 * malloc'd, the list NULL-terminated; NULL with errno set when memory runs out. */
char **gizlang_win32_utf8_arguments(int *argc) {
    int count = 0;
    wchar_t **words = CommandLineToArgvW(GetCommandLineW(), &count);
    if (!words) { errno = ENOMEM; return NULL; }
    char **out = malloc((size_t)(count + 1) * sizeof(char *));
    if (!out) { LocalFree(words); errno = ENOMEM; return NULL; }
    for (int i = 0; i < count; i++) {
        int size = WideCharToMultiByte(CP_UTF8, 0, words[i], -1, NULL, 0, NULL, NULL);
        out[i] = size > 0 ? malloc(size) : NULL;
        if (!out[i] || !WideCharToMultiByte(CP_UTF8, 0, words[i], -1, out[i], size, NULL, NULL)) { LocalFree(words); errno = ENOMEM; return NULL; }
    }
    out[count] = NULL;
    LocalFree(words);
    *argc = count;
    return out;
}
static int absolute(const char *path) {
    return path[0] == '/' || path[0] == '\\' || (((path[0] | 32) >= 'a' && (path[0] | 32) <= 'z') && path[1] == ':');
}
/* NAME under DIRECTORY's final path (or the working directory, or itself when absolute) as a wide path in a new
 * block the caller frees; "." is the directory itself. NULL with errno set. */
static wchar_t *entry_path(int directory, const char *name) {
    wchar_t *path = malloc(WIDE_PATH * sizeof(wchar_t));
    if (!path) { errno = ENOMEM; return NULL; }
    if (directory == AT_FDCWD || absolute(name)) {
        if (widen(name, path, WIDE_PATH) < 0) { free(path); return NULL; }
        return path;
    }
    HANDLE parent = handle_of(directory);
    if (parent == INVALID_HANDLE_VALUE) { free(path); errno = EBADF; return NULL; }
    DWORD length = GetFinalPathNameByHandleW(parent, path, WIDE_PATH, FILE_NAME_NORMALIZED | VOLUME_NAME_DOS);
    if (!length || length >= WIDE_PATH) { DWORD error = GetLastError(); free(path); failed(error); return NULL; }
    if (strcmp(name, ".") == 0) return path;
    if (path[length - 1] != L'\\') path[length++] = L'\\';
    if (widen(name, path + length, WIDE_PATH - (int)length) < 0) { free(path); return NULL; }
    return path;
}
/* Whether a handle is a symbolic link or junction (opened with FILE_FLAG_OPEN_REPARSE_POINT). */
static int is_link(HANDLE file) {
    FILE_ATTRIBUTE_TAG_INFO tag;
    if (!GetFileInformationByHandleEx(file, FileAttributeTagInfo, &tag, sizeof tag)) return 0;
    return (tag.FileAttributes & FILE_ATTRIBUTE_REPARSE_POINT) && (tag.ReparseTag == IO_REPARSE_TAG_SYMLINK || tag.ReparseTag == IO_REPARSE_TAG_MOUNT_POINT);
}
static HANDLE open_entry(int directory, const char *name, DWORD access, DWORD flags) {
    wchar_t *path = entry_path(directory, name);
    if (!path) return INVALID_HANDLE_VALUE;
    HANDLE file = CreateFileW(path, access, FILE_SHARE_READ | FILE_SHARE_WRITE | FILE_SHARE_DELETE, NULL, OPEN_EXISTING,
                              FILE_FLAG_BACKUP_SEMANTICS | flags, NULL);
    DWORD error = GetLastError(); free(path);
    if (file == INVALID_HANDLE_VALUE) failed(error);
    return file;
}

int gizlang_win32_openat(int directory, const char *path, int flags, ...) {
    int mode = 0;
    if (flags & O_CREAT) { va_list rest; va_start(rest, flags); mode = va_arg(rest, int); va_end(rest); }
    int access_mode = flags & O_ACCMODE;
    DWORD access = access_mode == O_WRONLY ? GENERIC_WRITE : access_mode == O_RDWR ? GENERIC_READ | GENERIC_WRITE : GENERIC_READ;
    /* An appending descriptor writes only at the end, each write whole, as O_APPEND does. */
    if ((flags & O_APPEND) && access_mode != O_RDONLY) access = (access & ~GENERIC_WRITE) | (FILE_GENERIC_WRITE & ~FILE_WRITE_DATA);
    if (flags & O_DIRECTORY) access = FILE_LIST_DIRECTORY | FILE_TRAVERSE | FILE_READ_ATTRIBUTES | SYNCHRONIZE;
    DWORD disposition = (flags & O_CREAT) ? ((flags & O_EXCL) ? CREATE_NEW : (flags & O_TRUNC) ? CREATE_ALWAYS : OPEN_ALWAYS)
                                          : (flags & O_TRUNC) ? TRUNCATE_EXISTING : OPEN_EXISTING;
    DWORD attributes = (flags & O_CREAT) && !(mode & 0200) ? FILE_ATTRIBUTE_READONLY : FILE_ATTRIBUTE_NORMAL;
    wchar_t *wide = entry_path(directory, path);
    if (!wide) return -1;
    HANDLE file = CreateFileW(wide, access, FILE_SHARE_READ | FILE_SHARE_WRITE | FILE_SHARE_DELETE, NULL, disposition,
                              attributes | FILE_FLAG_BACKUP_SEMANTICS | ((flags & O_NOFOLLOW) ? FILE_FLAG_OPEN_REPARSE_POINT : 0), NULL);
    DWORD error = GetLastError(); free(wide);
    if (file == INVALID_HANDLE_VALUE) return failed(error);
    BY_HANDLE_FILE_INFORMATION info;
    if (!GetFileInformationByHandle(file, &info)) { error = GetLastError(); CloseHandle(file); return failed(error); }
    int folder = (info.dwFileAttributes & FILE_ATTRIBUTE_DIRECTORY) != 0;
    if ((flags & O_NOFOLLOW) && is_link(file)) { CloseHandle(file); errno = ELOOP; return -1; }
    if ((flags & O_DIRECTORY) && !folder) { CloseHandle(file); errno = ENOTDIR; return -1; }
    if (!(flags & O_DIRECTORY) && folder && access_mode != O_RDONLY) { CloseHandle(file); errno = EISDIR; return -1; }
    int fd = _open_osfhandle((intptr_t)file, (access_mode == O_RDONLY ? _O_RDONLY : access_mode == O_WRONLY ? _O_WRONLY : _O_RDWR) | ((flags & O_APPEND) ? _O_APPEND : 0));
    if (fd < 0) { CloseHandle(file); errno = EMFILE; return -1; }
    return fd;
}

static int64_t unix_nanoseconds(FILETIME time) {
    int64_t ticks = (int64_t)((uint64_t)time.dwHighDateTime << 32 | time.dwLowDateTime) - INT64_C(116444736000000000);
    return ticks * 100;
}
static int stat_handle(HANDLE file, struct gizlang_win32_stat *out) {
    memset(out, 0, sizeof *out);
    BY_HANDLE_FILE_INFORMATION info;
    if (!GetFileInformationByHandle(file, &info)) {
        DWORD type = GetFileType(file);
        if (type == FILE_TYPE_CHAR) { out->st_mode = _S_IFCHR | 0666; return 0; }
        if (type == FILE_TYPE_PIPE) { out->st_mode = _S_IFIFO | 0666; return 0; }
        return failed(GetLastError());
    }
    out->st_dev = info.dwVolumeSerialNumber;
    out->st_ino = (uint64_t)info.nFileIndexHigh << 32 | info.nFileIndexLow;
    out->st_nlink = info.nNumberOfLinks;
    out->st_size = (int64_t)((uint64_t)info.nFileSizeHigh << 32 | info.nFileSizeLow);
    int64_t written = unix_nanoseconds(info.ftLastWriteTime);
    out->st_mtim.tv_sec = written / 1000000000; out->st_mtim.tv_nsec = (long)(written % 1000000000);
    if ((info.dwFileAttributes & FILE_ATTRIBUTE_REPARSE_POINT) && is_link(file)) out->st_mode = S_IFLNK | 0777;
    else if (info.dwFileAttributes & FILE_ATTRIBUTE_DIRECTORY) out->st_mode = _S_IFDIR | 0755;
    else out->st_mode = _S_IFREG | ((info.dwFileAttributes & FILE_ATTRIBUTE_READONLY) ? 0444 : 0644);
    return 0;
}
int gizlang_win32_fstat(int fd, struct gizlang_win32_stat *out) {
    HANDLE file = handle_of(fd);
    if (file == INVALID_HANDLE_VALUE) { errno = EBADF; return -1; }
    return stat_handle(file, out);
}
int fstatat(int directory, const char *name, struct gizlang_win32_stat *out, int flags) {
    HANDLE file = open_entry(directory, name, FILE_READ_ATTRIBUTES, (flags & AT_SYMLINK_NOFOLLOW) ? FILE_FLAG_OPEN_REPARSE_POINT : 0);
    if (file == INVALID_HANDLE_VALUE) return -1;
    int result = stat_handle(file, out); CloseHandle(file); return result;
}
int gizlang_win32_stat(const char *path, struct gizlang_win32_stat *out) { return fstatat(AT_FDCWD, path, out, 0); }

#ifndef FILE_DISPOSITION_FLAG_DELETE
#define FILE_DISPOSITION_FLAG_DELETE 0x1
#define FILE_DISPOSITION_FLAG_POSIX_SEMANTICS 0x2
#define FILE_DISPOSITION_FLAG_IGNORE_READONLY_ATTRIBUTE 0x10
#endif
typedef struct { DWORD Flags; } DispositionEx;
/* The name goes at once, even while the file is open elsewhere (POSIX semantics, Windows 10 1709). A volume that
 * refuses POSIX semantics (FAT) deletes when the last handle closes, its own rule. */
int unlinkat(int directory, const char *name, int flags) {
    HANDLE file = open_entry(directory, name, DELETE | FILE_READ_ATTRIBUTES, FILE_FLAG_OPEN_REPARSE_POINT);
    if (file == INVALID_HANDLE_VALUE) return -1;
    FILE_ATTRIBUTE_TAG_INFO tag; int folder = 0;
    if (GetFileInformationByHandleEx(file, FileAttributeTagInfo, &tag, sizeof tag))
        folder = (tag.FileAttributes & FILE_ATTRIBUTE_DIRECTORY) && !is_link(file);
    if ((flags & AT_REMOVEDIR) && !folder) { CloseHandle(file); errno = ENOTDIR; return -1; }
    if (!(flags & AT_REMOVEDIR) && folder) { CloseHandle(file); errno = EISDIR; return -1; }
    DispositionEx disposition = { FILE_DISPOSITION_FLAG_DELETE | FILE_DISPOSITION_FLAG_POSIX_SEMANTICS | FILE_DISPOSITION_FLAG_IGNORE_READONLY_ATTRIBUTE };
    BOOL done = SetFileInformationByHandle(file, FileDispositionInfoEx, &disposition, sizeof disposition);
    DWORD error = GetLastError();
    if (!done && (error == ERROR_INVALID_PARAMETER || error == ERROR_NOT_SUPPORTED)) {
        FILE_DISPOSITION_INFO plain = { TRUE };
        done = SetFileInformationByHandle(file, FileDispositionInfo, &plain, sizeof plain); error = GetLastError();
    }
    CloseHandle(file);
    return done ? 0 : failed(error);
}
int mkdirat(int directory, const char *name, int mode) {
    (void)mode;
    wchar_t *path = entry_path(directory, name);
    if (!path) return -1;
    BOOL made = CreateDirectoryW(path, NULL); DWORD error = GetLastError(); free(path);
    return made ? 0 : failed(error);
}
/* FILE_RENAME_INFO with its Flags member (FileRenameInfoEx). */
typedef struct { DWORD Flags; HANDLE RootDirectory; DWORD FileNameLength; WCHAR FileName[1]; } RenameEx;
#ifndef FILE_RENAME_FLAG_REPLACE_IF_EXISTS
#define FILE_RENAME_FLAG_REPLACE_IF_EXISTS 0x1
#define FILE_RENAME_FLAG_POSIX_SEMANTICS 0x2
#endif
int gizlang_win32_rename(int from_directory, const char *from, int to_directory, const char *to, int replace) {
    wchar_t *target = entry_path(to_directory, to);
    if (!target) return -1;
    HANDLE file = open_entry(from_directory, from, DELETE | SYNCHRONIZE, FILE_FLAG_OPEN_REPARSE_POINT);
    if (file == INVALID_HANDLE_VALUE) { free(target); return -1; }
    size_t bytes = wcslen(target) * sizeof(wchar_t);
    RenameEx *rename = malloc(sizeof(RenameEx) + bytes);
    if (!rename) { CloseHandle(file); free(target); errno = ENOMEM; return -1; }
    rename->Flags = FILE_RENAME_FLAG_POSIX_SEMANTICS | (replace ? FILE_RENAME_FLAG_REPLACE_IF_EXISTS : 0);
    rename->RootDirectory = NULL; rename->FileNameLength = (DWORD)bytes; memcpy(rename->FileName, target, bytes + sizeof(wchar_t));
    BOOL done = SetFileInformationByHandle(file, FileRenameInfoEx, rename, (DWORD)(sizeof(RenameEx) + bytes));
    DWORD error = GetLastError();
    free(rename); CloseHandle(file);
    if (!done && (error == ERROR_INVALID_PARAMETER || error == ERROR_NOT_SUPPORTED)) {
        /* A volume without POSIX renames (FAT): the plain move, which keeps no-replace. */
        wchar_t *source = entry_path(from_directory, from);
        if (!source) { free(target); return -1; }
        done = MoveFileExW(source, target, replace ? MOVEFILE_REPLACE_EXISTING : 0); error = GetLastError(); free(source);
    }
    free(target);
    return done ? 0 : failed(error);
}
int renameat(int from_directory, const char *from, int to_directory, const char *to) { return gizlang_win32_rename(from_directory, from, to_directory, to, 1); }
int linkat(int from_directory, const char *from, int to_directory, const char *to, int flags) {
    (void)flags;
    wchar_t *source = entry_path(from_directory, from), *target = source ? entry_path(to_directory, to) : NULL;
    if (!target) { free(source); return -1; }
    BOOL made = CreateHardLinkW(target, source, NULL); DWORD error = GetLastError(); free(source); free(target);
    return made ? 0 : failed(error);
}
/* Creating a link needs Developer Mode or the create-symbolic-link privilege; without either it is EPERM. */
int symlinkat(const char *target, int directory, const char *name) {
    wchar_t *path = entry_path(directory, name);
    if (!path) return -1;
    wchar_t *to = malloc(WIDE_PATH * sizeof(wchar_t));
    if (!to || widen(target, to, WIDE_PATH) < 0) { free(path); free(to); if (!to) errno = ENOMEM; return -1; }
    BOOL made = CreateSymbolicLinkW(path, to, SYMBOLIC_LINK_FLAG_ALLOW_UNPRIVILEGED_CREATE);
    DWORD error = GetLastError(); free(path); free(to);
    return made ? 0 : failed(error);
}
/* REPARSE_DATA_BUFFER for a symbolic link or junction (ntifs.h, which user-mode headers do not have). */
typedef struct {
    ULONG ReparseTag; USHORT ReparseDataLength, Reserved;
    USHORT SubstituteNameOffset, SubstituteNameLength, PrintNameOffset, PrintNameLength;
    ULONG Flags;  /* symbolic links only: 1 when relative */
} LinkData;
ssize_t readlinkat(int directory, const char *name, char *out, size_t size) {
    HANDLE file = open_entry(directory, name, FILE_READ_ATTRIBUTES, FILE_FLAG_OPEN_REPARSE_POINT);
    if (file == INVALID_HANDLE_VALUE) return -1;
    enum { CAPACITY = 16 * 1024 };
    char *data = malloc(CAPACITY); DWORD got = 0;
    if (!data) { CloseHandle(file); errno = ENOMEM; return -1; }
    BOOL read = DeviceIoControl(file, FSCTL_GET_REPARSE_POINT, NULL, 0, data, CAPACITY, &got, NULL);
    DWORD error = GetLastError(); CloseHandle(file);
    if (!read) { free(data); return failed(error); }
    if (got < offsetof(LinkData, Flags)) { free(data); errno = EINVAL; return -1; }
    LinkData *link = (LinkData *)data;
    ULONG tag = link->ReparseTag;
    ULONG flags = 0;
    const char *names;
    if (tag == IO_REPARSE_TAG_SYMLINK) {
        if (got < sizeof(LinkData)) { free(data); errno = EINVAL; return -1; }
        flags = link->Flags;
        names = data + sizeof(LinkData);
    } else if (tag == IO_REPARSE_TAG_MOUNT_POINT) {
        names = data + offsetof(LinkData, Flags);
    } else { free(data); errno = EINVAL; return -1; }
    USHORT offset = link->PrintNameLength ? link->PrintNameOffset : link->SubstituteNameOffset;
    USHORT length = link->PrintNameLength ? link->PrintNameLength : link->SubstituteNameLength;
    size_t header_bytes = (size_t)(names - data);
    if ((size_t)offset > (size_t)got - header_bytes || (size_t)length > (size_t)got - header_bytes - (size_t)offset || (length & 1)) {
        free(data); errno = EINVAL; return -1;
    }
    const wchar_t *target = (const wchar_t *)(names + offset);
    int n = WideCharToMultiByte(CP_UTF8, 0, target, length / (int)sizeof(wchar_t), out, (int)size, NULL, NULL);
    free(data);
    if (n <= 0) { errno = ENAMETOOLONG; return -1; }
    if (tag == IO_REPARSE_TAG_SYMLINK && (flags & 1)) for (int i = 0; i < n; i++) if (out[i] == '\\') out[i] = '/';
    return n;
}
/* Apply a protected owner-only NTFS DACL using the process owner's SID when 0600/0700 mode bits are requested. */
static void apply_owner_only_dacl(HANDLE writable) {
    typedef BOOL (WINAPI *fn_open_proc_token)(HANDLE, DWORD, PHANDLE);
    typedef BOOL (WINAPI *fn_get_tok_info)(HANDLE, int, LPVOID, DWORD, PDWORD);
    typedef DWORD (WINAPI *fn_get_len_sid)(PSID);
    typedef BOOL (WINAPI *fn_init_acl)(PACL, DWORD, DWORD);
    typedef BOOL (WINAPI *fn_add_ace)(PACL, DWORD, DWORD, PSID);
    typedef DWORD (WINAPI *fn_set_sec_info)(HANDLE, DWORD, DWORD, PSID, PSID, PACL, PACL);
    HMODULE adv = GetModuleHandleW(L"advapi32.dll");
    if (!adv) adv = LoadLibraryW(L"advapi32.dll");
    if (!adv) return;
    fn_open_proc_token open_tok = (fn_open_proc_token)GetProcAddress(adv, "OpenProcessToken");
    fn_get_tok_info get_info = (fn_get_tok_info)GetProcAddress(adv, "GetTokenInformation");
    fn_get_len_sid len_sid = (fn_get_len_sid)GetProcAddress(adv, "GetLengthSid");
    fn_init_acl init_acl = (fn_init_acl)GetProcAddress(adv, "InitializeAcl");
    fn_add_ace add_ace = (fn_add_ace)GetProcAddress(adv, "AddAccessAllowedAce");
    fn_set_sec_info set_sec_info = (fn_set_sec_info)GetProcAddress(adv, "SetSecurityInfo");
    if (!open_tok || !get_info || !len_sid || !init_acl || !add_ace || !set_sec_info) return;
    HANDLE tok = NULL;
    if (!open_tok(GetCurrentProcess(), 0x0008u /* TOKEN_QUERY */, &tok) || !tok) return;
    uint8_t stack_buf[256];
    void *tok_buf = stack_buf;
    DWORD need = 0;
    if (!get_info(tok, 1 /* TokenUser */, tok_buf, sizeof stack_buf, &need)) {
        if (GetLastError() != ERROR_INSUFFICIENT_BUFFER || need == 0 || need > 65536) {
            CloseHandle(tok); return;
        }
        tok_buf = malloc(need);
        if (!tok_buf || !get_info(tok, 1 /* TokenUser */, tok_buf, need, &need)) {
            if (tok_buf != stack_buf) free(tok_buf);
            CloseHandle(tok); return;
        }
    }
    CloseHandle(tok);
    PSID owner_sid = ((PTOKEN_USER)tok_buf)->User.Sid;
    DWORD sid_len = len_sid(owner_sid);
    DWORD acl_size = (DWORD)sizeof(ACL) + (DWORD)sizeof(ACCESS_ALLOWED_ACE) - (DWORD)sizeof(DWORD) + sid_len;
    acl_size = (acl_size + 3u) & ~3u;
    PACL acl = (PACL)malloc(acl_size);
    if (acl && init_acl(acl, acl_size, 2 /* ACL_REVISION */)
        && add_ace(acl, 2 /* ACL_REVISION */, 0x001F01FFu /* FILE_ALL_ACCESS */, owner_sid)) {
        /* SE_FILE_OBJECT=1, DACL_SECURITY_INFORMATION=4, PROTECTED_DACL_SECURITY_INFORMATION=0x80000004 */
        if (set_sec_info(writable, 1, 0x80000004u, NULL, NULL, acl, NULL) != 0) {
            /* Original handles opened without WRITE_DAC cannot gain WRITE_DAC via ReOpenFile; reopen by path. */
            wchar_t *path_buf = (wchar_t *)malloc(WIDE_PATH * sizeof(wchar_t));
            if (path_buf) {
                DWORD n = GetFinalPathNameByHandleW(writable, path_buf, WIDE_PATH, 0 /* FILE_NAME_NORMALIZED */);
                if (n > 0 && n < WIDE_PATH) {
                    HANDLE dac_h = CreateFileW(path_buf, READ_CONTROL | WRITE_DAC,
                                               FILE_SHARE_READ | FILE_SHARE_WRITE | FILE_SHARE_DELETE,
                                               NULL, OPEN_EXISTING, FILE_FLAG_BACKUP_SEMANTICS, NULL);
                    if (dac_h != INVALID_HANDLE_VALUE) {
                        (void)set_sec_info(dac_h, 1, 0x80000004u, NULL, NULL, acl, NULL);
                        CloseHandle(dac_h);
                    }
                }
                free(path_buf);
            }
        }
    }
    free(acl);
    if (tok_buf != stack_buf) free(tok_buf);
}

/* The only mode bit Windows keeps is write (the read-only attribute); a directory's mode does not change, so it returns
 * before a write-attribute handle is opened. FILE must allow reading attributes; owner-only mode also sets NTFS DACL. */
static int set_mode(HANDLE file, int mode) {
    FILE_BASIC_INFO basic;
    if (!GetFileInformationByHandleEx(file, FileBasicInfo, &basic, sizeof basic)) return failed(GetLastError());
    if (basic.FileAttributes & FILE_ATTRIBUTE_DIRECTORY) return 0;
    const int owner_only = (mode & 0077) == 0;
    DWORD attributes = (mode & 0200) ? basic.FileAttributes & ~FILE_ATTRIBUTE_READONLY : basic.FileAttributes | FILE_ATTRIBUTE_READONLY;
    if (!owner_only && attributes == basic.FileAttributes) return 0;
    DWORD access = FILE_READ_ATTRIBUTES | FILE_WRITE_ATTRIBUTES | (owner_only ? (READ_CONTROL | WRITE_DAC) : 0);
    HANDLE writable = ReOpenFile(file, access, FILE_SHARE_READ | FILE_SHARE_WRITE | FILE_SHARE_DELETE, FILE_FLAG_BACKUP_SEMANTICS);
    if (writable == INVALID_HANDLE_VALUE && owner_only) {
        writable = ReOpenFile(file, FILE_READ_ATTRIBUTES | FILE_WRITE_ATTRIBUTES, FILE_SHARE_READ | FILE_SHARE_WRITE | FILE_SHARE_DELETE, FILE_FLAG_BACKUP_SEMANTICS);
    }
    if (writable == INVALID_HANDLE_VALUE) return failed(GetLastError());
    int result = 0;
    if (attributes != basic.FileAttributes) {
        basic.FileAttributes = attributes ? attributes : FILE_ATTRIBUTE_NORMAL;
        basic.CreationTime.QuadPart = basic.LastAccessTime.QuadPart = basic.LastWriteTime.QuadPart = basic.ChangeTime.QuadPart = 0;
        result = SetFileInformationByHandle(writable, FileBasicInfo, &basic, sizeof basic) ? 0 : failed(GetLastError());
    }
    if (result == 0 && owner_only) apply_owner_only_dacl(writable);
    CloseHandle(writable);
    return result;
}
/* A second handle to the same file with attribute rights, whatever access its descriptor was opened with. */
static HANDLE attributes_of(int fd) {
    HANDLE file = handle_of(fd);
    if (file == INVALID_HANDLE_VALUE) { errno = EBADF; return file; }
    HANDLE again = ReOpenFile(file, FILE_READ_ATTRIBUTES | FILE_WRITE_ATTRIBUTES, FILE_SHARE_READ | FILE_SHARE_WRITE | FILE_SHARE_DELETE, FILE_FLAG_BACKUP_SEMANTICS);
    if (again == INVALID_HANDLE_VALUE) failed(GetLastError());
    return again;
}
int fchmod(int fd, int mode) {
    HANDLE file = handle_of(fd);
    if (file == INVALID_HANDLE_VALUE) { errno = EBADF; return -1; }
    return set_mode(file, mode);
}
int fchmodat(int directory, const char *name, int mode, int flags) {
    HANDLE file = open_entry(directory, name, FILE_READ_ATTRIBUTES, (flags & AT_SYMLINK_NOFOLLOW) ? FILE_FLAG_OPEN_REPARSE_POINT : 0);
    if (file == INVALID_HANDLE_VALUE) return -1;
    int result = set_mode(file, mode); CloseHandle(file); return result;
}
/* A directory's entries need no flush: NTFS journals them, and a directory handle without write access cannot be
 * flushed. */
int fsync(int fd) {
    HANDLE file = handle_of(fd);
    if (file == INVALID_HANDLE_VALUE) { errno = EBADF; return -1; }
    if (FlushFileBuffers(file)) return 0;
    DWORD error = GetLastError();
    BY_HANDLE_FILE_INFORMATION info;
    if (GetFileInformationByHandle(file, &info) && (info.dwFileAttributes & FILE_ATTRIBUTE_DIRECTORY)) return 0;
    return failed(error);
}
ssize_t pwrite(int fd, const void *data, size_t size, int64_t offset) {
    HANDLE file = handle_of(fd);
    if (file == INVALID_HANDLE_VALUE) { errno = EBADF; return -1; }
    OVERLAPPED at; memset(&at, 0, sizeof at);
    at.Offset = (DWORD)offset; at.OffsetHigh = (DWORD)((uint64_t)offset >> 32);
    DWORD written = 0;
    if (!WriteFile(file, data, size > 0x7fffffff ? 0x7fffffff : (DWORD)size, &written, &at)) return failed(GetLastError());
    return (ssize_t)written;
}
ssize_t pread(int fd, void *data, size_t size, int64_t offset) {
    HANDLE file = handle_of(fd);
    if (file == INVALID_HANDLE_VALUE) { errno = EBADF; return -1; }
    OVERLAPPED at; memset(&at, 0, sizeof at);
    at.Offset = (DWORD)offset; at.OffsetHigh = (DWORD)((uint64_t)offset >> 32);
    DWORD read = 0;
    if (!ReadFile(file, data, size > 0x7fffffff ? 0x7fffffff : (DWORD)size, &read, &at)) {
        DWORD error = GetLastError();
        if (error == ERROR_HANDLE_EOF) return 0;  /* POSIX pread past the end reads nothing */
        return failed(error);
    }
    return (ssize_t)read;
}
/* POSIX calls the SDK declares (sdk/core/system.giz, crypto.giz) that the Windows C library lacks. A Windows file has
 * no POSIX owner, so a change of owner is accepted and does nothing. */
int fdatasync(int fd) { return fsync(fd); }
int symlink(const char *target, const char *path) { return symlinkat(target, AT_FDCWD, path); }
ssize_t readlink(const char *path, char *out, size_t size) { return readlinkat(AT_FDCWD, path, out, size); }
int chown(const char *path, int uid, int gid) { (void)path; (void)uid; (void)gid; return 0; }
int lchown(const char *path, int uid, int gid) { (void)path; (void)uid; (void)gid; return 0; }
int fchown(int fd, int uid, int gid) { (void)fd; (void)uid; (void)gid; return 0; }
void bcopy(const void *from, void *to, size_t size) { memmove(to, from, size); }
int getpagesize(void) { SYSTEM_INFO info; GetSystemInfo(&info); return (int)info.dwPageSize; }
/* The lock is one byte far past any data, so it excludes other lockers without blocking reads and writes (a Windows
 * lock is mandatory on its range). It belongs to the handle, as flock's to the open file. */
int flock(int fd, int operation) {
    HANDLE file = handle_of(fd);
    if (file == INVALID_HANDLE_VALUE) { errno = EBADF; return -1; }
    OVERLAPPED at; memset(&at, 0, sizeof at); at.Offset = 0xffffffff; at.OffsetHigh = 0x7fffffff;
    if (operation & LOCK_UN) return UnlockFileEx(file, 0, 1, 0, &at) ? 0 : failed(GetLastError());
    DWORD flags = ((operation & LOCK_EX) ? LOCKFILE_EXCLUSIVE_LOCK : 0) | ((operation & LOCK_NB) ? LOCKFILE_FAIL_IMMEDIATELY : 0);
    if (LockFileEx(file, flags, 0, 1, 0, &at)) return 0;
    DWORD error = GetLastError();
    if (error == ERROR_LOCK_VIOLATION || error == ERROR_IO_PENDING) { errno = EWOULDBLOCK; return -1; }
    return failed(error);
}
/* Only the current time (times NULL), the one use. */
int futimens(int fd, const struct timespec times[2]) {
    if (times) { errno = EINVAL; return -1; }
    HANDLE file = attributes_of(fd);
    if (file == INVALID_HANDLE_VALUE) return -1;
    FILETIME now; GetSystemTimeAsFileTime(&now);
    BOOL done = SetFileTime(file, NULL, &now, &now); DWORD error = GetLastError(); CloseHandle(file);
    return done ? 0 : failed(error);
}
int utimensat(int directory, const char *name, const struct timespec times[2], int flags) {
    if (times) { errno = EINVAL; return -1; }
    HANDLE file = open_entry(directory, name, FILE_WRITE_ATTRIBUTES, (flags & AT_SYMLINK_NOFOLLOW) ? FILE_FLAG_OPEN_REPARSE_POINT : 0);
    if (file == INVALID_HANDLE_VALUE) return -1;
    FILETIME now; GetSystemTimeAsFileTime(&now);
    BOOL done = SetFileTime(file, NULL, &now, &now); DWORD error = GetLastError(); CloseHandle(file);
    return done ? 0 : failed(error);
}
int link(const char *from, const char *to) {
    wchar_t *existing = malloc(WIDE_PATH * sizeof(wchar_t)), *created = malloc(WIDE_PATH * sizeof(wchar_t));
    if (!existing || !created || widen(from, existing, WIDE_PATH) < 0 || widen(to, created, WIDE_PATH) < 0) {
        free(existing); free(created); errno = EINVAL; return -1;
    }
    BOOL made = CreateHardLinkW(created, existing, NULL);
    DWORD error = GetLastError(); free(existing); free(created);
    return made ? 0 : failed(error);
}
/* The Linux struct statfs fields the SDK reads (sdk/core/system.giz statFs): type, bsize, blocks, bfree, bavail, files,
 * ffree, as 64-bit words. bsize is 1, so blocks and bfree are byte counts. */
int statfs(const char *path, uint8_t *out) {
    wchar_t *wide = malloc(WIDE_PATH * sizeof(wchar_t));
    if (!wide) { errno = ENOMEM; return -1; }
    if (widen(path, wide, WIDE_PATH) < 0) { free(wide); errno = EINVAL; return -1; }
    ULARGE_INTEGER available, total, free_bytes;
    BOOL got = GetDiskFreeSpaceExW(wide, &available, &total, &free_bytes);
    DWORD error = GetLastError(); free(wide);
    if (!got) return failed(error);
    uint64_t words[7] = {0, 1, total.QuadPart, free_bytes.QuadPart, available.QuadPart, 0, 0};
    memcpy(out, words, sizeof words);
    return 0;
}
char *mkdtemp(char *pattern) {
    size_t length = strlen(pattern);
    if (length < 6 || strcmp(pattern + length - 6, "XXXXXX")) { errno = EINVAL; return NULL; }
    static const char letters[] = "abcdefghijklmnopqrstuvwxyz0123456789";
    for (int attempt = 0; attempt < 100; attempt++) {
        unsigned char bits[6];
        if (BCryptGenRandom(NULL, bits, sizeof bits, BCRYPT_USE_SYSTEM_PREFERRED_RNG)) { errno = EIO; return NULL; }
        for (int i = 0; i < 6; i++) pattern[length - 6 + i] = letters[bits[i] % 36];
        if (mkdirat(AT_FDCWD, pattern, 0700) == 0) return pattern;
        if (errno != EEXIST) return NULL;
    }
    errno = EEXIST; return NULL;
}

struct gizlang_win32_dir { HANDLE find; int fd, done; WIN32_FIND_DATAW data; struct dirent entry; };
DIR *fdopendir(int fd) {
    wchar_t *path = entry_path(fd, ".");
    if (!path) return NULL;
    size_t length = wcslen(path);
    if (length + 3 > WIDE_PATH) { free(path); errno = ENAMETOOLONG; return NULL; }
    wcscpy(path + length, path[length - 1] == L'\\' ? L"*" : L"\\*");
    DIR *folder = calloc(1, sizeof *folder);
    if (!folder) { free(path); errno = ENOMEM; return NULL; }
    folder->find = FindFirstFileExW(path, FindExInfoBasic, &folder->data, FindExSearchNameMatch, NULL, FIND_FIRST_EX_LARGE_FETCH);
    DWORD error = GetLastError(); free(path);
    if (folder->find == INVALID_HANDLE_VALUE) {
        if (error != ERROR_FILE_NOT_FOUND) { free(folder); failed(error); return NULL; }
        folder->done = 1;
    }
    folder->fd = fd; return folder;
}
DIR *opendir(const char *path) {
    int fd = open(path, O_RDONLY | O_DIRECTORY);
    if (fd < 0) return NULL;
    DIR *folder = fdopendir(fd);
    if (!folder) _close(fd);
    return folder;
}
struct dirent *readdir(DIR *folder) {
    if (folder->done) return NULL;
    int n = WideCharToMultiByte(CP_UTF8, 0, folder->data.cFileName, -1, folder->entry.d_name, (int)sizeof folder->entry.d_name, NULL, NULL);
    if (n <= 0) folder->entry.d_name[0] = 0;
    /* Linux's DT_LNK, DT_DIR and DT_REG. */
    const DWORD attributes = folder->data.dwFileAttributes;
    const DWORD tag = folder->data.dwReserved0;
    folder->entry.d_type = (attributes & FILE_ATTRIBUTE_REPARSE_POINT) && (tag == IO_REPARSE_TAG_SYMLINK || tag == IO_REPARSE_TAG_MOUNT_POINT) ? 10
                         : (attributes & FILE_ATTRIBUTE_DIRECTORY) ? 4 : 8;
    if (!FindNextFileW(folder->find, &folder->data)) {
        DWORD error = GetLastError();
        folder->done = 1;
        if (error != ERROR_NO_MORE_FILES) { failed(error); return NULL; }
    }
    return &folder->entry;
}
int closedir(DIR *folder) {
    if (folder->find != INVALID_HANDLE_VALUE) FindClose(folder->find);
    int result = _close(folder->fd); free(folder); return result;
}
int gizlang_win32_descriptor_path(int fd, char *out, size_t size) {
    wchar_t *path = entry_path(fd, ".");
    if (!path) return -1;
    const wchar_t *at = path;
    if (!wcsncmp(at, L"\\\\?\\UNC\\", 8)) { at += 6; path[6] = L'\\'; }
    else if (!wcsncmp(at, L"\\\\?\\", 4)) at += 4;
    int n = WideCharToMultiByte(CP_UTF8, 0, at, -1, out, (int)size, NULL, NULL);
    free(path);
    if (n <= 0) { errno = ENAMETOOLONG; return -1; }
    for (char *c = out; *c; c++) if (*c == '\\') *c = '/';
    return 0;
}
/* RESOLVED, when given, holds PATH_MAX (4096) bytes, as on Linux. */
char *realpath(const char *path, char *resolved) {
    HANDLE file = open_entry(AT_FDCWD, path, FILE_READ_ATTRIBUTES, 0);
    if (file == INVALID_HANDLE_VALUE) return NULL;
    int fd = _open_osfhandle((intptr_t)file, _O_RDONLY);
    if (fd < 0) { CloseHandle(file); errno = EMFILE; return NULL; }
    char *out = resolved ? resolved : malloc(WIDE_PATH * 3);
    if (!out) { _close(fd); errno = ENOMEM; return NULL; }
    int found = gizlang_win32_descriptor_path(fd, out, resolved ? 4096 : WIDE_PATH * 3);
    int error = errno; _close(fd);
    if (found < 0) { if (!resolved) free(out); errno = error; return NULL; }
    return out;
}

/* FileAccessInformation (ntifs.h): the access the handle was opened with. */
enum { FILE_ACCESS_INFORMATION_CLASS = 8 };
int fcntl(int fd, int command, ...) {
    HANDLE file = handle_of(fd);
    if (file == INVALID_HANDLE_VALUE) { errno = EBADF; return -1; }
    if (command == F_DUPFD_CLOEXEC) {
        HANDLE copy;
        if (!DuplicateHandle(GetCurrentProcess(), file, GetCurrentProcess(), &copy, 0, FALSE, DUPLICATE_SAME_ACCESS)) return failed(GetLastError());
        int duplicate = _open_osfhandle((intptr_t)copy, 0);
        if (duplicate < 0) { CloseHandle(copy); errno = EMFILE; }
        return duplicate;
    }
    if (command == F_SETFL) return 0;
    if (command != F_GETFL) { errno = EINVAL; return -1; }
    IO_STATUS_BLOCK status; ACCESS_MASK access = 0;
    if (NtQueryInformationFile(file, &status, &access, sizeof access, (FILE_INFORMATION_CLASS)FILE_ACCESS_INFORMATION_CLASS) < 0) {
        /* A console has no file access record: its input reads, its output writes. */
        DWORD console;
        if (!GetConsoleMode(file, &console)) { errno = EINVAL; return -1; }
        return fd == 0 ? O_RDONLY : O_WRONLY;
    }
    int reads = (access & (FILE_READ_DATA | GENERIC_READ | GENERIC_ALL)) != 0;
    int writes = (access & (FILE_WRITE_DATA | FILE_APPEND_DATA | GENERIC_WRITE | GENERIC_ALL)) != 0;
    return reads && writes ? O_RDWR : writes ? O_WRONLY : O_RDONLY;
}

/* One argument as CommandLineToArgvW and the C runtime split it back: quoted, backslashes doubled before a quote. */
static size_t quote(char *out, const char *argument) {
    size_t n = 0; out[n++] = '"';
    for (const char *at = argument;; at++) {
        size_t slashes = 0;
        while (*at == '\\') { slashes++; at++; }
        if (!*at) { while (slashes--) { out[n++] = '\\'; out[n++] = '\\'; } break; }
        if (*at == '"') slashes = slashes * 2 + 1;
        while (slashes--) out[n++] = '\\';
        out[n++] = *at;
    }
    out[n++] = '"'; return n;
}
typedef struct Child { struct Child *next; DWORD pid; HANDLE process; } Child;
static Child *children;
static SRWLOCK children_lock = SRWLOCK_INIT;
/* The child is given exactly its three standard handles (PROC_THREAD_ATTRIBUTE_HANDLE_LIST): an inheritable copy of
 * each, so no other handle of this process, and no other thread's spawn, reaches it. */
int posix_spawnp(pid_t *pid, const char *file, const posix_spawn_file_actions_t *actions, const posix_spawnattr_t *attributes, char *const argv[], char *const environment[]) {
    (void)attributes; (void)environment;  /* the callers pass environ: the child takes this process's environment */
    size_t size = 1;
    for (int i = 0; argv[i]; i++) size += 2 * strlen(argv[i]) + 3;
    char *line = malloc(size);
    wchar_t *wide_line = malloc((size + 1) * sizeof(wchar_t)), *program = malloc(WIDE_PATH * sizeof(wchar_t)), *name = malloc(WIDE_PATH * sizeof(wchar_t));
    int result = ENOMEM;
    HANDLE standard[3] = { NULL, NULL, NULL }, unique[3]; int count = 0;
    LPPROC_THREAD_ATTRIBUTE_LIST list = NULL;
    if (!line || !wide_line || !program || !name) goto done;
    size_t n = 0;
    for (int i = 0; argv[i]; i++) { if (i) line[n++] = ' '; n += quote(line + n, argv[i]); }
    line[n] = 0;
    result = EINVAL;
    if (!MultiByteToWideChar(CP_UTF8, 0, line, -1, wide_line, (int)size + 1) || !MultiByteToWideChar(CP_UTF8, 0, file, -1, name, WIDE_PATH)) goto done;
    if (!wcspbrk(name, L"\\/:")) {
        result = ENOENT;
        if (!SearchPathW(NULL, name, L".exe", WIDE_PATH, program, NULL)) goto done;
    } else wcscpy(program, name);
    const DWORD ids[3] = { STD_INPUT_HANDLE, STD_OUTPUT_HANDLE, STD_ERROR_HANDLE };
    for (int i = 0; i < 3; i++) {
        HANDLE from = actions && actions->standard[i] >= 0 ? handle_of(actions->standard[i]) : GetStdHandle(ids[i]);
        if (from && from != INVALID_HANDLE_VALUE && DuplicateHandle(GetCurrentProcess(), from, GetCurrentProcess(), &standard[i], 0, TRUE, DUPLICATE_SAME_ACCESS))
            unique[count++] = standard[i];
    }
    SIZE_T list_size = 0; InitializeProcThreadAttributeList(NULL, 1, 0, &list_size);
    list = malloc(list_size);
    result = ENOMEM;
    if (!list || !InitializeProcThreadAttributeList(list, 1, 0, &list_size)) { free(list); list = NULL; goto done; }
    STARTUPINFOEXW start; memset(&start, 0, sizeof start);
    start.StartupInfo.cb = sizeof start; start.StartupInfo.dwFlags = STARTF_USESTDHANDLES;
    start.StartupInfo.hStdInput = standard[0]; start.StartupInfo.hStdOutput = standard[1]; start.StartupInfo.hStdError = standard[2];
    if (count && !UpdateProcThreadAttribute(list, 0, PROC_THREAD_ATTRIBUTE_HANDLE_LIST, unique, count * sizeof(HANDLE), NULL, NULL)) { result = EINVAL; goto done; }
    start.lpAttributeList = list;
#ifndef CREATE_NO_WINDOW
#define CREATE_NO_WINDOW 0x08000000u
#endif
    DWORD create_flags = EXTENDED_STARTUPINFO_PRESENT;
    if (GetConsoleWindow() == NULL || (actions && (actions->standard[0] >= 0 || actions->standard[1] >= 0 || actions->standard[2] >= 0))) {
        create_flags |= CREATE_NO_WINDOW;
    }
    PROCESS_INFORMATION made;
    if (!CreateProcessW(program, wide_line, NULL, NULL, count > 0, create_flags, NULL, NULL, &start.StartupInfo, &made)) {
        result = errno_of(GetLastError()); goto done;
    }
    CloseHandle(made.hThread);
    Child *child = malloc(sizeof *child);
    if (!child) { TerminateProcess(made.hProcess, 1); CloseHandle(made.hProcess); result = ENOMEM; goto done; }
    child->pid = made.dwProcessId; child->process = made.hProcess;
    AcquireSRWLockExclusive(&children_lock); child->next = children; children = child; ReleaseSRWLockExclusive(&children_lock);
    *pid = (pid_t)made.dwProcessId; result = 0;
done:
    if (list) { DeleteProcThreadAttributeList(list); free(list); }
    for (int i = 0; i < 3; i++) if (standard[i]) CloseHandle(standard[i]);
    free(line); free(wide_line); free(program); free(name);
    return result;
}
pid_t waitpid(pid_t pid, int *status, int options) {
    (void)options;
    AcquireSRWLockExclusive(&children_lock);
    Child **at = &children;
    while (*at && (*at)->pid != (DWORD)pid) at = &(*at)->next;
    Child *child = *at;
    if (child) *at = child->next;
    ReleaseSRWLockExclusive(&children_lock);
    if (!child) { errno = ECHILD; return -1; }
    WaitForSingleObject(child->process, INFINITE);
    DWORD code = 0; GetExitCodeProcess(child->process, &code);
    CloseHandle(child->process); free(child);
    if (status) *status = (int)code;
    return pid;
}
/* The Linux calls the VM declares (vm/heap.giz, loop.giz, jsdate.giz, pycapi.giz), with the Linux flag values it
 * passes. Windows has no overcommit: committing the VM's 96 GiB of reserved ranges at once fails, so MAP_NORESERVE
 * memory is reserved, and a page group is committed at its first touch (lazy_fault). */
#undef mmap
#undef munmap
#undef madvise
#undef dlopen
#undef dlsym
#undef dlerror
enum { LINUX_PROT_WRITE = 2, LINUX_PROT_EXEC = 4, LINUX_MAP_FIXED = 0x10, LINUX_MAP_ANONYMOUS = 0x20,
       LINUX_MAP_NORESERVE = 0x4000, LINUX_MAP_FIXED_NOREPLACE = 0x100000, LINUX_MADV_DONTNEED = 4, LAZY_RANGES = 64,
       LAZY_COMMIT = 1 << 16 };
static struct { uintptr_t low, high; } lazy[LAZY_RANGES];
static LONG lazy_count;
static int lazy_installed;
static SRWLOCK lazy_lock = SRWLOCK_INIT;
static LONG CALLBACK lazy_fault(EXCEPTION_POINTERS *info) {
    if (info->ExceptionRecord->ExceptionCode != EXCEPTION_ACCESS_VIOLATION || info->ExceptionRecord->NumberParameters < 2)
        return EXCEPTION_CONTINUE_SEARCH;
    uintptr_t at = (uintptr_t)info->ExceptionRecord->ExceptionInformation[1];
    uintptr_t from = 0, to = 0;
    int found = 0;
    AcquireSRWLockShared(&lazy_lock);
    for (LONG i = 0; i < lazy_count; i++) {
        if (at < lazy[i].low || at >= lazy[i].high) continue;
        from = at & ~(uintptr_t)(LAZY_COMMIT - 1);
        to = from + LAZY_COMMIT;
        if (from < lazy[i].low) from = lazy[i].low;
        if (to > lazy[i].high) to = lazy[i].high;
        found = 1;
        break;
    }
    ReleaseSRWLockShared(&lazy_lock);
    if (!found) return EXCEPTION_CONTINUE_SEARCH;
    return VirtualAlloc((void *)from, to - from, MEM_COMMIT, PAGE_READWRITE) ? EXCEPTION_CONTINUE_EXECUTION
                                                                           : EXCEPTION_CONTINUE_SEARCH;
}
void *mmap(void *address, size_t length, int prot, int flags, int fd, int64_t offset) {
    (void)offset;
    if (!(flags & LINUX_MAP_ANONYMOUS) || fd != -1) { errno = ENODEV; return (void *)-1; }  /* anonymous memory only */
    int fixed = (flags & (LINUX_MAP_FIXED | LINUX_MAP_FIXED_NOREPLACE)) != 0;
    DWORD protection = (prot & LINUX_PROT_EXEC) ? PAGE_EXECUTE_READWRITE : (prot & LINUX_PROT_WRITE) ? PAGE_READWRITE : PAGE_READONLY;
    int deferred = (flags & LINUX_MAP_NORESERVE) && protection == PAGE_READWRITE;
    void *at = VirtualAlloc(address, length, deferred ? MEM_RESERVE : MEM_RESERVE | MEM_COMMIT, deferred ? PAGE_NOACCESS : protection);
    if (!at && address && !fixed) at = VirtualAlloc(NULL, length, deferred ? MEM_RESERVE : MEM_RESERVE | MEM_COMMIT, deferred ? PAGE_NOACCESS : protection);
    if (!at) { errno = (fixed && address) ? EEXIST : ENOMEM; return (void *)-1; }
    if (deferred) {
        AcquireSRWLockExclusive(&lazy_lock);
        LONG slot = -1;
        for (LONG i = 0; i < lazy_count; i++) {
            if (lazy[i].low == lazy[i].high) { slot = i; break; }
        }
        if (slot < 0) {
            if (lazy_count == LAZY_RANGES) { ReleaseSRWLockExclusive(&lazy_lock); VirtualFree(at, 0, MEM_RELEASE); errno = ENOMEM; return (void *)-1; }
            slot = lazy_count++;
        }
        if (!lazy_installed) { AddVectoredExceptionHandler(1, lazy_fault); lazy_installed = 1; }
        lazy[slot].low = (uintptr_t)at; lazy[slot].high = (uintptr_t)at + length;
        ReleaseSRWLockExclusive(&lazy_lock);
    }
    return at;
}
/* munmap of a Gizlang declaration (runtime/memory.giz): the C shim, and a deferred range in it stops committing pages. */
int munmap(void *address, size_t length) {
    uintptr_t low = (uintptr_t)address, high = low + length;
    AcquireSRWLockExclusive(&lazy_lock);
    for (LONG i = 0; i < lazy_count; i++) {
        if (lazy[i].low == lazy[i].high) continue;
        if (low <= lazy[i].low && high >= lazy[i].high) {
            lazy[i].low = 0; lazy[i].high = 0;
        } else if (low <= lazy[i].low && high > lazy[i].low) {
            lazy[i].low = high;
        } else if (low < lazy[i].high && high >= lazy[i].high) {
            lazy[i].high = low;
        } else if (low > lazy[i].low && high < lazy[i].high) {
            uintptr_t tail_high = lazy[i].high;
            lazy[i].high = low;
            LONG slot = -1;
            for (LONG j = 0; j < lazy_count; j++) {
                if (lazy[j].low == lazy[j].high) { slot = j; break; }
            }
            if (slot < 0 && lazy_count < LAZY_RANGES) slot = lazy_count++;
            if (slot >= 0) { lazy[slot].low = high; lazy[slot].high = tail_high; }
        }
    }
    while (lazy_count > 0 && lazy[lazy_count - 1].low == lazy[lazy_count - 1].high) lazy_count--;
    ReleaseSRWLockExclusive(&lazy_lock);
    return gizlang_win32_munmap(address, length);
}
/* MADV_DONTNEED for the runtime's C (win32.h) and for a Gizlang declaration (madvise below): the pages go back to the
 * system and read as zero after. In a deferred range they are decommitted (the next touch commits zero pages);
 * elsewhere they are decommitted and committed again. */
int gizlang_win32_discard(void *address, size_t length) {
    MEMORY_BASIC_INFORMATION region;
    uintptr_t at = (uintptr_t)address;
    int in_lazy = 0;
    AcquireSRWLockShared(&lazy_lock);
    for (LONG i = 0; i < lazy_count; i++) {
        if (at >= lazy[i].low && at < lazy[i].high) { in_lazy = 1; break; }
    }
    ReleaseSRWLockShared(&lazy_lock);
    if (in_lazy) return VirtualFree(address, length, MEM_DECOMMIT) ? 0 : (errno = EINVAL, -1);
    /* Each run of pages keeps its own protection, as Linux keeps it: a task stack's first page is its guard
     * (PAGE_NOACCESS), and the whole stack committed again by that page's protection was a stack no task could write
     * (a server ended at its next spawn on a spare stack given back, 2026-12-12). */
    for (uintptr_t end = at + length; at < end; at = (uintptr_t)region.BaseAddress + region.RegionSize) {
        if (!VirtualQuery((void *)at, &region, sizeof(region)) || region.State == MEM_FREE) { errno = ENOMEM; return -1; }
        size_t span = (uintptr_t)region.BaseAddress + region.RegionSize - at;
        if (span > end - at) span = end - at;
        if (region.State != MEM_COMMIT) continue;  /* reserved pages read as nothing already */
        if (!VirtualFree((void *)at, span, MEM_DECOMMIT) || !VirtualAlloc((void *)at, span, MEM_COMMIT, region.Protect)) {
            errno = EINVAL; return -1;
        }
    }
    return 0;
}
/* Memory not reserved fails with ENOMEM, as on Linux: the VM finds a free heap slot so (vm/heap.giz slotTaken), and a 0
 * here took every slot. */
int madvise(void *address, size_t length, int advice) {
    MEMORY_BASIC_INFORMATION region;
    if (!VirtualQuery(address, &region, sizeof(region)) || region.State == MEM_FREE) { errno = ENOMEM; return -1; }
    return advice == LINUX_MADV_DONTNEED ? gizlang_win32_discard(address, length) : 0;
}
int *__errno_location(void) { return _errno(); }
/* No Linux system call: an SDK module's machine_syscall links here and fails, as Native.syscall does off Linux (the
 * Wayland client of gizlang/window, which a Windows program carries but does not run). */
long syscall(long number, ...) { (void)number; errno = ENOSYS; return -1; }
/* getcontext for the VM's collector (vm/heap.giz collect), which reads every word of the buffer as a possible pointer:
 * Win64's callee-saved general registers, in its first 64 bytes. A leaf with no stack use. */
__asm__(".globl getcontext\n"
        "getcontext:\n"
        "\tmovq %rbx, 0(%rcx)\n\tmovq %rbp, 8(%rcx)\n\tmovq %rdi, 16(%rcx)\n\tmovq %rsi, 24(%rcx)\n"
        "\tmovq %r12, 32(%rcx)\n\tmovq %r13, 40(%rcx)\n\tmovq %r14, 48(%rcx)\n\tmovq %r15, 56(%rcx)\n"
        "\txorl %eax, %eax\n\tret\n");
/* A glibc struct tm: nine ints, tm_gmtoff (long) at 40 and tm_zone (char *) at 48 (vm/jsdate.giz localAt). */
void *localtime_r(const time_t *time, void *out) {
    struct tm *made = localtime(time);  /* UCRT keeps the result per thread */
    if (!made) return NULL;
    struct tm local = *made;
    memcpy(out, &local, 9 * sizeof(int));
    int64_t offset = (int64_t)_mkgmtime(&local) - (int64_t)*time;
    memcpy((char *)out + 40, &offset, 8);
    const char *zone = _tzname[local.tm_isdst > 0];
    memcpy((char *)out + 48, &zone, 8);
    return out;
}
/* open with Linux flags (vm/heap.giz), as the SDK passes them (fs.c giz_posix_open); the runtime's own calls reach
 * gizlang_win32_openat through win32.h. */
#undef open
int32_t giz_posix_open(const char *path, int32_t flags, int32_t mode);
int open(const char *path, int flags, ...) {
    int mode = 0;
    if (flags & (0x40 | O_CREAT)) { va_list rest; va_start(rest, flags); mode = va_arg(rest, int); va_end(rest); }
    return giz_posix_open(path, flags, mode);
}
int poll(struct pollfd *fds, unsigned long count, int timeout) {
    if (count == 0) { Sleep(timeout < 0 ? INFINITE : (DWORD)timeout); return 0; }
    return WSAPoll(fds, count, timeout);
}
static __thread char dl_error[512];
char *gizlang_win32_dlerror(void) { return dl_error; }
HMODULE gizlang_win32_runtime(void) {
    static HMODULE runtime;
    if (!runtime) {
        HMODULE found = NULL;
        GetModuleHandleExW(GET_MODULE_HANDLE_EX_FLAG_FROM_ADDRESS | GET_MODULE_HANDLE_EX_FLAG_UNCHANGED_REFCOUNT,
            (LPCWSTR)(void *)gizlang_win32_runtime, &found);
        runtime = found ? found : GetModuleHandleW(NULL);
    }
    return runtime;
}
/* PATH loaded, and its imports from the runtime bound: each name in gizlang_unit_import_names to its slot, the
 * pointer that the DLL's dllimport references load. A missing name fails the load as an undefined symbol does on ELF;
 * a unit of another toolchain names a gizlang_toolchain_KEY this runtime does not export. */
void *gizlang_win32_dlopen(const char *path, int flags) {
    (void)flags;
    if (!path) return (void *)gizlang_win32_runtime();
    /* UTF-8 with either separator; LOAD_WITH_ALTERED_SEARCH_PATH is only valid for paths with a directory. */
    wchar_t wide[WIDE_PATH];
    if (!MultiByteToWideChar(CP_UTF8, 0, path, -1, wide, WIDE_PATH)) { snprintf(dl_error, sizeof dl_error, "%s: bad path", path); return NULL; }
    int has_dir = 0;
    for (wchar_t *at = wide; *at; at++) {
        if (*at == L'/') *at = L'\\';
        if (*at == L'\\') has_dir = 1;
    }
    HMODULE library = LoadLibraryExW(wide, NULL, has_dir ? LOAD_WITH_ALTERED_SEARCH_PATH : 0);
    if (!library) { snprintf(dl_error, sizeof dl_error, "%s: Windows error %lu", path, GetLastError()); return NULL; }
    const int64_t *count = (const int64_t *)(void *)GetProcAddress(library, "gizlang_unit_import_count");
    const char *const *names = (const char *const *)(void *)GetProcAddress(library, "gizlang_unit_import_names");
    void **const *slots = (void **const *)(void *)GetProcAddress(library, "gizlang_unit_import_slots");
    if (!count || !names || !slots) return library;
    HMODULE program = gizlang_win32_runtime();
    for (int64_t at = 0; at < *count; at++) {
        void *found = (void *)GetProcAddress(program, names[at]);
        if (!found) {
            snprintf(dl_error, sizeof dl_error, "%s: undefined symbol: %s", path, names[at]);
            FreeLibrary(library); return NULL;
        }
        *slots[at] = found;
    }
    return library;
}
void *dlopen(const char *path, int flags) { return gizlang_win32_dlopen(path, flags); }
void *dlsym(void *library, const char *name) { return gizlang_win32_dlsym(library, name); }
char *dlerror(void) { return gizlang_win32_dlerror(); }
#endif
