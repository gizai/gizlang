// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

/* TLS over a TCP stream of gizlang/system, behind gizlang/tls (sdk/net/tls.giz).
 *
 * The Gizlang TLS engines of sdk/net/tls.giz are the one TLS of every target. This file reaches them by name
 * (compiler/native_module.giz runtimeEntry) and runs their records through the stream's own transport
 * (runtime/stream.h), so a handshake, read or write suspends only the calling task and cancellation behaves as on
 * any stream. Once the handshake succeeds the engine becomes the stream's layer; the program keeps using the same
 * Stream. It also holds the system's roots, a bundle file on Linux; on macOS and Windows the system's own trust
 * decision (SecTrust, CryptoAPI) on the server's chain takes their place.
 *
 * Failures are IoError codes: GIZLANG_TLS_VERIFY - (X509 verify result) when the peer's certificate is rejected,
 * GIZLANG_TLS_PROTOCOL - (TLS alert) otherwise. gizlang/quic runs the same engines over UDP and reads the credentials
 * here (gizlang_tls_identity). */
#include "stream.h"
#include "runtime.h"
#include "profile.h"
#ifdef _WIN32
#include "win32.h"
#include <wincrypt.h>
#else
#include <arpa/inet.h>
#include <dirent.h>
#include <fcntl.h>
#include <sys/stat.h>
#include <unistd.h>
#endif
#include <stdatomic.h>
#include <limits.h>
#include <stdbool.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <errno.h>
#include <pthread.h>
#include <time.h>
#ifdef __APPLE__
#include <sys/random.h> // getentropy; glibc declares it in unistd.h
#endif
#include <uv.h>
enum { GIZLANG_TLS_PROTOCOL = -46000, GIZLANG_TLS_VERIFY = -47000, GIZLANG_TLS_LAST = -47999 };
/* Server names: other credentials that answer for a name (RFC 6066 server_name) a client asks for. A name is exact or "*.suffix" (one label or
 * more before the suffix). They are looked up by id at each handshake, so a renewal of either credentials is seen at once. */
