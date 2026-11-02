// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

/* TLS over a TCP stream of gizlang:system, behind gizlang:tls (sdk/net/tls.giz).
 *
 * The Gizlang TLS engines of sdk/net/tls.giz are the one TLS of every target. This file reaches them by name
 * (compiler/native_module.giz runtimeEntry) and runs their records through the stream's own transport
 * (runtime/stream.h), so a handshake, read or write suspends only the calling task and cancellation behaves as on
 * any stream. Once the handshake succeeds the engine becomes the stream's layer; the program keeps using the same
 * Stream. It also holds the system's roots: a bundle file on Linux, the ROOT store on Windows, and on macOS the
 * system's own trust decision (SecTrust) on the server's chain.
 *
 * Failures are IoError codes: GIZLANG_TLS_VERIFY - (X509 verify result) when the peer's certificate is rejected,
 * GIZLANG_TLS_PROTOCOL - (TLS alert) otherwise. The QUIC server of gizlang:http3 is OpenSSL's, loaded at its first
 * listener; no program links OpenSSL. */
#include "stream.h"
#include "runtime.h"
#ifdef _WIN32
#include "win32.h"
#include <wincrypt.h>
#else
#include <arpa/inet.h>
#include <dirent.h>
#include <errno.h>
#include <fcntl.h>
#include <sys/stat.h>
#include <unistd.h>
#endif
#include <limits.h>
#include <stdbool.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <uv.h>
enum { GIZLANG_TLS_PROTOCOL = -46000, GIZLANG_TLS_VERIFY = -47000, GIZLANG_TLS_LAST = -47999 };
/* Server names: other credentials that answer for a name (RFC 6066 server_name) a client asks for. A name is exact or "*.suffix" (one label or
 * more before the suffix). They are looked up by id at each handshake, so a renewal of either credentials is seen at once. */
typedef struct Alias { char *pattern; int64_t id; struct Alias *next; } Alias;
static int fold(int c){return c>='A'&&c<='Z'?c+32:c;}
static int name_matches(const char *pattern,const char *name){
    size_t length=strlen(name);
    if(pattern[0]=='*'&&pattern[1]=='.'){
        size_t tail=strlen(pattern+1);if(length<=tail)return 0;name+=length-tail;pattern++;
    }
    for(;*pattern&&*name;pattern++,name++)if(fold((unsigned char)*pattern)!=fold((unsigned char)*name))return 0;
    return *pattern==0&&*name==0;
}
/* Sets (OTHER > 0) or drops (0) the alias PATTERN of LIST, which takes PATTERN when it adds it: 0 or UV_ENOMEM. */
static int64_t alias_set(Alias **list,char **pattern,int64_t other){
    Alias **link=list;while(*link&&strcmp((*link)->pattern,*pattern)!=0)link=&(*link)->next;
    if(!other){if(*link){Alias *gone=*link;*link=gone->next;free(gone->pattern);free(gone);}return 0;}
    if(*link){(*link)->id=other;return 0;}
    Alias *added=calloc(1,sizeof(*added));if(!added)return UV_ENOMEM;
    added->pattern=*pattern;*pattern=NULL;added->id=other;added->next=*list;*list=added;return 0;
}
static void aliases_free(Alias **list){
    while(*list){Alias *gone=*list;*list=gone->next;free(gone->pattern);free(gone);}
}
#ifdef __APPLE__
/* The C interface of CoreFoundation and Security that native trust uses, as Apple documents it. The release SDK stub
 * has no headers of these frameworks; it links them through TBD stubs (tools/macos). */
typedef const void *CFTypeRef; typedef const struct __CFAllocator *CFAllocatorRef; typedef long CFIndex;
typedef unsigned char Boolean; typedef int32_t OSStatus; typedef uint32_t CFStringEncoding;
typedef const struct __CFData *CFDataRef; typedef const struct __CFString *CFStringRef; typedef struct __CFError *CFErrorRef;
typedef struct __CFArray *CFMutableArrayRef; typedef struct CFArrayCallBacks CFArrayCallBacks;
typedef struct __SecCertificate *SecCertificateRef; typedef struct __SecPolicy *SecPolicyRef; typedef struct __SecTrust *SecTrustRef;
#define kCFAllocatorDefault ((CFAllocatorRef)NULL)
enum { kCFStringEncodingUTF8 = 0x08000100, errSecSuccess = 0 };
extern const CFArrayCallBacks kCFTypeArrayCallBacks;
void CFRelease(CFTypeRef value);
CFDataRef CFDataCreate(CFAllocatorRef allocator, const uint8_t *bytes, CFIndex length);
CFMutableArrayRef CFArrayCreateMutable(CFAllocatorRef allocator, CFIndex capacity, const CFArrayCallBacks *callBacks);
void CFArrayAppendValue(CFMutableArrayRef array, const void *value);
CFStringRef CFStringCreateWithCString(CFAllocatorRef allocator, const char *text, CFStringEncoding encoding);
SecCertificateRef SecCertificateCreateWithData(CFAllocatorRef allocator, CFDataRef data);
SecPolicyRef SecPolicyCreateSSL(Boolean server, CFStringRef hostname);
OSStatus SecTrustCreateWithCertificates(CFTypeRef certificates, CFTypeRef policies, SecTrustRef *trust);
OSStatus SecTrustSetNetworkFetchAllowed(SecTrustRef trust, Boolean allowFetch);
bool SecTrustEvaluateWithError(SecTrustRef trust, CFErrorRef *error);
#endif
/* The engine entries of sdk/net/tls.giz. They are weak: the shared runtime holds this file, and a program that does
 * not import gizlang:tls defines none of them (it never calls them either). */
#ifdef _WIN32
#define ENGINE_ENTRY
#else
#define ENGINE_ENTRY __attribute__((weak))
#endif
ENGINE_ENTRY int64_t gizlang_tls_begin(int32_t *, Gizlang_Context *, int64_t host, int64_t host_length, int64_t authority,
                          int64_t authority_length, int64_t system, int64_t system_length, int64_t now, int64_t random,
                          int64_t unchecked);
ENGINE_ENTRY int64_t gizlang_tls_accept(int32_t *, Gizlang_Context *, int64_t chain, int64_t chain_length, int64_t key,
                           int64_t key_length, int64_t staple, int64_t staple_length, int64_t random, int64_t named);
ENGINE_ENTRY int64_t gizlang_tls_name(int32_t *, Gizlang_Context *, int64_t id, int64_t into, int64_t limit);
ENGINE_ENTRY int64_t gizlang_tls_choose(int32_t *, Gizlang_Context *, int64_t id, int64_t chain, int64_t chain_length, int64_t key,
                           int64_t key_length, int64_t staple, int64_t staple_length);
ENGINE_ENTRY int64_t gizlang_tls_check(int32_t *, Gizlang_Context *, int64_t chain, int64_t chain_length, int64_t key,
                          int64_t key_length);
ENGINE_ENTRY int64_t gizlang_tls_output(int32_t *, Gizlang_Context *, int64_t id, int64_t into, int64_t limit);
ENGINE_ENTRY int64_t gizlang_tls_feed(int32_t *, Gizlang_Context *, int64_t id, int64_t from, int64_t length);
ENGINE_ENTRY int64_t gizlang_tls_plain(int32_t *, Gizlang_Context *, int64_t id, int64_t into, int64_t limit);
ENGINE_ENTRY int64_t gizlang_tls_describe(int32_t *, Gizlang_Context *, int64_t id, int64_t into, int64_t limit);
ENGINE_ENTRY int64_t gizlang_tls_send(int32_t *, Gizlang_Context *, int64_t id, int64_t from, int64_t length);
ENGINE_ENTRY int64_t gizlang_tls_end(int32_t *, Gizlang_Context *, int64_t id, int64_t close);
ENGINE_ENTRY int64_t gizlang_tls_eof(int32_t *, Gizlang_Context *, int64_t id);
ENGINE_ENTRY int64_t gizlang_tls_peer(int32_t *, Gizlang_Context *, int64_t id, int64_t index, int64_t into, int64_t limit);
ENGINE_ENTRY int64_t gizlang_tls_verdict(int32_t *, Gizlang_Context *, int64_t id, int64_t verify);
/* A handshake ends within HANDSHAKE_MS whatever each wait's timeout: a peer that sends a byte at a time holds no
 * engine longer. */
enum { CHUNK = 16384, ENGINE_OPEN = 1, ENGINE_ENDED = 2, ENGINE_NAMED = 3, MOST_ROOTS_BYTES = 4 << 20, MOST_PEM_BYTES = 65536,
       MOST_AUTHORITY_BYTES = 65536, HANDSHAKE_MS = 30000, UNTRUSTED = 27 };
typedef struct Engine {
    int64_t id;
    struct Gizlang_WorldServices *world;  /* the World whose table holds the engine */
    uint8_t *plain; int64_t start, end, capacity;
    int64_t ended;                        /* ENGINE_ENDED or a failure code once the engine stopped */
    int64_t credentials;                  /* a server's, whose aliases answer the name its client asks for */
    int64_t handshaking;                  /* the handshake's deadline is on the stream */
    int64_t unchecked;                    /* a client whose caller judges the server (Node's rejectUnauthorized) */
#ifdef __APPLE__
    int64_t native;                       /* a client that SecTrust judges, for the name in `host` */
    char host[256];
#endif
    struct Engine *next;                  /* in `released` */
} Engine;
/* Engines whose streams ended. A release has no context to call Gizlang, so the next engine of the same World frees
 * their slots. The lock also guards the credentials below. */
static Engine *released;
static uv_mutex_t engines_lock;
static uv_once_t engines_once = UV_ONCE_INIT;
/* The system's roots, read once per process: Gizlang parses them once per World. PEM text, or DER certificates one
 * after another (the Windows ROOT store). macOS has none here: SecTrust decides (darwin_judge). */
static char *system_roots; static int64_t system_roots_length;
#if !defined(_WIN32) && !defined(__APPLE__)
/* Appends the file at PATH to the roots: how many bytes it added. */
static int64_t roots_file(const char *path) {
    int fd = open(path, O_RDONLY | O_CLOEXEC);
    if (fd < 0) return 0;
    int64_t before = system_roots_length;
    while (system_roots_length < MOST_ROOTS_BYTES) {
        ssize_t count = read(fd, system_roots + system_roots_length, (size_t)(MOST_ROOTS_BYTES - system_roots_length));
        if (count <= 0) break;
        system_roots_length += count;
    }
    close(fd);
    // A newline keeps the next file's first line apart from a last line without one.
    if (system_roots_length > before && system_roots_length < MOST_ROOTS_BYTES) system_roots[system_roots_length++] = '\n';
    return system_roots_length - before;
}
/* Appends each regular file of the folder at PATH (SSL_CERT_DIR). */
static void roots_folder(const char *path) {
    DIR *folder = opendir(path);
    if (!folder) return;
    char file[4096]; struct stat about; struct dirent *entry;
    while ((entry = readdir(folder)) && system_roots_length < MOST_ROOTS_BYTES) {
        if (entry->d_name[0] == '.') continue;
        if (snprintf(file, sizeof file, "%s/%s", path, entry->d_name) >= (int)sizeof file) continue;
        if (stat(file, &about) == 0 && S_ISREG(about.st_mode)) roots_file(file);
    }
    closedir(folder);
}
#endif
static void engines_init(void) {
    uv_mutex_init(&engines_lock);
    system_roots = malloc(MOST_ROOTS_BYTES);
    if (!system_roots) return;
#ifdef _WIN32
    HCERTSTORE store = CertOpenSystemStoreW(0, L"ROOT");
    const CERT_CONTEXT *at = NULL;
    while (store && (at = CertEnumCertificatesInStore(store, at))) {
        if (at->cbCertEncoded > (DWORD)(MOST_ROOTS_BYTES - system_roots_length)) continue;
        memcpy(system_roots + system_roots_length, at->pbCertEncoded, at->cbCertEncoded);
        system_roots_length += at->cbCertEncoded;
    }
    if (store) CertCloseStore(store, 0);
#elif !defined(__APPLE__)
    // SSL_CERT_FILE or SSL_CERT_DIR wins, as with OpenSSL; else the first bundle the distribution has.
    const char *file = getenv("SSL_CERT_FILE"), *folder = getenv("SSL_CERT_DIR");
    if (file || folder) {
        if (file) roots_file(file);
        if (folder) roots_folder(folder);
        return;
    }
    static const char *const bundles[] = {
        "/etc/ssl/certs/ca-certificates.crt", "/etc/pki/tls/certs/ca-bundle.crt", "/etc/ssl/ca-bundle.pem",
        "/etc/pki/tls/cacert.pem", "/etc/pki/ca-trust/extracted/pem/tls-ca-bundle.pem", "/etc/ssl/cert.pem",
    };
    for (size_t at = 0; at < sizeof bundles / sizeof bundles[0] && !roots_file(bundles[at]); at++) {}
#endif
}
static int64_t engine_flush(int32_t *status, Gizlang_Context *context, Engine *engine, int64_t handle) {
    char chunk[CHUNK];
    for (;;) {
        int64_t count = gizlang_tls_output(status, context, engine->id, (int64_t)(uintptr_t)chunk, CHUNK);
        if (*status || count == 0) return 0;
        int64_t sent = gizlang_stream_transmit(status, context, handle, chunk, count);
        if (*status) return 0;
        if (sent < 0) return sent;
    }
}
/* Gives the engine LENGTH bytes of the peer, sends what it answers and keeps the plaintext it opened: the engine's
 * progress (gizlang_tls_feed), or a negative code. */
static int64_t engine_choose(int32_t *status, Gizlang_Context *context, Engine *engine);
static int64_t engine_feed(int32_t *status, Gizlang_Context *context, Engine *engine, int64_t handle, const char *data, int64_t length) {
    int64_t progress = gizlang_tls_feed(status, context, engine->id, (int64_t)(uintptr_t)data, length);
    if (!*status && progress == ENGINE_NAMED) progress = engine_choose(status, context, engine);
    if (*status) return 0;
    int64_t error = engine_flush(status, context, engine, handle);
    if (*status) return 0;
    for (;;) {
        if (engine->start > 0 && engine->start == engine->end) engine->start = engine->end = 0;
        if (engine->capacity - engine->end < CHUNK) {
            int64_t capacity = engine->capacity ? engine->capacity * 2 : 2 * CHUNK;
            uint8_t *grown = realloc(engine->plain, (size_t)capacity);
            if (!grown) { *status = GIZLANG_FAULT_MEMORY; return 0; }
            engine->plain = grown; engine->capacity = capacity;
        }
        int64_t count = gizlang_tls_plain(status, context, engine->id, (int64_t)(uintptr_t)(engine->plain + engine->end),
                                          engine->capacity - engine->end);
        if (*status) return 0;
        if (count == 0) break;
        engine->end += count;
    }
    if (progress < 0 || progress == ENGINE_ENDED) engine->ended = progress;
    if (engine->handshaking && progress != 0 && progress != ENGINE_NAMED) {
        engine->handshaking = 0; gizlang_stream_until(status, handle, 0);
    }
    return error < 0 ? error : progress;
}
static int64_t engine_read(int32_t *status, Gizlang_Context *context, void *state, int64_t handle, void *into, int64_t limit) {
    Engine *engine = state;
    char chunk[CHUNK];
    while (engine->start == engine->end) {
        if (engine->ended) return engine->ended == ENGINE_ENDED ? 0 : engine->ended;
        int64_t count = gizlang_stream_receive(status, context, handle, chunk, CHUNK);
        if (*status) return 0;
        if (count < 0) return count;
        /* A peer that closes without close_notify between records ends a read like a clean end (as most servers do);
         * one that stops inside a record cut the stream. */
        if (count == 0) {
            int64_t end = gizlang_tls_eof(status, context, engine->id);
            if (!*status && end < 0) engine->ended = end;
            return *status ? 0 : end;
        }
        int64_t progress = engine_feed(status, context, engine, handle, chunk, count);
        if (*status) return 0;
        if (progress < 0 && engine->start == engine->end) return progress;
    }
    int64_t count = engine->end - engine->start < limit ? engine->end - engine->start : limit;
    memcpy(into, engine->plain + engine->start, (size_t)count);
    engine->start += count;
    return count;
}
static int64_t engine_write(int32_t *status, Gizlang_Context *context, void *state, int64_t handle, const void *data, int64_t length) {
    Engine *engine = state;
    if (engine->ended) return engine->ended < 0 ? engine->ended : UV_EPIPE;
    int64_t sent = gizlang_tls_send(status, context, engine->id, (int64_t)(uintptr_t)data, length);
    if (*status) return 0;
    if (!sent) return UV_EPIPE;
    int64_t error = engine_flush(status, context, engine, handle);
    return *status ? 0 : error < 0 ? error : length;
}
static void engine_finish(int32_t *status, Gizlang_Context *context, void *state, int64_t handle) {
    Engine *engine = state;
    gizlang_tls_end(status, context, engine->id, 1);
    if (!*status) engine_flush(status, context, engine, handle);
}
static void engine_release(void *state) {
    Engine *engine = state;
    free(engine->plain); engine->plain = NULL;
    uv_mutex_lock(&engines_lock); engine->next = released; released = engine; uv_mutex_unlock(&engines_lock);
}
static int engine_pending(void *state) { Engine *engine = state; return engine->start < engine->end; }
static const char *engine_describe(int64_t code) {
    static const struct { int64_t code; const char *text; } texts[] = {
        {GIZLANG_TLS_VERIFY - 9, "certificate is not yet valid"},
        {GIZLANG_TLS_VERIFY - 10, "certificate has expired"},
        {GIZLANG_TLS_VERIFY - 18, "self-signed certificate"},
        {GIZLANG_TLS_VERIFY - 19, "self-signed certificate in certificate chain"},
        {GIZLANG_TLS_VERIFY - 20, "unable to get local issuer certificate"},
        {GIZLANG_TLS_VERIFY - 22, "certificate chain too long"},
        {GIZLANG_TLS_VERIFY - 26, "unsupported certificate purpose"},
        {GIZLANG_TLS_VERIFY - UNTRUSTED, "certificate not trusted"},
        {GIZLANG_TLS_VERIFY - 62, "hostname mismatch"},
        {GIZLANG_TLS_PROTOCOL - 10, "unexpected message"}, {GIZLANG_TLS_PROTOCOL - 20, "bad record mac"},
        {GIZLANG_TLS_PROTOCOL - 22, "record overflow"}, {GIZLANG_TLS_PROTOCOL - 40, "handshake failure"},
        {GIZLANG_TLS_PROTOCOL - 42, "bad certificate"}, {GIZLANG_TLS_PROTOCOL - 47, "illegal parameter"},
        {GIZLANG_TLS_PROTOCOL - 50, "decode error"}, {GIZLANG_TLS_PROTOCOL - 51, "decrypt error"},
        {GIZLANG_TLS_PROTOCOL - 70, "protocol version"}, {GIZLANG_TLS_PROTOCOL - 86, "inappropriate fallback"},
        {GIZLANG_TLS_PROTOCOL - 109, "missing extension"}, {GIZLANG_TLS_PROTOCOL - 110, "unsupported extension"},
    };
    for (size_t at = 0; at < sizeof texts / sizeof texts[0]; at++) if (texts[at].code == code) return texts[at].text;
    return "TLS handshake failed";
}
static const Gizlang_StreamLayer engine_layer = {
    engine_read, engine_write, engine_finish, engine_release, engine_describe, GIZLANG_TLS_PROTOCOL, GIZLANG_TLS_LAST,
    engine_pending,
};
/* Frees the slots of this World's ended engines. */
static void engines_drain(int32_t *status, Gizlang_Context *context) {
    uv_mutex_lock(&engines_lock);
    Engine **link = &released, *mine = NULL;
    while (*link) {
        Engine *at = *link;
        if (at->world == context->world_services) { *link = at->next; at->next = mine; mine = at; } else link = &at->next;
    }
    uv_mutex_unlock(&engines_lock);
    while (mine) {
        Engine *next = mine->next;
        if (!*status) gizlang_tls_end(status, context, mine->id, 0);
        free(mine);
        mine = next;
    }
}
#ifdef __APPLE__
enum { MOST_PEER_CERTIFICATES = 32, MOST_PEER_CERTIFICATE_BYTES = 65536 };
/* Runs only on the common libuv worker: no World, Task or Gizlang call crosses into it. */
static int32_t darwin_evaluate(void *data) {
    CFErrorRef error = NULL;
    Boolean accepted = SecTrustEvaluateWithError((SecTrustRef)data, &error);
    if (error) CFRelease(error);
    return accepted ? 0 : GIZLANG_TLS_VERIFY - UNTRUSTED;
}
/* The system's judgment (SecTrust, no network fetch) of the chain the server of client ENGINE sent, for its name unless
 * the client is unchecked: 0, GIZLANG_TLS_VERIFY - UNTRUSTED, or the error that stopped the wait. Native trust is a
 * policy decision, not a copied root store. */