typedef struct Alias { char *pattern; int64_t id; struct Alias *next; } Alias;
static int fold(int c){return c>='A'&&c<='Z'?c+32:c;}
static int name_matches(const char *pattern,const char *name){
    size_t length=strlen(name);
    if(pattern[0]=='*'&&pattern[1]=='.'){
        size_t tail=strlen(pattern+1);
        if(length<=tail)return 0;
        /* RFC 6125: wildcard matches a single DNS label only. */
        if(memchr(name,'.',length-tail)!=NULL)return 0;
        name+=length-tail;pattern++;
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
/* Native trust: the Mac's own SDK (a macOS toolchain compiles with the Command Line Tools). */
#include <CoreFoundation/CoreFoundation.h>
#include <Security/SecCertificate.h>
#include <Security/SecPolicy.h>
#include <Security/SecTrust.h>
#endif
/* The system judges a server's chain on macOS (SecTrust) and Windows (CryptoAPI). */
#if defined(__APPLE__) || defined(_WIN32)
#define NATIVE_TRUST 1
#endif
/* The engine entries of sdk/net/tls.giz. They are weak: the shared runtime holds this file, and a program that does
 * not import gizlang/tls defines none of them (it never calls them either). */
#ifdef _WIN32
#define ENGINE_ENTRY
#else
#define ENGINE_ENTRY __attribute__((weak))
#endif
ENGINE_ENTRY int64_t gizlang_tls_begin(int32_t *, Gizlang_Context *, int64_t host, int64_t host_length, int64_t authority,
                          int64_t authority_length, int64_t system, int64_t system_length, int64_t now, int64_t random,
                          int64_t unchecked, int64_t protocols, int64_t protocols_length);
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
ENGINE_ENTRY int64_t gizlang_tls_verdict(int32_t *, Gizlang_Context *, int64_t id, int64_t verify, int64_t checked);
ENGINE_ENTRY int64_t gizlang_tls_mark(int32_t *, Gizlang_Context *);
#ifdef _WIN32
/* A PE link cannot leave a symbol undefined for a program that never calls it (a weak one, on ELF): each call finds its
 * entry once in the exports of the runtime's module, gizlang.dll or a static program that links with
 * --export-all-symbols (tools/cli/build.giz). */
typedef void (*EngineEntry)(void);
static EngineEntry engine_entry(EngineEntry _Atomic *slot, const char *name) {
    EngineEntry found = atomic_load_explicit(slot, memory_order_acquire);
    if (!found) {
        found = (EngineEntry)GetProcAddress(gizlang_win32_runtime(), name);
        if (!found) { fprintf(stderr, "gizlang: the runtime exports no %s (sdk/net/tls.giz)\n", name); abort(); }
        atomic_store_explicit(slot, found, memory_order_release);
    }
    return found;
}
#define ENGINE_CALL(name) (*({ static EngineEntry _Atomic slot; (__typeof__(name) *)engine_entry(&slot, #name); }))
#define gizlang_tls_begin ENGINE_CALL(gizlang_tls_begin)
#define gizlang_tls_accept ENGINE_CALL(gizlang_tls_accept)
#define gizlang_tls_name ENGINE_CALL(gizlang_tls_name)
#define gizlang_tls_choose ENGINE_CALL(gizlang_tls_choose)
#define gizlang_tls_check ENGINE_CALL(gizlang_tls_check)
#define gizlang_tls_output ENGINE_CALL(gizlang_tls_output)
#define gizlang_tls_feed ENGINE_CALL(gizlang_tls_feed)
#define gizlang_tls_plain ENGINE_CALL(gizlang_tls_plain)
#define gizlang_tls_describe ENGINE_CALL(gizlang_tls_describe)
#define gizlang_tls_send ENGINE_CALL(gizlang_tls_send)
#define gizlang_tls_end ENGINE_CALL(gizlang_tls_end)
#define gizlang_tls_eof ENGINE_CALL(gizlang_tls_eof)
#define gizlang_tls_peer ENGINE_CALL(gizlang_tls_peer)
#define gizlang_tls_verdict ENGINE_CALL(gizlang_tls_verdict)
#define gizlang_tls_mark ENGINE_CALL(gizlang_tls_mark)
#endif
/* A handshake ends within HANDSHAKE_MS whatever each wait's timeout: a peer that sends a byte at a time holds no
 * engine longer. */
enum { CHUNK = 16384, ENGINE_OPEN = 1, ENGINE_ENDED = 2, ENGINE_NAMED = 3, MOST_ROOTS_BYTES = 4 << 20, MOST_PEM_BYTES = 65536,
       MOST_AUTHORITY_BYTES = 65536, MOST_PLAIN_BYTES = 16 << 20, HANDSHAKE_MS = 30000, UNTRUSTED = 27 };
typedef struct Engine {
    int64_t id;
    int64_t world;                        /* the mark of the World whose table holds the engine (gizlang_tls_mark) */
    uint8_t *plain; int64_t start, end, capacity;
    int64_t ended;                        /* ENGINE_ENDED or a failure code once the engine stopped */
    int64_t credentials;                  /* a server's, whose aliases answer the name its client asks for */
    int64_t handshaking;                  /* the handshake's deadline is on the stream */
    int64_t unchecked;                    /* a client whose caller judges the server (Node's rejectUnauthorized) */
#ifdef NATIVE_TRUST
    int64_t native;                       /* a client that the system judges, for the name in `host` */
    char host[256];
#endif
    struct Engine *next;                  /* in `released` */
} Engine;
/* Engines whose streams ended. A release has no context to call Gizlang, so the next engine of the same World frees
 * their slots. The lock also guards the credentials below. */
static Engine *released;
static pthread_mutex_t engines_lock = PTHREAD_MUTEX_INITIALIZER;
static pthread_once_t engines_once = PTHREAD_ONCE_INIT;
/* The system's roots, read once per process: Gizlang parses them once per World. PEM text. macOS has them only from
 * SSL_CERT_FILE or SSL_CERT_DIR (roots_named), and Windows has none; else the system decides (native_judge). */
static char *system_roots; static int64_t system_roots_length; static int roots_named;
#ifndef _WIN32
/* Appends the file at PATH to the roots: how many bytes it added. */
static int64_t roots_file(const char *path) {
    int fd = open(path, O_RDONLY | O_CLOEXEC);
    if (fd < 0) return 0;
    int64_t before = system_roots_length;
    while (system_roots_length < MOST_ROOTS_BYTES) {
        ssize_t count = read(fd, system_roots + system_roots_length, (size_t)(MOST_ROOTS_BYTES - system_roots_length));
        if (count < 0 && errno == EINTR) continue;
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
static const Gizlang_StreamLayer engine_layer;
static void engines_init(void) {
    gizlang_stream_describes(&engine_layer);
    system_roots = malloc(MOST_ROOTS_BYTES);
    if (!system_roots) return;
#ifndef _WIN32
    // SSL_CERT_FILE or SSL_CERT_DIR wins, as with OpenSSL, on macOS too; else the first bundle the distribution has,
    // and on macOS the system's own judgment.
    const char *file = getenv("SSL_CERT_FILE"), *folder = getenv("SSL_CERT_DIR");
    if (file || folder) {
        if (file) roots_file(file);
        if (folder) roots_folder(folder);
        roots_named = 1; return;
    }
#ifndef __APPLE__
    static const char *const bundles[] = {
        "/etc/ssl/certs/ca-certificates.crt", "/etc/pki/tls/certs/ca-bundle.crt", "/etc/ssl/ca-bundle.pem",
        "/etc/pki/tls/cacert.pem", "/etc/pki/ca-trust/extracted/pem/tls-ca-bundle.pem", "/etc/ssl/cert.pem",
    };
    for (size_t at = 0; at < sizeof bundles / sizeof bundles[0] && !roots_file(bundles[at]); at++) {}
#endif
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
        if (engine->start > 0) {
            if (engine->start == engine->end) {
                engine->start = engine->end = 0;
            } else if (engine->capacity - engine->end < CHUNK) {
                memmove(engine->plain, engine->plain + engine->start, (size_t)(engine->end - engine->start));
                engine->end -= engine->start;
                engine->start = 0;
            }
        }
        if (engine->capacity - engine->end < CHUNK) {
            if (engine->end + CHUNK > MOST_PLAIN_BYTES) {
                engine->ended = GIZLANG_TLS_PROTOCOL - 22;
                return engine->ended;
            }
            int64_t capacity = engine->capacity ? engine->capacity * 2 : 2 * CHUNK;
            if (capacity > MOST_PLAIN_BYTES) capacity = MOST_PLAIN_BYTES;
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
    pthread_mutex_lock(&engines_lock); engine->next = released; released = engine; pthread_mutex_unlock(&engines_lock);
}
static int engine_pending(void *state) { Engine *engine = state; return engine->start < engine->end; }
static const char *engine_describe(int64_t code) {
#ifndef NATIVE_TRUST
    // No bundle was found (a slim container image): every chain fails, and the text says what to install.
    if (code == GIZLANG_TLS_VERIFY - 20 && system_roots_length == 0)
        return "no trusted certificate authorities on this system: install ca-certificates, or set SSL_CERT_FILE";
#endif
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
        /* Not an alert: the peer's stream ended inside the handshake or a record (tlsengine.giz CUT). */
        {GIZLANG_TLS_PROTOCOL - 256, "the connection was closed before its data ended"},
    };
    for (size_t at = 0; at < sizeof texts / sizeof texts[0]; at++) if (texts[at].code == code) return texts[at].text;
    return "TLS handshake failed";
}
static const Gizlang_StreamLayer engine_layer = {
    engine_read, engine_write, engine_finish, engine_release, engine_describe, GIZLANG_TLS_PROTOCOL, GIZLANG_TLS_LAST,
    engine_pending,
};
/* Frees the slots of this World's ended engines. The mark tells the Worlds apart: they share one services pointer, and
 * an id ended in another World would free a slot of the wrong table. */
static void engines_drain(int32_t *status, Gizlang_Context *context) {
    int64_t here = gizlang_tls_mark(status, context);
    if (*status || here == 0) return;
    pthread_mutex_lock(&engines_lock);
    Engine **link = &released, *mine = NULL;
    while (*link) {
        Engine *at = *link;
        if (at->world == here) { *link = at->next; at->next = mine; mine = at; } else link = &at->next;
    }
    pthread_mutex_unlock(&engines_lock);
    while (mine) {
        Engine *next = mine->next;
        if (!*status) gizlang_tls_end(status, context, mine->id, 0);
        free(mine);
        mine = next;
    }
}
#ifdef NATIVE_TRUST
enum { MOST_PEER_CERTIFICATES = 32, MOST_PEER_CERTIFICATE_BYTES = 65536 };
/* OpenSSL's verify results (X509_V_ERR_*) that Node names for what the system refuses (net.giz VERIFY_CODES). */
enum { EXPIRED = 10, ALONE_SELF_SIGNED = 18, SELF_SIGNED_IN_CHAIN = 19, NO_LOCAL_ISSUER = 20, NO_LEAF_ISSUER = 21 };
#endif
#ifdef __APPLE__
/* A chain to judge and the result to give when SecTrust finds no anchor for it, as OpenSSL tells it from the chain. */
typedef struct Judged { SecTrustRef trust; int unanchored; } Judged;
/* Runs only on the common libuv worker: no World, Task or Gizlang call crosses into it. */
static int32_t darwin_evaluate(void *data) {
    Judged *judged = data; CFErrorRef error = NULL;
    Boolean accepted = SecTrustEvaluateWithError(judged->trust, &error);
    CFIndex code = error ? CFErrorGetCode(error) : 0;
    if (error) CFRelease(error);
    if (accepted) return 0;
    if (code == errSecCertificateExpired) return GIZLANG_TLS_VERIFY - EXPIRED;
    // SecTrust names the first rule the chain breaks, and its TLS rules (a validity period too long) come before the
    // anchor's. The basic X.509 policy keeps the anchor: refused there, no root is trusted, as OpenSSL tells it.
    SecPolicyRef basic = SecPolicyCreateBasicX509();
    int anchored = !basic || SecTrustSetPolicies(judged->trust, basic) != errSecSuccess || SecTrustEvaluateWithError(judged->trust, NULL);
    if (basic) CFRelease(basic);
    return GIZLANG_TLS_VERIFY - (anchored ? UNTRUSTED : judged->unanchored);
}
/* What OpenSSL reports for CHAIN, as the server sent it, when no anchor is trusted: a self-signed certificate alone or at
 * the chain's end, else a missing issuer of the leaf alone or of the chain's last certificate. */
static int unanchored(CFArrayRef chain) {
    CFIndex count = CFArrayGetCount(chain);
    if (count == 0) return UNTRUSTED;
    SecCertificateRef last = (SecCertificateRef)CFArrayGetValueAtIndex(chain, count - 1);
    CFDataRef subject = SecCertificateCopyNormalizedSubjectSequence(last), issuer = SecCertificateCopyNormalizedIssuerSequence(last);
    int self = subject && issuer && CFEqual(subject, issuer);
    if (subject) CFRelease(subject);
    if (issuer) CFRelease(issuer);
    return self ? (count == 1 ? ALONE_SELF_SIGNED : SELF_SIGNED_IN_CHAIN) : (count == 1 ? NO_LEAF_ISSUER : NO_LOCAL_ISSUER);
}
/* The system's judgment (SecTrust, no network fetch) of the chain the server of client ENGINE sent, for its name unless
 * the client is unchecked: 0, GIZLANG_TLS_VERIFY - UNTRUSTED, or the error that stopped the wait. Native trust is a
 * policy decision, not a copied root store. */
static int64_t native_judge(int32_t *status, Gizlang_Context *context, Engine *engine) {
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
    Judged judged = {trust, unanchored(chain)};
    CFRelease(chain); if (policy) CFRelease(policy);
    int64_t result = GIZLANG_TLS_VERIFY - UNTRUSTED;
    if (trust && !*status) result = gizlang_native_work(status, context, darwin_evaluate, &judged);
    if (trust) CFRelease(trust);
    return *status ? 0 : result;
}
#endif
#ifdef _WIN32
/* A chain to judge: the leaf in a store of the certificates the server sent, the name it must hold (none for an
 * unchecked client) and the result to give when no root anchors it. */
typedef struct Judged { const CERT_CONTEXT *leaf; HCERTSTORE sent; WCHAR host[256]; int named; int unanchored; } Judged;
/* Runs only on the common libuv worker: no World, Task or Gizlang call crosses into it. The system builds the chain to
 * a root it trusts; a root that Windows knows and has not stored yet comes from its own update, so the ROOT store as it
 * is now does not decide (a new installation holds only a few roots). */
static int32_t win32_evaluate(void *data) {
    Judged *judged = data;
    static char server[] = szOID_PKIX_KP_SERVER_AUTH;
    LPSTR usages[] = {server};
    CERT_CHAIN_PARA wanted; memset(&wanted, 0, sizeof wanted); wanted.cbSize = sizeof wanted;
    wanted.RequestedUsage.dwType = USAGE_MATCH_TYPE_OR;
    wanted.RequestedUsage.Usage.cUsageIdentifier = 1; wanted.RequestedUsage.Usage.rgpszUsageIdentifier = usages;
    const CERT_CHAIN_CONTEXT *chain = NULL;
    if (!CertGetCertificateChain(NULL, judged->leaf, NULL, judged->sent, &wanted, 0, NULL, &chain)) return GIZLANG_TLS_VERIFY - UNTRUSTED;
    SSL_EXTRA_CERT_CHAIN_POLICY_PARA tls; memset(&tls, 0, sizeof tls); tls.cbSize = sizeof tls;
    tls.dwAuthType = AUTHTYPE_SERVER;
    if (judged->named) tls.pwszServerName = judged->host; else tls.fdwChecks = 0x1000; // SECURITY_FLAG_IGNORE_CERT_CN_INVALID
    CERT_CHAIN_POLICY_PARA policy; memset(&policy, 0, sizeof policy); policy.cbSize = sizeof policy; policy.pvExtraPolicyPara = &tls;
    CERT_CHAIN_POLICY_STATUS found; memset(&found, 0, sizeof found); found.cbSize = sizeof found;
    BOOL answered = CertVerifyCertificateChainPolicy(CERT_CHAIN_POLICY_SSL, chain, &policy, &found);
    CertFreeCertificateChain(chain);
    if (!answered) return GIZLANG_TLS_VERIFY - UNTRUSTED;
    switch ((HRESULT)found.dwError) {
        case 0: return 0;
        case CERT_E_EXPIRED: return GIZLANG_TLS_VERIFY - EXPIRED;
        case CERT_E_UNTRUSTEDROOT: case CERT_E_CHAINING: return GIZLANG_TLS_VERIFY - judged->unanchored;
        case CERT_E_CN_NO_MATCH: return GIZLANG_TLS_VERIFY - 62;
        case CERT_E_WRONG_USAGE: return GIZLANG_TLS_VERIFY - 26;
        default: return GIZLANG_TLS_VERIFY - UNTRUSTED;
    }
}
/* The system's judgment (CryptoAPI's chain engine and its SSL policy) of the chain the server of client ENGINE sent,
 * for its name unless the client is unchecked: 0, GIZLANG_TLS_VERIFY - reason, or the error that stopped the wait. */
static int64_t native_judge(int32_t *status, Gizlang_Context *context, Engine *engine) {
    Judged judged; memset(&judged, 0, sizeof judged);
    judged.sent = CertOpenStore(CERT_STORE_PROV_MEMORY, 0, 0, CERT_STORE_CREATE_NEW_FLAG, NULL);
    uint8_t *der = malloc(MOST_PEER_CERTIFICATE_BYTES);
    if (!judged.sent || !der) { if (judged.sent) CertCloseStore(judged.sent, 0); free(der); *status = GIZLANG_FAULT_MEMORY; return 0; }
    const CERT_CONTEXT *last = NULL;
    int ready = 1; int64_t count = 0;
    for (int64_t index = 0; ready && index < MOST_PEER_CERTIFICATES; index++) {
        int64_t size = gizlang_tls_peer(status, context, engine->id, index, (int64_t)(uintptr_t)der, MOST_PEER_CERTIFICATE_BYTES);
        if (*status || size == 0) break;
        const CERT_CONTEXT *at = NULL;
        if (size > MOST_PEER_CERTIFICATE_BYTES
            || !CertAddEncodedCertificateToStore(judged.sent, X509_ASN_ENCODING, der, (DWORD)size, CERT_STORE_ADD_ALWAYS, &at)) { ready = 0; break; }
        if (last && last != judged.leaf) CertFreeCertificateContext(last);
        if (!judged.leaf) judged.leaf = at;
        last = at; count++;
    }
    free(der);
    // What OpenSSL reports when no anchor is trusted: a self-signed certificate alone or at the chain's end, else a
    // missing issuer of the leaf alone or of the chain's last certificate.
    int self = last && CertCompareCertificateName(X509_ASN_ENCODING, &last->pCertInfo->Subject, &last->pCertInfo->Issuer);
    judged.unanchored = self ? (count == 1 ? ALONE_SELF_SIGNED : SELF_SIGNED_IN_CHAIN) : (count == 1 ? NO_LEAF_ISSUER : NO_LOCAL_ISSUER);
    judged.named = !engine->unchecked;
    if (judged.named && !MultiByteToWideChar(CP_UTF8, 0, engine->host, -1, judged.host, 256)) ready = 0;
    int64_t result = GIZLANG_TLS_VERIFY - UNTRUSTED;
    if (ready && judged.leaf && !*status) result = gizlang_native_work(status, context, win32_evaluate, &judged);
    if (last && last != judged.leaf) CertFreeCertificateContext(last);
    if (judged.leaf) CertFreeCertificateContext(judged.leaf);
    CertCloseStore(judged.sent, 0);
    return *status ? 0 : result;
}
#endif
/* Runs the handshake of ENGINE over HANDLE and installs the layer: 0 or a negative code. A lazy server's handshake runs
 * in its first read instead. A profile records the handshake as an operation (kind 15) named NAME (the client's host). */
static int64_t engine_start(int32_t *status, Gizlang_Context *context, int64_t handle, Engine *engine, int64_t lazy,
                            const char *name, size_t named) {
    const uint64_t began = gizlang_profile_on ? gizlang_profile_ns() : 0;
    engine->handshaking = 1; gizlang_stream_until(status, handle, gizlang_clock_ms() + HANDSHAKE_MS);
    int64_t progress = lazy ? ENGINE_OPEN : engine_flush(status, context, engine, handle);
    char chunk[CHUNK];
    while (!*status && progress == 0) {
        int64_t count = gizlang_stream_receive(status, context, handle, chunk, CHUNK);
        if (*status) break;
        progress = count < 0 ? count : count == 0 ? UV_ECONNRESET : engine_feed(status, context, engine, handle, chunk, count);
    }
#ifdef NATIVE_TRUST
    // The judgment comes before the layer: no plaintext of an untrusted server reaches the program.
    if (!*status && progress == ENGINE_OPEN && engine->native) {
        int64_t judged = native_judge(status, context, engine);
        // A refused chain (GIZLANG_TLS_VERIFY - reason) is the verdict an unchecked client reads (Node's
        // authorizationError); a checked client's engine answers it with an alert (Engine.judged), sent before the
        // handshake ends, as the engine's own check does. Any other failure ends the handshake.
        int verdict = judged == 0 || (judged <= GIZLANG_TLS_VERIFY && judged >= GIZLANG_TLS_LAST);
        if (!*status && verdict) gizlang_tls_verdict(status, context, engine->id, judged ? GIZLANG_TLS_VERIFY - judged : 0, !engine->unchecked);
        if (!*status && !engine->unchecked && judged) {
            if (verdict) (void)engine_flush(status, context, engine, handle);
            progress = judged;
        }
    }
#endif
    if (!*status && progress == ENGINE_OPEN) progress = gizlang_stream_layer(status, handle, &engine_layer, engine);
    if (began && !lazy) gizlang_profile_event(PROFILE_IO, began, gizlang_profile_ns(), gizlang_profile_id(), gizlang_profile_span, -1, 0,
                                       *status ? *status : progress, 15, 0, name, named);
    if (*status || progress != 0) {
        int32_t cleanup_status = 0;
        gizlang_stream_until(&cleanup_status, handle, 0);
        if (!*status) gizlang_tls_end(status, context, engine->id, 0);
        else { engine_release(engine); return 0; }
        free(engine->plain); free(engine);
        return progress == ENGINE_ENDED ? UV_ECONNRESET : progress;
    }
    return 0;
}
static int64_t engine_client(int32_t *status, Gizlang_Context *context, int64_t handle, int64_t host_address,
                             int64_t host_length, int64_t authority, int64_t authority_length, int64_t unchecked,
                             int64_t protocols, int64_t protocols_length) {
    // A checked client needs a name; an unchecked one may send none (SNI only).
    if (!gizlang_span_ok(host_address, host_length) || host_length < !unchecked || host_length > 255
        || !gizlang_span_ok(authority, authority_length) || authority_length > MOST_AUTHORITY_BYTES
        || !gizlang_span_ok(protocols, protocols_length) || protocols_length > 255
        || (host_length > 0 && memchr((const void *)(uintptr_t)host_address, 0, (size_t)host_length))) return UV_EINVAL;
    pthread_once(&engines_once, engines_init);
    engines_drain(status, context);
    if (*status) return 0;
    uint8_t random[64];
    int error = getentropy(random, sizeof random) ? -errno : 0;
    if (error) return error;
    struct timespec now;
    error = clock_gettime(CLOCK_REALTIME, &now) ? -errno : 0;
    if (error) return error;
    Engine *engine = calloc(1, sizeof *engine);
    if (!engine) return UV_ENOMEM;
    engine->unchecked = unchecked;
    int64_t judged = unchecked;
#ifdef NATIVE_TRUST
    // Without an authority or named roots, the system judges the server once the handshake is done; the engine checks all
    // but its chain.
    engine->native = authority_length == 0 && !roots_named; judged = unchecked || engine->native;
    if (host_length > 0) memcpy(engine->host, (const void *)(uintptr_t)host_address, (size_t)host_length);
    engine->host[host_length] = 0;
#endif
    engine->id = gizlang_tls_begin(status, context, host_address, host_length, authority, authority_length,
                                   (int64_t)(uintptr_t)system_roots, system_roots_length,
                                   (int64_t)now.tv_sec * 1000 + now.tv_nsec / 1000000, (int64_t)(uintptr_t)random, judged, protocols,
                                   protocols_length);
    if (*status || engine->id == 0) { free(engine); return *status ? 0 : GIZLANG_TLS_VERIFY - 20; }
    engine->world = gizlang_tls_mark(status, context);
    return engine_start(status, context, handle, engine, 0, (const char *)(uintptr_t)host_address, (size_t)host_length);
}
int64_t gizlang_tls_client(int32_t *status, Gizlang_Context *context, int64_t handle, int64_t host_address, int64_t host_length,
                           int64_t authority, int64_t authority_length, int64_t protocols, int64_t protocols_length) {
    return engine_client(status, context, handle, host_address, host_length, authority, authority_length, 0, protocols,
                         protocols_length);
}
int64_t gizlang_tls_client_unchecked(int32_t *status, Gizlang_Context *context, int64_t handle, int64_t name_address, int64_t name_length,
                                     int64_t authority, int64_t authority_length, int64_t protocols, int64_t protocols_length) {
    return engine_client(status, context, handle, name_address, name_length, authority, authority_length, 1, protocols,
                         protocols_length);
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
    else gizlang_buffer_free(context, copy);
}
/* Credentials keep their PEM bytes, and each handshake parses them in its own World: an engine is a World's value. A
 * handshake holds a reference to the bytes it started with, so a replacement never alters it. The bytes are the chain,
 * the key and the OCSP answer to staple (none: 0 bytes); a new answer comes with a copy. */
typedef struct Pem { _Atomic int64_t refs; int64_t chain_length, key_length, staple_length; char data[]; } Pem;
static char *pem_staple(Pem *pem) { return pem->data + pem->chain_length + pem->key_length; }
static Pem *pem_new(int64_t chain, int64_t chain_length, int64_t key, int64_t key_length, int64_t staple,
                    int64_t staple_length) {
    if (chain_length < 0 || key_length < 0 || staple_length < 0
        || chain_length > MOST_PEM_BYTES || key_length > MOST_PEM_BYTES || staple_length > MOST_PEM_BYTES) return NULL;
    Pem *pem = malloc(sizeof *pem + (size_t)chain_length + (size_t)key_length + (size_t)staple_length);
    if (!pem) return NULL;
    atomic_init(&pem->refs, 1); pem->chain_length = chain_length; pem->key_length = key_length; pem->staple_length = staple_length;
    if (chain_length) memcpy(pem->data, (const void *)(uintptr_t)chain, (size_t)chain_length);
    if (key_length) memcpy(pem->data + chain_length, (const void *)(uintptr_t)key, (size_t)key_length);
    if (staple_length) memcpy(pem->data + chain_length + key_length, (const void *)(uintptr_t)staple, (size_t)staple_length);
    return pem;
}
typedef struct Credentials {
    Gizlang_TaskDefer end; int64_t id; Pem *pem;
    Alias *aliases;  /* the names that other credentials answer for */
    struct Credentials *next;
} Credentials;
static Credentials *credentials_head;
static int64_t credentials_id;
static void pem_retain(Pem *pem) { atomic_fetch_add_explicit(&pem->refs, 1, memory_order_relaxed); }
static void pem_release(Pem *pem) {
    if (atomic_fetch_sub_explicit(&pem->refs, 1, memory_order_acq_rel) == 1) free(pem);
}
static void credentials_end(Gizlang_Context *context, Gizlang_TaskDefer *end) {
    (void)context; Credentials *value = (Credentials *)end;
    pthread_mutex_lock(&engines_lock);
    Credentials **at = &credentials_head; while (*at && *at != value) at = &(*at)->next;
    if (*at) *at = value->next;
    pthread_mutex_unlock(&engines_lock);
    aliases_free(&value->aliases); pem_release(value->pem); free(value);
}
/* Credentials CREDENTIALS answer for NAME with credentials OTHER (0: no longer). */
int64_t gizlang_tls_alias(int32_t *status, Gizlang_Context *context, int64_t credentials, int64_t name_address, int64_t name_length, int64_t other) {
    (void)context; pthread_once(&engines_once, engines_init);
    if (name_length <= 0 || name_length > 253) return UV_EINVAL;
    char *pattern = malloc((size_t)name_length + 1);
    if (!pattern) { *status = GIZLANG_FAULT_MEMORY; return 0; }
    if (!gizlang_cstring(pattern, (size_t)name_length + 1, (uint64_t)name_address, name_length)) { free(pattern); return UV_EINVAL; }
    pthread_mutex_lock(&engines_lock);
    Credentials *at = credentials_head; while (at && at->id != credentials) at = at->next;
    Credentials *target = credentials_head; while (target && target->id != other) target = target->next;
    int64_t result = !at || (other && !target) ? UV_EINVAL : alias_set(&at->aliases, &pattern, other);
    pthread_mutex_unlock(&engines_lock); free(pattern);
    return result;
}
/* The credentials CREDENTIALS' bytes with a reference, or NULL (a task fault) when there are none. */
static Pem *pem_of(int32_t *status, int64_t credentials) {
    pthread_once(&engines_once, engines_init);
    pthread_mutex_lock(&engines_lock);
    Credentials *at = credentials_head; while (at && at->id != credentials) at = at->next;
    Pem *pem = at ? at->pem : NULL;
    if (pem) pem_retain(pem);
    pthread_mutex_unlock(&engines_lock);
    if (!pem) *status = gizlang_fault_because(GIZLANG_FAULT_TASK, "the TLS credentials are not there (they were disposed)");
    return pem;
}
/* The PEM chain of credentials CREDENTIALS: sdk/net/tls.giz builds and checks their OCSP request and answer. */
void gizlang_tls_chain(int32_t *status, Gizlang_Context *context, int64_t credentials, Gizlang_OwnedSlice *out) {
    out->address = 0; out->length = 0;
    Pem *pem = pem_of(status, credentials);
    if (!pem) return;
    unsigned char *copy = gizlang_buffer_allocate(context, (uint64_t)pem->chain_length);
    if (copy) { if (pem->chain_length > 0) memcpy(copy, pem->data, (size_t)pem->chain_length); *out = (Gizlang_OwnedSlice){(uint64_t)(uintptr_t)copy, pem->chain_length}; }
    else *status = GIZLANG_FAULT_MEMORY;
    pem_release(pem);
}
/* Keeps the OCSP answer at ADDRESS, which sdk/net/tls.giz checked against the PEM chain at CHAIN, for stapling: 0, or
 * UV_EAGAIN when the credentials were replaced since. */
int64_t gizlang_tls_ocsp_staple(int32_t *status, Gizlang_Context *context, int64_t credentials, int64_t address, int64_t length,
                                int64_t chain, int64_t chain_length) {
    (void)context;
    if (!gizlang_span_ok(chain, chain_length) || !gizlang_span_ok(address, length)
        || chain_length > MOST_PEM_BYTES || length > MOST_PEM_BYTES) return UV_EINVAL;
    Pem *pem = pem_of(status, credentials);
    if (!pem) return 0;
    Pem *stapled = NULL;
    if (pem->chain_length == chain_length && (chain_length == 0 || memcmp(pem->data, (const void *)(uintptr_t)chain, (size_t)chain_length) == 0)) {
        stapled = pem_new((int64_t)(uintptr_t)pem->data, pem->chain_length, (int64_t)(uintptr_t)(pem->data + pem->chain_length),
                          pem->key_length, address, length);
        if (!stapled) { pem_release(pem); *status = GIZLANG_FAULT_MEMORY; return 0; }
    }
    int64_t result = UV_EAGAIN;
    pthread_mutex_lock(&engines_lock);
    Credentials *at = credentials_head; while (at && at->id != credentials) at = at->next;
    // Only the bytes the answer was checked against take it: a replacement in between keeps its own.
    if (stapled && at && at->pem == pem) { at->pem = stapled; stapled = NULL; pem_release(pem); result = 0; }
    pthread_mutex_unlock(&engines_lock);
    if (stapled) free(stapled);
    pem_release(pem);
    return result;
}
/* The bytes of the credentials that answer for NAME among the aliases of CREDENTIALS, with a reference; NULL when none
 * does. */
static Pem *pem_alias(int64_t credentials, const char *name) {
    Pem *pem = NULL;
    pthread_mutex_lock(&engines_lock);
    Credentials *at = credentials_head; while (at && at->id != credentials) at = at->next;
    for (Alias *a = at ? at->aliases : NULL; a && !pem; a = a->next) {
        if (!name_matches(a->pattern, name)) continue;
        Credentials *target = credentials_head; while (target && target->id != a->id) target = target->next;
        if (target) { pem = target->pem; pem_retain(pem); }
    }
    pthread_mutex_unlock(&engines_lock);
    return pem;
}
/* The server ENGINE paused at the name its client asked for: it goes on with the credentials of the alias that answers
 * for the name, or with its own. Its progress, as gizlang_tls_feed's. */
static int64_t engine_choose(int32_t *status, Gizlang_Context *context, Engine *engine) {
    char name[256];
    int64_t length = gizlang_tls_name(status, context, engine->id, (int64_t)(uintptr_t)name, (int64_t)sizeof name - 1);
    if (*status) return 0;
    Pem *pem = NULL;
    if (length >= 0 && length < (int64_t)sizeof name) { name[length] = 0; pem = pem_alias(engine->credentials, name); }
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
    pthread_once(&engines_once, engines_init);
    if (chain_length <= 0 || chain_length > MOST_PEM_BYTES || key_length <= 0 || key_length > MOST_PEM_BYTES
        || !gizlang_span_ok(chain_address, chain_length) || !gizlang_span_ok(key_address, key_length)) return UV_EINVAL;
    int64_t usable = gizlang_tls_check(status, context, chain_address, chain_length, key_address, key_length);
    if (*status) return 0;
    if (!usable) return UV_EINVAL;
    Pem *pem = pem_new(chain_address, chain_length, key_address, key_length, 0, 0);
    if (!pem) { *status = GIZLANG_FAULT_MEMORY; return 0; }
    pthread_mutex_lock(&engines_lock);
    if (previous) {
        Credentials *at = credentials_head; while (at && at->id != previous) at = at->next;
        if (!at) { pthread_mutex_unlock(&engines_lock); free(pem); *status = gizlang_fault_because(GIZLANG_FAULT_TASK, "the TLS credentials to replace are not there (they were disposed)"); return 0; }
        Pem *old = at->pem; at->pem = pem;
        pthread_mutex_unlock(&engines_lock); pem_release(old); return previous;
    }
    Credentials *value = calloc(1, sizeof *value);
    if (!value || credentials_id == INT64_MAX) {
        pthread_mutex_unlock(&engines_lock); free(value); free(pem); *status = GIZLANG_FAULT_MEMORY; return 0;
    }
    value->id = ++credentials_id; value->pem = pem; value->next = credentials_head; credentials_head = value;
    pthread_mutex_unlock(&engines_lock);
    value->end.run = credentials_end; gizlang_task_defer(context, &value->end); return value->id;
}
int64_t gizlang_tls_server(int32_t *status, Gizlang_Context *context, int64_t handle, int64_t credentials, int64_t lazy) {
    pthread_once(&engines_once, engines_init);
    engines_drain(status, context);
    if (*status) return 0;
    pthread_mutex_lock(&engines_lock);
    Credentials *at = credentials_head; while (at && at->id != credentials) at = at->next;
    Pem *pem = at ? at->pem : NULL; int64_t named = at && at->aliases;
    if (pem) pem_retain(pem);
    pthread_mutex_unlock(&engines_lock);
    if (!pem) { *status = gizlang_fault_because(GIZLANG_FAULT_TASK, "the TLS credentials are not there (they were disposed)"); return 0; }
    uint8_t random[64];
    int error = getentropy(random, sizeof random) ? -errno : 0;
    Engine *engine = error ? NULL : calloc(1, sizeof *engine);
    if (engine) {
        engine->credentials = credentials;
        engine->id = gizlang_tls_accept(status, context, (int64_t)(uintptr_t)pem->data, pem->chain_length,
                                        (int64_t)(uintptr_t)(pem->data + pem->chain_length), pem->key_length,
                                        (int64_t)(uintptr_t)pem_staple(pem), pem->staple_length, (int64_t)(uintptr_t)random,
                                        named);
    }
    pem_release(pem);
    if (error) return error;
    if (!engine) return UV_ENOMEM;
    if (*status || engine->id == 0) { free(engine); return *status ? 0 : UV_EINVAL; }
    engine->world = gizlang_tls_mark(status, context);
    return engine_start(status, context, handle, engine, lazy, NULL, 0);
}
/* The PEM bytes that answer a client asking for the name at NAME: an alias's, none (0 bytes) when no alias answers, and
 * the credentials' own for an empty name. The lengths of the chain and the key (8 bytes each, the host's order), then
 * the chain, the key and the OCSP answer: the QUIC server of gizlang/quic reads them (sdk/net/tls.giz identity). */
void gizlang_tls_identity(int32_t *status, Gizlang_Context *context, int64_t credentials, int64_t name_address,
                          int64_t name_length, Gizlang_OwnedSlice *out) {
    out->address = 0; out->length = 0;
    Pem *pem = NULL;
    if (name_length == 0) pem = pem_of(status, credentials);
    else {
        char name[256]; if (!gizlang_cstring(name, sizeof name, (uint64_t)name_address, name_length)) return;
        pthread_once(&engines_once, engines_init); pem = pem_alias(credentials, name);
    }
    if (!pem) return;
    int64_t held = pem->chain_length + pem->key_length + pem->staple_length;
    unsigned char *copy = gizlang_buffer_allocate(context, (uint64_t)(16 + held));
    if (copy) {
        memcpy(copy, &pem->chain_length, 8); memcpy(copy + 8, &pem->key_length, 8); memcpy(copy + 16, pem->data, (size_t)held);
        *out = (Gizlang_OwnedSlice){(uint64_t)(uintptr_t)copy, 16 + held};
    } else *status = GIZLANG_FAULT_MEMORY;
    pem_release(pem);
}