static int64_t darwin_judge(int32_t *status, Gizlang_Context *context, Engine *engine) {
    CFMutableArrayRef chain = CFArrayCreateMutable(kCFAllocatorDefault, 0, &kCFTypeArrayCallBacks);
    uint8_t *der = malloc(MOST_PEER_CERTIFICATE_BYTES);
    if (!chain || !der) { if (chain) CFRelease(chain); free(der); *status = GIZLANG_FAULT_MEMORY; return 0; }
    int ready = 1;
    for (int64_t index = 0; ready && index < MOST_PEER_CERTIFICATES; index++) {
        int64_t size = gizlang_tls_peer(status, context, engine->id, index, (int64_t)(uintptr_t)der, MOST_PEER_CERTIFICATE_BYTES);
        if (*status || size == 0) break;
        CFDataRef data = size <= MOST_PEER_CERTIFICATE_BYTES ? CFDataCreate(kCFAllocatorDefault, der, size) : NULL;
        SecCertificateRef value = data ? SecCertificateCreateWithData(kCFAllocatorDefault, data) : NULL;
        if (data) CFRelease(data);
        if (value) { CFArrayAppendValue(chain, value); CFRelease(value); } else ready = 0;
    }
    free(der);
    CFStringRef name = engine->unchecked ? NULL : CFStringCreateWithCString(kCFAllocatorDefault, engine->host, kCFStringEncodingUTF8);
    SecPolicyRef policy = ready && !*status && (engine->unchecked || name) ? SecPolicyCreateSSL(true, name) : NULL;
    if (name) CFRelease(name);
    SecTrustRef trust = NULL;
    if (policy && SecTrustCreateWithCertificates(chain, policy, &trust) != errSecSuccess) { if (trust) CFRelease(trust); trust = NULL; }
    if (trust && SecTrustSetNetworkFetchAllowed(trust, false) != errSecSuccess) { CFRelease(trust); trust = NULL; }
    CFRelease(chain); if (policy) CFRelease(policy);
    int64_t judged = GIZLANG_TLS_VERIFY - UNTRUSTED;
    if (trust && !*status) judged = gizlang_native_work(status, context, darwin_evaluate, trust);
    if (trust) CFRelease(trust);
    return *status ? 0 : judged;
}
#endif
/* Runs the handshake of ENGINE over HANDLE and installs the layer: 0 or a negative code. A lazy server's handshake runs
 * in its first read instead. */
static int64_t engine_start(int32_t *status, Gizlang_Context *context, int64_t handle, Engine *engine, int64_t lazy) {
    engine->handshaking = 1; gizlang_stream_until(status, handle, gizlang_clock_ms() + HANDSHAKE_MS);
    int64_t progress = lazy ? ENGINE_OPEN : engine_flush(status, context, engine, handle);
    char chunk[CHUNK];
    while (!*status && progress == 0) {
        int64_t count = gizlang_stream_receive(status, context, handle, chunk, CHUNK);
        if (*status) break;
        progress = count < 0 ? count : count == 0 ? UV_ECONNRESET : engine_feed(status, context, engine, handle, chunk, count);
    }
#ifdef __APPLE__
    // The judgment comes before the layer: no plaintext of an untrusted server reaches the program.
    if (!*status && progress == ENGINE_OPEN && engine->native) {
        int64_t judged = darwin_judge(status, context, engine);
        if (!*status && judged != 0 && judged != GIZLANG_TLS_VERIFY - UNTRUSTED) progress = judged;
        else if (!*status && engine->unchecked) gizlang_tls_verdict(status, context, engine->id, judged ? UNTRUSTED : 0);
        else if (!*status && judged) progress = judged;
    }
#endif
    if (!*status && progress == ENGINE_OPEN) progress = gizlang_stream_layer(status, handle, &engine_layer, engine);
    if (*status || progress != 0) {
        if (!*status) gizlang_stream_until(status, handle, 0);
        if (!*status) gizlang_tls_end(status, context, engine->id, 0);
        free(engine->plain); free(engine);
        return *status ? 0 : progress == ENGINE_ENDED ? UV_ECONNRESET : progress;
    }
    return 0;
}
static int64_t engine_client(int32_t *status, Gizlang_Context *context, int64_t handle, int64_t host_address,
                             int64_t host_length, int64_t authority, int64_t authority_length, int64_t unchecked) {
    // A checked client needs a name; an unchecked one may send none (SNI only).
    if (host_length < !unchecked || host_length > 255 || authority_length < 0 || authority_length > MOST_AUTHORITY_BYTES
        || memchr((const void *)(uintptr_t)host_address, 0, (size_t)host_length)) return UV_EINVAL;
    uv_once(&engines_once, engines_init);
    engines_drain(status, context);
    if (*status) return 0;
    uint8_t random[64];
    int error = uv_random(NULL, NULL, random, sizeof random, 0, NULL);
    if (error) return error;
    uv_timeval64_t now;
    error = uv_gettimeofday(&now);
    if (error) return error;
    Engine *engine = calloc(1, sizeof *engine);
    if (!engine) return UV_ENOMEM;
    engine->world = context->world_services; engine->unchecked = unchecked;
    int64_t judged = unchecked;
#ifdef __APPLE__
    // Without an authority, SecTrust judges the server once the handshake is done; the engine checks all but its chain.
    engine->native = authority_length == 0; judged = unchecked || engine->native;
    memcpy(engine->host, (const void *)(uintptr_t)host_address, (size_t)host_length); engine->host[host_length] = 0;
#endif
    engine->id = gizlang_tls_begin(status, context, host_address, host_length, authority, authority_length,
                                   (int64_t)(uintptr_t)system_roots, system_roots_length,
                                   now.tv_sec * 1000 + now.tv_usec / 1000, (int64_t)(uintptr_t)random, judged);
    if (*status || engine->id == 0) { free(engine); return *status ? 0 : GIZLANG_TLS_VERIFY - 20; }
    return engine_start(status, context, handle, engine, 0);
}
int64_t gizlang_tls_client(int32_t *status, Gizlang_Context *context, int64_t handle, int64_t host_address, int64_t host_length,
                           int64_t authority, int64_t authority_length) {
    return engine_client(status, context, handle, host_address, host_length, authority, authority_length, 0);
}
int64_t gizlang_tls_client_unchecked(int32_t *status, Gizlang_Context *context, int64_t handle, int64_t name_address, int64_t name_length,
                                     int64_t authority, int64_t authority_length) {
    return engine_client(status, context, handle, name_address, name_length, authority, authority_length, 1);
}
void gizlang_tls_session(int32_t *status, Gizlang_Context *context, int64_t handle, Gizlang_OwnedSlice *out) {
    out->address = 0; out->length = 0;
    Engine *engine = gizlang_stream_layer_state(status, handle, &engine_layer);
    if (!engine) return;
    int64_t length = gizlang_tls_describe(status, context, engine->id, 0, 0);
    if (*status || length <= 0) return;
    unsigned char *copy = gizlang_buffer_allocate(context, (uint64_t)length);
    if (!copy) { *status = GIZLANG_FAULT_MEMORY; return; }
    gizlang_tls_describe(status, context, engine->id, (int64_t)(uintptr_t)copy, length);
    if (!*status) *out = (Gizlang_OwnedSlice){(uint64_t)(uintptr_t)copy, length};
}
/* Credentials keep their PEM bytes, and each handshake parses them in its own World: an engine is a World's value. A
 * handshake holds a reference to the bytes it started with, so a replacement never alters it. The bytes are the chain,
 * the key and the OCSP answer to staple (none: 0 bytes); a new answer comes with a copy. */
typedef struct Pem { int64_t refs, chain_length, key_length, staple_length; char data[]; } Pem;
static char *pem_staple(Pem *pem) { return pem->data + pem->chain_length + pem->key_length; }
static Pem *pem_new(int64_t chain, int64_t chain_length, int64_t key, int64_t key_length, int64_t staple,
                    int64_t staple_length) {
    Pem *pem = malloc(sizeof *pem + (size_t)(chain_length + key_length + staple_length));
    if (!pem) return NULL;
    pem->refs = 1; pem->chain_length = chain_length; pem->key_length = key_length; pem->staple_length = staple_length;
    memcpy(pem->data, (const void *)(uintptr_t)chain, (size_t)chain_length);
    memcpy(pem->data + chain_length, (const void *)(uintptr_t)key, (size_t)key_length);
    if (staple_length) memcpy(pem->data + chain_length + key_length, (const void *)(uintptr_t)staple, (size_t)staple_length);
    return pem;
}
typedef struct Credentials {
    Gizlang_TaskDefer end; int64_t id; Pem *pem;
    uint64_t generation;  /* how often the credentials were replaced: a QUIC listener takes the new certificate */
    Alias *aliases;  /* the names that other credentials answer for */
    struct Credentials *next;
} Credentials;
static Credentials *credentials_head;
static int64_t credentials_id;
static void pem_release(Pem *pem) {
    uv_mutex_lock(&engines_lock); int64_t refs = --pem->refs; uv_mutex_unlock(&engines_lock);
    if (!refs) free(pem);
}
static void credentials_end(Gizlang_Context *context, Gizlang_TaskDefer *end) {
    (void)context; Credentials *value = (Credentials *)end;
    uv_mutex_lock(&engines_lock);
    Credentials **at = &credentials_head; while (*at && *at != value) at = &(*at)->next;
    if (*at) *at = value->next;
    uv_mutex_unlock(&engines_lock);
    aliases_free(&value->aliases); pem_release(value->pem); free(value);
}
/* Credentials CREDENTIALS answer for NAME with credentials OTHER (0: no longer). */
int64_t gizlang_tls_alias(int32_t *status, Gizlang_Context *context, int64_t credentials, int64_t name_address, int64_t name_length, int64_t other) {
    (void)context; uv_once(&engines_once, engines_init);
    if (name_length <= 0 || name_length > 253) return UV_EINVAL;
    char *pattern = malloc((size_t)name_length + 1);
    if (!pattern) { *status = GIZLANG_FAULT_MEMORY; return 0; }
    memcpy(pattern, (const void *)(uintptr_t)name_address, (size_t)name_length); pattern[name_length] = 0;
    uv_mutex_lock(&engines_lock);
    Credentials *at = credentials_head; while (at && at->id != credentials) at = at->next;
    Credentials *target = credentials_head; while (target && target->id != other) target = target->next;
    int64_t result = !at || (other && !target) ? UV_EINVAL : alias_set(&at->aliases, &pattern, other);
    uv_mutex_unlock(&engines_lock); free(pattern);
    return result;
}
/* The credentials CREDENTIALS' bytes with a reference, or NULL (a task fault) when there are none. */
static Pem *pem_of(int32_t *status, int64_t credentials) {
    uv_once(&engines_once, engines_init);
    uv_mutex_lock(&engines_lock);
    Credentials *at = credentials_head; while (at && at->id != credentials) at = at->next;
    Pem *pem = at ? at->pem : NULL;
    if (pem) pem->refs++;
    uv_mutex_unlock(&engines_lock);
    if (!pem) *status = GIZLANG_FAULT_TASK;
    return pem;
}
/* The PEM chain of credentials CREDENTIALS: sdk/net/tls.giz builds and checks their OCSP request and answer. */
void gizlang_tls_chain(int32_t *status, Gizlang_Context *context, int64_t credentials, Gizlang_OwnedSlice *out) {
    out->address = 0; out->length = 0;
    Pem *pem = pem_of(status, credentials);
    if (!pem) return;
    unsigned char *copy = gizlang_buffer_allocate(context, (uint64_t)pem->chain_length);
    if (copy) { memcpy(copy, pem->data, (size_t)pem->chain_length); *out = (Gizlang_OwnedSlice){(uint64_t)(uintptr_t)copy, pem->chain_length}; }
    else *status = GIZLANG_FAULT_MEMORY;
    pem_release(pem);
}
/* Keeps the OCSP answer at ADDRESS, which sdk/net/tls.giz checked against the PEM chain at CHAIN, for stapling: 0, or
 * UV_EAGAIN when the credentials were replaced since. */
int64_t gizlang_tls_ocsp_staple(int32_t *status, Gizlang_Context *context, int64_t credentials, int64_t address, int64_t length,
                                int64_t chain, int64_t chain_length) {
    (void)context;
    Pem *pem = pem_of(status, credentials);
    if (!pem) return 0;
    Pem *stapled = NULL;
    if (pem->chain_length == chain_length && memcmp(pem->data, (const void *)(uintptr_t)chain, (size_t)chain_length) == 0) {
        stapled = pem_new((int64_t)(uintptr_t)pem->data, pem->chain_length, (int64_t)(uintptr_t)(pem->data + pem->chain_length),
                          pem->key_length, address, length);
        if (!stapled) { pem_release(pem); *status = GIZLANG_FAULT_MEMORY; return 0; }
    }
    int64_t result = UV_EAGAIN;
    uv_mutex_lock(&engines_lock);
    Credentials *at = credentials_head; while (at && at->id != credentials) at = at->next;
    // Only the bytes the answer was checked against take it: a replacement in between keeps its own.
    if (stapled && at && at->pem == pem) { at->pem = stapled; stapled = NULL; pem->refs--; result = 0; }
    uv_mutex_unlock(&engines_lock);
    if (stapled) free(stapled);
    pem_release(pem);
    return result;
}
/* The server ENGINE paused at the name its client asked for: it goes on with the credentials of the alias that answers
 * for the name, or with its own. Its progress, as gizlang_tls_feed's. */
static int64_t engine_choose(int32_t *status, Gizlang_Context *context, Engine *engine) {
    char name[256];
    int64_t length = gizlang_tls_name(status, context, engine->id, (int64_t)(uintptr_t)name, (int64_t)sizeof name - 1);
    if (*status) return 0;
    Pem *pem = NULL;
    if (length < (int64_t)sizeof name) {
        name[length] = 0;
        uv_mutex_lock(&engines_lock);
        Credentials *at = credentials_head; while (at && at->id != engine->credentials) at = at->next;
        for (Alias *a = at ? at->aliases : NULL; a && !pem; a = a->next) {
            if (!name_matches(a->pattern, name)) continue;
            Credentials *target = credentials_head; while (target && target->id != a->id) target = target->next;
            if (target) { pem = target->pem; pem->refs++; }
        }
        uv_mutex_unlock(&engines_lock);
    }
    int64_t progress = gizlang_tls_choose(status, context, engine->id, pem ? (int64_t)(uintptr_t)pem->data : 0,
                                          pem ? pem->chain_length : 0,
                                          pem ? (int64_t)(uintptr_t)(pem->data + pem->chain_length) : 0,
                                          pem ? pem->key_length : 0, pem ? (int64_t)(uintptr_t)pem_staple(pem) : 0,
                                          pem ? pem->staple_length : 0);
    if (pem) pem_release(pem);
    return progress;
}
int64_t gizlang_tls_credentials(int32_t *status, Gizlang_Context *context, int64_t chain_address, int64_t chain_length,
                                int64_t key_address, int64_t key_length, int64_t previous) {
    uv_once(&engines_once, engines_init);
    if (chain_length <= 0 || chain_length > MOST_PEM_BYTES || key_length <= 0 || key_length > MOST_PEM_BYTES) return UV_EINVAL;
    int64_t usable = gizlang_tls_check(status, context, chain_address, chain_length, key_address, key_length);
    if (*status) return 0;
    if (!usable) return UV_EINVAL;
    Pem *pem = pem_new(chain_address, chain_length, key_address, key_length, 0, 0);
    if (!pem) { *status = GIZLANG_FAULT_MEMORY; return 0; }
    uv_mutex_lock(&engines_lock);
    if (previous) {
        Credentials *at = credentials_head; while (at && at->id != previous) at = at->next;
        if (!at) { uv_mutex_unlock(&engines_lock); free(pem); *status = GIZLANG_FAULT_TASK; return 0; }
        Pem *old = at->pem; at->pem = pem; at->generation++;
        uv_mutex_unlock(&engines_lock); pem_release(old); return previous;
    }
    Credentials *value = calloc(1, sizeof *value);
    if (!value || credentials_id == INT64_MAX) {
        uv_mutex_unlock(&engines_lock); free(value); free(pem); *status = GIZLANG_FAULT_MEMORY; return 0;
    }
    value->id = ++credentials_id; value->pem = pem; value->next = credentials_head; credentials_head = value;
    uv_mutex_unlock(&engines_lock);
    value->end.run = credentials_end; gizlang_task_defer(context, &value->end); return value->id;
}
int64_t gizlang_tls_server(int32_t *status, Gizlang_Context *context, int64_t handle, int64_t credentials, int64_t lazy) {
    uv_once(&engines_once, engines_init);
    engines_drain(status, context);
    if (*status) return 0;
    uv_mutex_lock(&engines_lock);
    Credentials *at = credentials_head; while (at && at->id != credentials) at = at->next;
    Pem *pem = at ? at->pem : NULL; int64_t named = at && at->aliases;
    if (pem) pem->refs++;
    uv_mutex_unlock(&engines_lock);
    if (!pem) { *status = GIZLANG_FAULT_TASK; return 0; }
    uint8_t random[64];
    int error = uv_random(NULL, NULL, random, sizeof random, 0, NULL);
    Engine *engine = error ? NULL : calloc(1, sizeof *engine);
    if (engine) {
        engine->world = context->world_services; engine->credentials = credentials;
        engine->id = gizlang_tls_accept(status, context, (int64_t)(uintptr_t)pem->data, pem->chain_length,
                                        (int64_t)(uintptr_t)(pem->data + pem->chain_length), pem->key_length,
                                        (int64_t)(uintptr_t)pem_staple(pem), pem->staple_length, (int64_t)(uintptr_t)random,
                                        named);
    }
    pem_release(pem);
    if (error) return error;
    if (!engine) return UV_ENOMEM;
    if (*status || engine->id == 0) { free(engine); return *status ? 0 : UV_EINVAL; }
    return engine_start(status, context, handle, engine, lazy);
}

/* HTTP/3 transport (RFC 9000, RFC 9114): the QUIC server of OpenSSL 3.5 or later, loaded at the first listener by the
 * one loader of native libraries (runtime/native.c gizlang_native_bind), so no program links OpenSSL and a host without
 * it, or with an older one, runs everything else while `gizlang_quic_supported` says 0. OpenSSL owns the UDP socket;
 * gizlang:http3 drives it: `wait` sleeps off the event loop until a datagram or the next timer, `events` runs the
 * engine, and the connections and streams are non-blocking handles. A handle belongs to the thread that opened it. A
 * listener builds its certificate from the credentials' PEM bytes, and again when they are replaced. */
#if !defined(_WIN32) && !defined(GIZLANG_LIBC)
#include <netinet/in.h>
#include <poll.h>
#include <stdatomic.h>
#include <sys/socket.h>
#include <sys/time.h>
void *gizlang_native_bind(int32_t *status, Gizlang_Context *ctx, _Atomic(void *) *slot, const char *text);
typedef struct ssl_st SSL; typedef struct ssl_ctx_st SSL_CTX; typedef struct ssl_method_st SSL_METHOD;
typedef struct x509_st X509; typedef struct evp_pkey_st EVP_PKEY; typedef struct bio_st BIO;
/* OpenSSL's values (ssl.h, quic.h). */
enum {
    SSL_CTRL_MODE = 33, SSL_MODE_PARTIAL_MOVING = 3, SSL_CTRL_SERVERNAME_CB = 53, SSL_CTRL_SERVERNAME_ARG = 54,
    SSL_CTRL_CHAIN = 88, SSL_CTRL_CHAIN_CERT = 89, SSL_ERROR_WANT_READ = 2, SSL_ERROR_WANT_WRITE = 3,
    SSL_ERROR_ZERO_RETURN = 6, SSL_TLSEXT_ERR_OK = 0, SSL_TLSEXT_ERR_ALERT_FATAL = 2, OPENSSL_NPN_NEGOTIATED = 1,
    QUIC_LISTENER = 1, QUIC_CONNECTION, QUIC_STREAM, QUIC_ACCEPT_NO_BLOCK = 1, QUIC_STREAM_UNI = 1,
    QUIC_STREAM_NO_BLOCK = 2, QUIC_WRITE_CONCLUDE = 1, QUIC_STREAM_BIDI_TYPE = 3, QUIC_NO_DEFAULT_STREAM = 0,
    QUIC_INDEX_BITS = 20, MOST_CHAIN = 16,
};
typedef struct { uint64_t error_code; } QuicReset;
typedef struct { uint64_t error_code; const char *reason; } QuicShutdown;
typedef int (*AlpnSelect)(SSL *, const unsigned char **, unsigned char *, const unsigned char *, unsigned int, void *);
static struct QuicApi {
    void (*clear_error)(void);
    BIO *(*bio_buffer)(const void *, int);
    int (*bio_free)(BIO *);
    X509 *(*read_certificate)(BIO *, X509 **, void *, void *);
    EVP_PKEY *(*read_key)(BIO *, EVP_PKEY **, void *, void *);
    void (*certificate_free)(X509 *);
    void (*key_free)(EVP_PKEY *);
    SSL_CTX *(*context_new)(const SSL_METHOD *);
    void (*context_free)(SSL_CTX *);
    long (*context_ctrl)(SSL_CTX *, int, long, void *);
    long (*context_callback)(SSL_CTX *, int, void (*)(void));
    void (*alpn)(SSL_CTX *, AlpnSelect, void *);
    int (*next_protocol)(unsigned char **, unsigned char *, const unsigned char *, unsigned int, const unsigned char *,
                         unsigned int);
    int (*use_certificate)(SSL_CTX *, X509 *);
    int (*use_key)(SSL_CTX *, EVP_PKEY *);
    int (*check_key)(const SSL_CTX *);
    const char *(*servername)(const SSL *, int);
    int (*use_identity)(SSL *, X509 *, EVP_PKEY *, void *, int);
    long (*ctrl)(SSL *, int, long, void *);
    int (*set_fd)(SSL *, int);
    void (*free)(SSL *);
    int (*read_ex)(SSL *, void *, size_t, size_t *);
    int (*error)(const SSL *, int);
    int (*shutdown_state)(const SSL *);
    const SSL_METHOD *(*server_method)(void);
    SSL *(*new_listener)(SSL_CTX *, uint64_t);
    int (*listen)(SSL *);
    SSL *(*accept_connection)(SSL *, uint64_t);
    SSL *(*accept_stream)(SSL *, uint64_t);
    SSL *(*new_stream)(SSL *, uint64_t);
    int (*handle_events)(SSL *);
    int (*get_event_timeout)(SSL *, struct timeval *, int *);
    int (*write_ex2)(SSL *, const void *, size_t, uint64_t, size_t *);
    int (*conclude)(SSL *, uint64_t);
    int (*stream_type)(SSL *);
    int (*stream_reset)(SSL *, const QuicReset *, size_t);
    int (*shutdown_ex)(SSL *, uint64_t, const QuicShutdown *, size_t);
    int (*set_blocking)(SSL *, int);
    int (*set_default_stream_mode)(SSL *, uint32_t);
} quic_api;
/* libcrypto first: OpenSSL's libssl then finds the same one (by its soname) wherever the program's run path found it. */
#define CRYPTO_LIBRARIES "libcrypto.so.3 @rpath/libcrypto.3.dylib /opt/homebrew/lib/libcrypto.3.dylib /usr/local/lib/libcrypto.3.dylib"
#define SSL_LIBRARIES "libssl.so.3 @rpath/libssl.3.dylib /opt/homebrew/lib/libssl.3.dylib /usr/local/lib/libssl.3.dylib"
#define CRYPTO(field, name) { (void **)&quic_api.field, CRYPTO_LIBRARIES "\0" name }
#define LIBSSL(field, name) { (void **)&quic_api.field, SSL_LIBRARIES "\0" name }
static const struct { void **slot; const char *text; } quic_symbols[] = {
    CRYPTO(clear_error, "ERR_clear_error"), CRYPTO(bio_buffer, "BIO_new_mem_buf"), CRYPTO(bio_free, "BIO_free"),
    CRYPTO(read_certificate, "PEM_read_bio_X509"), CRYPTO(read_key, "PEM_read_bio_PrivateKey"),
    CRYPTO(certificate_free, "X509_free"), CRYPTO(key_free, "EVP_PKEY_free"),
    LIBSSL(context_new, "SSL_CTX_new"), LIBSSL(context_free, "SSL_CTX_free"), LIBSSL(context_ctrl, "SSL_CTX_ctrl"),
    LIBSSL(context_callback, "SSL_CTX_callback_ctrl"), LIBSSL(alpn, "SSL_CTX_set_alpn_select_cb"),
    LIBSSL(next_protocol, "SSL_select_next_proto"), LIBSSL(use_certificate, "SSL_CTX_use_certificate"),
    LIBSSL(use_key, "SSL_CTX_use_PrivateKey"), LIBSSL(check_key, "SSL_CTX_check_private_key"),
    LIBSSL(servername, "SSL_get_servername"), LIBSSL(use_identity, "SSL_use_cert_and_key"), LIBSSL(ctrl, "SSL_ctrl"),
    LIBSSL(set_fd, "SSL_set_fd"), LIBSSL(free, "SSL_free"), LIBSSL(read_ex, "SSL_read_ex"),
    LIBSSL(error, "SSL_get_error"), LIBSSL(shutdown_state, "SSL_get_shutdown"),
    LIBSSL(server_method, "OSSL_QUIC_server_method"), LIBSSL(new_listener, "SSL_new_listener"),
    LIBSSL(listen, "SSL_listen"), LIBSSL(accept_connection, "SSL_accept_connection"),
    LIBSSL(accept_stream, "SSL_accept_stream"), LIBSSL(new_stream, "SSL_new_stream"),
    LIBSSL(handle_events, "SSL_handle_events"), LIBSSL(get_event_timeout, "SSL_get_event_timeout"),
    LIBSSL(write_ex2, "SSL_write_ex2"), LIBSSL(conclude, "SSL_stream_conclude"),
    LIBSSL(stream_type, "SSL_get_stream_type"), LIBSSL(stream_reset, "SSL_stream_reset"),
    LIBSSL(shutdown_ex, "SSL_shutdown_ex"), LIBSSL(set_blocking, "SSL_set_blocking_mode"),
    LIBSSL(set_default_stream_mode, "SSL_set_default_stream_mode"),
};
static uv_once_t quic_once = UV_ONCE_INIT;
static int quic_supported;
static void quic_load(void) {
    for (size_t at = 0; at < sizeof quic_symbols / sizeof quic_symbols[0]; at++) {
        int32_t missing = 0; _Atomic(void *) slot = NULL;
        void *bound = gizlang_native_bind(&missing, NULL, &slot, quic_symbols[at].text);
        if (!bound) return;
        *quic_symbols[at].slot = bound;
    }
    quic_supported = 1;
}
static int quic_ready(void) { uv_once(&quic_once, quic_load); return quic_supported; }
/* h3 only (RFC 9114 §3.1). */
static int alpn_select_h3(SSL *ssl, const unsigned char **out, unsigned char *out_length,
                          const unsigned char *offered, unsigned int offered_length, void *argument) {
    (void)ssl; (void)argument;
    static const unsigned char preferred[] = "\x02h3";
    unsigned char *selected = NULL;
    if (quic_api.next_protocol(&selected, out_length, preferred, sizeof(preferred) - 1, offered, offered_length) != OPENSSL_NPN_NEGOTIATED) return SSL_TLSEXT_ERR_ALERT_FATAL;
    *out = selected;
    return SSL_TLSEXT_ERR_OK;
}
/* A certificate chain and its key, parsed from credentials' PEM bytes. */
typedef struct { X509 *chain[MOST_CHAIN]; int count; EVP_PKEY *key; } Identity;
static void identity_free(Identity *identity) {
    for (int at = 0; at < identity->count; at++) quic_api.certificate_free(identity->chain[at]);
    if (identity->key) quic_api.key_free(identity->key);
    identity->count = 0; identity->key = NULL;
}
static int identity_of(Pem *pem, Identity *identity) {
    identity->count = 0; identity->key = NULL;
    BIO *source = quic_api.bio_buffer(pem->data, (int)pem->chain_length);
    X509 *certificate;
    while (source && identity->count < MOST_CHAIN && (certificate = quic_api.read_certificate(source, NULL, NULL, NULL)))
        identity->chain[identity->count++] = certificate;
    if (source) quic_api.bio_free(source);
    source = quic_api.bio_buffer(pem->data + pem->chain_length, (int)pem->key_length);
    if (source) { identity->key = quic_api.read_key(source, NULL, NULL, NULL); quic_api.bio_free(source); }
    quic_api.clear_error();
    if (identity->count && identity->key) return 1;
    identity_free(identity);
    return 0;
}
/* The bytes of credentials CREDENTIALS with a reference, and their generation; NULL when there are none. */
static Pem *pem_generation(int64_t credentials, uint64_t *generation) {
    uv_once(&engines_once, engines_init);
    uv_mutex_lock(&engines_lock);
    Credentials *at = credentials_head; while (at && at->id != credentials) at = at->next;
    Pem *pem = at ? at->pem : NULL;
    if (pem) { pem->refs++; *generation = at->generation; }
    uv_mutex_unlock(&engines_lock);
    return pem;
}
/* SETTINGS present the certificate of PEM: whether they took it. */
static int quic_identity(SSL_CTX *settings, Pem *pem) {
    Identity identity;
    if (!identity_of(pem, &identity)) return 0;
    int used = quic_api.use_certificate(settings, identity.chain[0]) == 1 && quic_api.use_key(settings, identity.key) == 1
               && quic_api.check_key(settings) == 1;
    if (used) {
        quic_api.context_ctrl(settings, SSL_CTRL_CHAIN, 0, NULL);
        for (int at = 1; at < identity.count; at++) quic_api.context_ctrl(settings, SSL_CTRL_CHAIN_CERT, 1, identity.chain[at]);
    }
    identity_free(&identity); quic_api.clear_error();
    return used;
}
/* A connection takes the certificate of the credentials that answer for the name its client asks for. */
static int sni_quic(SSL *ssl, int *alert, void *argument) {
    (void)alert; const char *name = quic_api.servername(ssl, 0);
    if (!name) return SSL_TLSEXT_ERR_OK;
    Pem *pem = NULL;
    uv_mutex_lock(&engines_lock);
    Credentials *at = credentials_head; while (at && at->id != (int64_t)(intptr_t)argument) at = at->next;
    for (Alias *a = at ? at->aliases : NULL; a && !pem; a = a->next) {
        if (!name_matches(a->pattern, name)) continue;
        Credentials *target = credentials_head; while (target && target->id != a->id) target = target->next;
        if (target) { pem = target->pem; pem->refs++; }
    }
    uv_mutex_unlock(&engines_lock);
    if (!pem) return SSL_TLSEXT_ERR_OK;
    Identity identity;
    if (identity_of(pem, &identity)) {
        if (quic_api.use_identity(ssl, identity.chain[0], identity.key, NULL, 1) == 1)
            for (int index = 1; index < identity.count; index++) quic_api.ctrl(ssl, SSL_CTRL_CHAIN_CERT, 1, identity.chain[index]);
        identity_free(&identity);
    }
    quic_api.clear_error(); pem_release(pem);
    return SSL_TLSEXT_ERR_OK;
}
typedef struct { SSL *ssl; SSL_CTX *ctx; int kind, fd, fin, bidi; int64_t error; uint32_t generation; int64_t credentials; uint64_t issued; } Quic;
static GIZLANG_TLS Quic **quic_table;
static GIZLANG_TLS uint32_t quic_count, quic_capacity, quic_generation;
static Quic *quic_find(int32_t *status, int64_t handle, int kind) {
    uint32_t index = (uint32_t)(handle & ((1 << QUIC_INDEX_BITS) - 1)); uint32_t generation = (uint32_t)(handle >> QUIC_INDEX_BITS);
    if (index == 0 || index > quic_count || !quic_table[index - 1] || quic_table[index - 1]->generation != generation || quic_table[index - 1]->kind != kind) { *status = GIZLANG_FAULT_TASK; return NULL; }
    return quic_table[index - 1];
}
static int64_t quic_add(int32_t *status, SSL *ssl, SSL_CTX *ctx, int kind, int fd, int bidi) {
    Quic *entry = calloc(1, sizeof(*entry));
    if (!entry) { *status = GIZLANG_FAULT_MEMORY; return 0; }
    uint32_t index = 0;
    while (index < quic_count && quic_table[index]) index++;
    if (index == quic_count) {
        if (quic_count == quic_capacity) {
            uint32_t capacity = quic_capacity ? quic_capacity * 2 : 64;
            Quic **grown = realloc(quic_table, capacity * sizeof(*grown));
            if (!grown || capacity >= (1u << QUIC_INDEX_BITS)) { free(entry); *status = GIZLANG_FAULT_MEMORY; return 0; }
            quic_table = grown; quic_capacity = capacity;
        }
        quic_count++;
    }
    entry->ssl = ssl; entry->ctx = ctx; entry->kind = kind; entry->fd = fd; entry->bidi = bidi; entry->generation = ++quic_generation & 0x3fffffff;
    quic_table[index] = entry;
    return ((int64_t)entry->generation << QUIC_INDEX_BITS) | (int64_t)(index + 1);
}
int64_t gizlang_quic_supported(int32_t *status, Gizlang_Context *context) { (void)status; (void)context; return quic_ready(); }
/* A listener on host:port (UDP) with the certificate of credentials CREDENTIALS. */
int64_t gizlang_quic_open(int32_t *status, Gizlang_Context *context, int64_t credentials, int64_t host_address, int64_t host_length, int64_t port) {
    (void)context;
    if (!quic_ready()) return UV_ENOTSUP;
    char host[64];
    if (host_length < 0 || host_length >= (int64_t)sizeof(host) || port < 0 || port > 65535) return UV_EINVAL;
    memcpy(host, (const void *)(uintptr_t)host_address, (size_t)host_length); host[host_length] = 0;
    uint64_t generation = 0;
    Pem *pem = pem_generation(credentials, &generation);
    if (!pem) { *status = GIZLANG_FAULT_TASK; return 0; }
    SSL_CTX *settings = quic_api.context_new(quic_api.server_method());
    int ready = settings && quic_identity(settings, pem);
    pem_release(pem);
    if (!ready) { if (settings) quic_api.context_free(settings); quic_api.clear_error(); return UV_EINVAL; }
    quic_api.alpn(settings, alpn_select_h3, NULL);
    quic_api.context_callback(settings, SSL_CTRL_SERVERNAME_CB, (void (*)(void))sni_quic);
    quic_api.context_ctrl(settings, SSL_CTRL_SERVERNAME_ARG, 0, (void *)(intptr_t)credentials);
    struct sockaddr_storage address; socklen_t size = 0; memset(&address, 0, sizeof(address));
    struct sockaddr_in *v4 = (struct sockaddr_in *)&address; struct sockaddr_in6 *v6 = (struct sockaddr_in6 *)&address;
    if (host[0] == 0) { v6->sin6_family = AF_INET6; v6->sin6_addr = in6addr_any; v6->sin6_port = htons((uint16_t)port); size = sizeof(*v6); }
    else if (inet_pton(AF_INET, host, &v4->sin_addr) == 1) { v4->sin_family = AF_INET; v4->sin_port = htons((uint16_t)port); size = sizeof(*v4); }
    else if (inet_pton(AF_INET6, host, &v6->sin6_addr) == 1) { v6->sin6_family = AF_INET6; v6->sin6_port = htons((uint16_t)port); size = sizeof(*v6); }
    else { quic_api.context_free(settings); return UV_EINVAL; }
    int fd = socket(address.ss_family, SOCK_DGRAM, 0);
    int on = 1, off = 0;
    if (fd < 0) { int error = errno; quic_api.context_free(settings); return -error; }
    setsockopt(fd, SOL_SOCKET, SO_REUSEADDR, &on, sizeof(on)); setsockopt(fd, SOL_SOCKET, SO_REUSEPORT, &on, sizeof(on));
    if (address.ss_family == AF_INET6) setsockopt(fd, IPPROTO_IPV6, IPV6_V6ONLY, host[0] == 0 ? &off : &on, sizeof(on));
    fcntl(fd, F_SETFL, fcntl(fd, F_GETFL, 0) | O_NONBLOCK);
    if (bind(fd, (struct sockaddr *)&address, size) != 0) { int error = errno; close(fd); quic_api.context_free(settings); return -error; }
    SSL *listener = quic_api.new_listener(settings, 0);
    if (!listener || !quic_api.set_fd(listener, fd) || !quic_api.set_blocking(listener, 0) || !quic_api.listen(listener)) {
        if (listener) quic_api.free(listener);
        close(fd); quic_api.context_free(settings); quic_api.clear_error(); return UV_EIO;
    }
    int64_t handle = quic_add(status, listener, settings, QUIC_LISTENER, fd, 0);
    if (handle) { Quic *q = quic_table[(handle & ((1 << QUIC_INDEX_BITS) - 1)) - 1]; q->credentials = credentials; q->issued = generation; }
    else { quic_api.free(listener); close(fd); quic_api.context_free(settings); }
    return handle;
}
/* The UDP port a listener is bound to. */
int64_t gizlang_quic_port(int32_t *status, Gizlang_Context *context, int64_t handle) {
    (void)context; Quic *q = quic_find(status, handle, QUIC_LISTENER);
    if (!q) return 0;
    struct sockaddr_storage address; socklen_t size = sizeof(address);
    if (getsockname(q->fd, (struct sockaddr *)&address, &size) != 0) return 0;
    return ntohs(address.ss_family == AF_INET6 ? ((struct sockaddr_in6 *)&address)->sin6_port : ((struct sockaddr_in *)&address)->sin_port);
}
typedef struct { int fd; int milliseconds; } QuicWait;
static int32_t quic_poll(void *state) {
    QuicWait *wait = state; struct pollfd p = { wait->fd, POLLIN, 0 };
    poll(&p, 1, wait->milliseconds);
    return 0;
}
/* Sleeps off the event loop until the listener's socket has a datagram or `limit` milliseconds pass (the engine's own timer, when
 * sooner). */
int64_t gizlang_quic_wait(int32_t *status, Gizlang_Context *context, int64_t handle, int64_t limit) {
    Quic *q = quic_find(status, handle, QUIC_LISTENER);
    if (!q) return 0;
    struct timeval timer; int infinite = 1;
    int64_t milliseconds = limit < 0 ? 0 : limit;
    if (quic_api.get_event_timeout(q->ssl, &timer, &infinite) == 1 && !infinite) {
        int64_t soon = (int64_t)timer.tv_sec * 1000 + (timer.tv_usec + 999) / 1000;
        if (soon < milliseconds) milliseconds = soon;
    }
    quic_api.clear_error();
    QuicWait wait = { q->fd, (int)milliseconds };
    gizlang_native_work(status, context, quic_poll, &wait);
    return 0;
}
/* New handshakes take the certificate of the listener's context: when the credentials were replaced, their new
 * certificate goes into it. This runs on the listener's thread, the one that makes the handshakes. */
static void quic_refresh(Quic *q) {
    uint64_t generation = 0;
    Pem *pem = pem_generation(q->credentials, &generation);
    if (!pem) return;
    if (generation != q->issued && quic_identity(q->ctx, pem)) q->issued = generation;
    pem_release(pem);
}
/* Runs the engine (receives, sends, timers); the milliseconds until its next timer, or -1 when it has none. */
int64_t gizlang_quic_events(int32_t *status, Gizlang_Context *context, int64_t handle) {
    (void)context; Quic *q = quic_find(status, handle, QUIC_LISTENER);
    if (!q) return 0;
    quic_refresh(q);
    quic_api.handle_events(q->ssl);
    struct timeval timer; int infinite = 1;
    quic_api.clear_error();
    if (quic_api.get_event_timeout(q->ssl, &timer, &infinite) != 1 || infinite) return -1;
    return (int64_t)timer.tv_sec * 1000 + (timer.tv_usec + 999) / 1000;
}
/* The next connection whose handshake is done, or 0. */
int64_t gizlang_quic_accept(int32_t *status, Gizlang_Context *context, int64_t handle) {
    (void)context; Quic *q = quic_find(status, handle, QUIC_LISTENER);
    if (!q) return 0;
    SSL *connection = quic_api.accept_connection(q->ssl, QUIC_ACCEPT_NO_BLOCK);
    quic_api.clear_error();
    if (!connection) return 0;
    quic_api.set_default_stream_mode(connection, QUIC_NO_DEFAULT_STREAM);
    int64_t added = quic_add(status, connection, NULL, QUIC_CONNECTION, -1, 0);
    if (!added) quic_api.free(connection);
    return added;
}
static int64_t quic_stream(int32_t *status, SSL *stream) {
    if (!stream) { quic_api.clear_error(); return 0; }
    quic_api.ctrl(stream, SSL_CTRL_MODE, SSL_MODE_PARTIAL_MOVING, NULL);
    int64_t added = quic_add(status, stream, NULL, QUIC_STREAM, -1, quic_api.stream_type(stream) == QUIC_STREAM_BIDI_TYPE);
    if (!added) quic_api.free(stream);
    return added;
}
/* The next stream that the peer opened on a connection, or 0. */
int64_t gizlang_quic_accept_stream(int32_t *status, Gizlang_Context *context, int64_t handle) {
    (void)context; Quic *q = quic_find(status, handle, QUIC_CONNECTION);
    return q ? quic_stream(status, quic_api.accept_stream(q->ssl, QUIC_ACCEPT_NO_BLOCK)) : 0;
}
/* A stream that only this side writes. */
int64_t gizlang_quic_open_uni(int32_t *status, Gizlang_Context *context, int64_t handle) {
    (void)context; Quic *q = quic_find(status, handle, QUIC_CONNECTION);
    return q ? quic_stream(status, quic_api.new_stream(q->ssl, QUIC_STREAM_UNI | QUIC_STREAM_NO_BLOCK)) : 0;
}
/* Whether a stream carries data both ways (a request), not one (a control stream). */
int64_t gizlang_quic_bidirectional(int32_t *status, Gizlang_Context *context, int64_t handle) {
    (void)context; Quic *q = quic_find(status, handle, QUIC_STREAM);
    return q ? q->bidi : 0;
}
/* Whether a connection is open: 0 once either side closed it. */
int64_t gizlang_quic_alive(int32_t *status, Gizlang_Context *context, int64_t handle) {
    (void)context; Quic *q = quic_find(status, handle, QUIC_CONNECTION);
    return q && quic_api.shutdown_state(q->ssl) == 0;
}
/* At most `limit` bytes that arrived on a stream; empty when none did (see state). */
void gizlang_quic_read(int32_t *status, Gizlang_Context *context, int64_t handle, int64_t limit, Gizlang_OwnedSlice *out) {
    out->address = 0; out->length = 0;
    Quic *q = quic_find(status, handle, QUIC_STREAM);
    if (!q || limit <= 0 || q->fin || q->error) return;
    if (limit > 65536) limit = 65536;
    /* Read into a scratch buffer of the thread, and copy out only what arrived: most polls find nothing. */
    static GIZLANG_TLS unsigned char *scratch;
    if (!scratch && !(scratch = malloc(65536))) { *status = GIZLANG_FAULT_MEMORY; return; }
    size_t got = 0;
    if (quic_api.read_ex(q->ssl, scratch, (size_t)limit, &got) == 1 && got > 0) {
        unsigned char *data = gizlang_buffer_allocate(context, (uint64_t)got);
        if (!data) { *status = GIZLANG_FAULT_MEMORY; return; }
        memcpy(data, scratch, got);
        *out = (Gizlang_OwnedSlice){(uint64_t)(uintptr_t)data, (int64_t)got};
        return;
    }
    int reason = quic_api.error(q->ssl, 0);
    if (reason == SSL_ERROR_ZERO_RETURN) q->fin = 1;
    else if (reason != SSL_ERROR_WANT_READ && reason != SSL_ERROR_WANT_WRITE) q->error = -UV_ECONNRESET;
    quic_api.clear_error();
}
/* 0 while a stream may deliver more; 1 once the peer finished it and every byte was read; -1 if it was reset or the connection closed. */
int64_t gizlang_quic_state(int32_t *status, Gizlang_Context *context, int64_t handle) {
    (void)context; Quic *q = quic_find(status, handle, QUIC_STREAM);
    return q ? (q->error ? -1 : q->fin) : -1;
}
/* Writes at most `length` bytes; the count written, 0 when flow control blocks, or a negative error. With `last`, the stream ends
 * (FIN) once all of them are written. */
int64_t gizlang_quic_write(int32_t *status, Gizlang_Context *context, int64_t handle, int64_t address, int64_t length, int64_t last) {
    (void)context; Quic *q = quic_find(status, handle, QUIC_STREAM);
    if (!q) return 0;
    if (length == 0) { if (last && !quic_api.conclude(q->ssl, 0)) { quic_api.clear_error(); return UV_EPIPE; } return 0; }
    size_t written = 0;
    if (quic_api.write_ex2(q->ssl, (const void *)(uintptr_t)address, (size_t)length, last ? QUIC_WRITE_CONCLUDE : 0, &written) == 1) return (int64_t)written;
    int reason = quic_api.error(q->ssl, 0);
    quic_api.clear_error();
    return reason == SSL_ERROR_WANT_WRITE || reason == SSL_ERROR_WANT_READ ? 0 : UV_EPIPE;
}
/* Stops sending on a stream with an application error code (RFC 9114 §8.1). */
int64_t gizlang_quic_reset(int32_t *status, Gizlang_Context *context, int64_t handle, int64_t code) {
    (void)context; Quic *q = quic_find(status, handle, QUIC_STREAM);
    if (!q) return 0;
    QuicReset args = { (uint64_t)code };
    int done = quic_api.stream_reset(q->ssl, &args, sizeof(args));
    quic_api.clear_error();
    return done == 1;
}
/* Starts closing a connection with an application error code, without waiting for the peer. */
int64_t gizlang_quic_close_connection(int32_t *status, Gizlang_Context *context, int64_t handle, int64_t code) {
    (void)context; Quic *q = quic_find(status, handle, QUIC_CONNECTION);
    if (!q) return 0;
    QuicShutdown args = { (uint64_t)code, "" };
    quic_api.shutdown_ex(q->ssl, 1u << 2, &args, sizeof(args));
    quic_api.clear_error();
    return 1;
}
/* Releases a listener, connection or stream handle. */
int64_t gizlang_quic_free(int32_t *status, Gizlang_Context *context, int64_t handle) {
    (void)context; uint32_t index = (uint32_t)(handle & ((1 << QUIC_INDEX_BITS) - 1));
    if (index == 0 || index > quic_count || !quic_table[index - 1] || quic_table[index - 1]->generation != (uint32_t)(handle >> QUIC_INDEX_BITS)) { *status = GIZLANG_FAULT_TASK; return 0; }
    Quic *q = quic_table[index - 1]; quic_table[index - 1] = NULL;
    quic_api.free(q->ssl);
    if (q->kind == QUIC_LISTENER) { close(q->fd); quic_api.context_free(q->ctx); }
    free(q);
    return 1;
}
#else
int64_t gizlang_quic_supported(int32_t *status, Gizlang_Context *context) { (void)status; (void)context; return 0; }
int64_t gizlang_quic_open(int32_t *status, Gizlang_Context *context, int64_t credentials, int64_t host_address, int64_t host_length, int64_t port) { (void)status; (void)context; (void)credentials; (void)host_address; (void)host_length; (void)port; return UV_ENOTSUP; }
int64_t gizlang_quic_port(int32_t *status, Gizlang_Context *context, int64_t handle) { (void)status; (void)context; (void)handle; return 0; }
int64_t gizlang_quic_wait(int32_t *status, Gizlang_Context *context, int64_t handle, int64_t limit) { (void)status; (void)context; (void)handle; (void)limit; return 0; }
int64_t gizlang_quic_events(int32_t *status, Gizlang_Context *context, int64_t handle) { (void)status; (void)context; (void)handle; return -1; }
int64_t gizlang_quic_accept(int32_t *status, Gizlang_Context *context, int64_t handle) { (void)status; (void)context; (void)handle; return 0; }
int64_t gizlang_quic_accept_stream(int32_t *status, Gizlang_Context *context, int64_t handle) { (void)status; (void)context; (void)handle; return 0; }
int64_t gizlang_quic_open_uni(int32_t *status, Gizlang_Context *context, int64_t handle) { (void)status; (void)context; (void)handle; return 0; }
int64_t gizlang_quic_bidirectional(int32_t *status, Gizlang_Context *context, int64_t handle) { (void)status; (void)context; (void)handle; return 0; }
int64_t gizlang_quic_alive(int32_t *status, Gizlang_Context *context, int64_t handle) { (void)status; (void)context; (void)handle; return 0; }
void gizlang_quic_read(int32_t *status, Gizlang_Context *context, int64_t handle, int64_t limit, Gizlang_OwnedSlice *out) { (void)status; (void)context; (void)handle; (void)limit; out->address = 0; out->length = 0; }
int64_t gizlang_quic_state(int32_t *status, Gizlang_Context *context, int64_t handle) { (void)status; (void)context; (void)handle; return -1; }
int64_t gizlang_quic_write(int32_t *status, Gizlang_Context *context, int64_t handle, int64_t address, int64_t length, int64_t last) { (void)status; (void)context; (void)handle; (void)address; (void)length; (void)last; return UV_ENOTSUP; }
int64_t gizlang_quic_reset(int32_t *status, Gizlang_Context *context, int64_t handle, int64_t code) { (void)status; (void)context; (void)handle; (void)code; return 0; }
int64_t gizlang_quic_close_connection(int32_t *status, Gizlang_Context *context, int64_t handle, int64_t code) { (void)status; (void)context; (void)handle; (void)code; return 0; }
int64_t gizlang_quic_free(int32_t *status, Gizlang_Context *context, int64_t handle) { (void)status; (void)context; (void)handle; return 0; }
#endif
