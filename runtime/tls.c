// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

/* TLS over a TCP stream of gizlang:system, behind gizlang:tls (sdk/net/tls.giz).
 *
 * OpenSSL runs over memory BIOs: it never touches the socket. Its records go
 * through the stream's own transport (runtime/stream.h), so a handshake,
 * read or write suspends only the calling task and cancellation behaves as
 * on any stream. Once the handshake succeeds the TLS state becomes the
 * stream's layer; the program keeps using the same Stream.
 *
 * Failures are IoError codes: GIZLANG_TLS_VERIFY - (X509 verify result) when
 * the peer's certificate is rejected, GIZLANG_TLS_PROTOCOL - (OpenSSL reason)
 * otherwise. Only programs that import gizlang:tls link this file and
 * libssl/libcrypto. */
#include "stream.h"
#include "runtime.h"
#ifdef _WIN32
#include "win32.h"
#else
#include <arpa/inet.h>
#include <errno.h>
#include <unistd.h>
#endif
#include <limits.h>
#include <stdbool.h>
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
#ifndef GIZLANG_LIBC
#include <openssl/err.h>
#include <openssl/pem.h>
#include <openssl/ssl.h>
#include <openssl/x509v3.h>
/* OPENSSL_malloc and OPENSSL_free name this file (__FILE__) in the object, which a release must not hold. */
#define tls_malloc(size) CRYPTO_malloc((size), "", 0)
#define tls_free(pointer) CRYPTO_free((pointer), "", 0)
#ifdef __APPLE__
/* The C interface of CoreFoundation and Security that native trust uses, as
 * Apple documents it. The release SDK stub has no headers of these frameworks
 * (no open-source CoreFoundation matches the macOS 14 Security headers); it
 * links them through TBD stubs (tools/macos). */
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

enum { CHUNK = 16384, MOST_AUTHORITY_BYTES = 65536 };

#ifdef __APPLE__
/* Native trust is a policy decision, not a copied/root-store snapshot. Only
 * this SSL owner's private application data contains retained verification. */
enum { MOST_PEER_CERTIFICATES=32, MOST_PEER_CERTIFICATE_BYTES=65536, MOST_PEER_CHAIN_BYTES=262144 };
typedef struct { SecTrustRef trust; int done; int32_t result; } DarwinTrust;
static void darwin_trust_release(SSL *ssl){
    DarwinTrust *state=SSL_get_app_data(ssl);
    if(state){SSL_set_app_data(ssl,NULL);if(state->trust)CFRelease(state->trust);free(state);}
}
static int darwin_certificate(CFMutableArrayRef chain,X509 *certificate,size_t *total){
    if(!certificate)return 0;
    int size=i2d_X509(certificate,NULL);
    if(size<=0||size>MOST_PEER_CERTIFICATE_BYTES||(size_t)size>MOST_PEER_CHAIN_BYTES-*total)return 0;
    unsigned char *data=tls_malloc((size_t)size);if(!data)return 0;
    unsigned char *at=data;int written=i2d_X509(certificate,&at);
    CFDataRef der=written==size?CFDataCreate(kCFAllocatorDefault,data,size):NULL;tls_free(data);
    SecCertificateRef value=der?SecCertificateCreateWithData(kCFAllocatorDefault,der):NULL;
    if(der)CFRelease(der);if(!value)return 0;
    CFArrayAppendValue(chain,value);CFRelease(value);*total+=(size_t)size;return 1;
}
static SecTrustRef darwin_peer_trust(X509_STORE_CTX *store,SSL *ssl){
    X509_VERIFY_PARAM *params=SSL_get0_param(ssl);
    const char *host=X509_VERIFY_PARAM_get0_host(params,0);char *ip=NULL;
    if(!host){ip=X509_VERIFY_PARAM_get1_ip_asc(params);host=ip;}
    CFStringRef name=host?CFStringCreateWithCString(kCFAllocatorDefault,host,kCFStringEncodingUTF8):NULL;
    tls_free(ip);if(!name)return NULL;
    SecPolicyRef policy=SecPolicyCreateSSL(true,name);CFRelease(name);if(!policy)return NULL;
    X509 *leaf=X509_STORE_CTX_get0_cert(store);STACK_OF(X509) *untrusted=X509_STORE_CTX_get0_untrusted(store);
    int count=untrusted?sk_X509_num(untrusted):0;
    if(!leaf||count<0||count>=MOST_PEER_CERTIFICATES){CFRelease(policy);return NULL;}
    CFMutableArrayRef chain=CFArrayCreateMutable(kCFAllocatorDefault,count+1,&kCFTypeArrayCallBacks);
    if(!chain){CFRelease(policy);return NULL;}
    size_t total=0;int ready=darwin_certificate(chain,leaf,&total);
    for(int index=0;ready&&index<count;index++){
        X509 *certificate=sk_X509_value(untrusted,index);
        if(!certificate){ready=0;break;}
        if(X509_cmp(certificate,leaf)!=0)ready=darwin_certificate(chain,certificate,&total);
    }
    SecTrustRef trust=NULL;
    if(ready&&SecTrustCreateWithCertificates(chain,policy,&trust)!=errSecSuccess){if(trust)CFRelease(trust);trust=NULL;}
    CFRelease(chain);CFRelease(policy);
    if(trust&&SecTrustSetNetworkFetchAllowed(trust,false)!=errSecSuccess){CFRelease(trust);trust=NULL;}
    return trust;
}
/* Runs only on the common libuv worker. No SSL/World/Task or language callback
 * crosses into this procedure; SecTrust and its immutable peer policy are held
 * until the existing I/O completion and cancellation settlement return. */
static int32_t darwin_evaluate(void *data){
    DarwinTrust *state=data;CFErrorRef error=NULL;
    Boolean accepted=SecTrustEvaluateWithError(state->trust,&error);
    if(error)CFRelease(error);
    return accepted?0:GIZLANG_TLS_VERIFY-X509_V_ERR_CERT_UNTRUSTED;
}
static int darwin_verify(X509_STORE_CTX *store,void *unused){
    (void)unused;SSL *ssl=X509_STORE_CTX_get_ex_data(store,SSL_get_ex_data_X509_STORE_CTX_idx());
    if(!ssl){X509_STORE_CTX_set_error(store,X509_V_ERR_APPLICATION_VERIFICATION);return 0;}
    DarwinTrust *state=SSL_get_app_data(ssl);
    if(!state){
        SecTrustRef trust=darwin_peer_trust(store,ssl);
        if(!trust){X509_STORE_CTX_set_error(store,X509_V_ERR_APPLICATION_VERIFICATION);return 0;}
        state=calloc(1,sizeof(*state));if(!state){CFRelease(trust);X509_STORE_CTX_set_error(store,X509_V_ERR_OUT_OF_MEM);return 0;}
        state->trust=trust;
        if(SSL_set_app_data(ssl,state)!=1){CFRelease(trust);free(state);X509_STORE_CTX_set_error(store,X509_V_ERR_OUT_OF_MEM);return 0;}
    }
    if(!state->done){
        if(SSL_set_retry_verify(ssl)!=1){X509_STORE_CTX_set_error(store,X509_V_ERR_APPLICATION_VERIFICATION);return 0;}
        return 1;
    }
    X509_STORE_CTX_set_error(store,state->result?X509_V_ERR_CERT_UNTRUSTED:X509_V_OK);
    return state->result==0;
}
#endif
static void release_ssl(SSL *ssl){
    if(!ssl)return;
#ifdef __APPLE__
    darwin_trust_release(ssl);
#endif
    SSL_free(ssl);
}

/* Send everything OpenSSL has queued; 0 or a negative code. */
/* One write from the memory BIO's own bytes: copying them out 16 KiB at a time
 * cost a copy of every record and a system call per 16 KiB of output. */
static int64_t flush(int32_t *status, Gizlang_Context *context, SSL *ssl, int64_t handle) {
    BIO *out = SSL_get_wbio(ssl);
    char *pending = NULL;
    long count = BIO_get_mem_data(out, &pending);
    if (count <= 0) return 0;
    int64_t sent = gizlang_stream_transmit(status, context, handle, pending, count);
    if (*status || sent < 0) return sent < 0 ? sent : 0;
    (void)BIO_reset(out);
    return 0;
}
/* The failure OpenSSL reports for `ssl` (or for loading, when NULL). */
static int64_t failure(SSL *ssl) {
    long verify = ssl ? SSL_get_verify_result(ssl) : X509_V_OK;
    unsigned long error = ERR_peek_last_error(); ERR_clear_error();
    if (verify != X509_V_OK && verify > 0 && verify < 1000) return GIZLANG_TLS_VERIFY - verify;
    return GIZLANG_TLS_PROTOCOL - (int64_t)(ERR_GET_REASON(error) % 1000);
}
static int handshake(SSL *ssl, void *data, int length) { (void)data; (void)length; return SSL_do_handshake(ssl); }
static int receive(SSL *ssl, void *data, int length) { return SSL_read(ssl, data, length); }
static int send_bytes(SSL *ssl, void *data, int length) { return SSL_write(ssl, data, length); }
/* Run `step` until it succeeds, feeding OpenSSL what the peer sends: its
 * result, 0 when the peer closed, or a negative code. */
static int64_t drive(int32_t *status, Gizlang_Context *context, SSL *ssl, int64_t handle,
                     int (*step)(SSL *, void *, int), void *data, int length) {
    for (;;) {
        ERR_clear_error();
        int result = step(ssl, data, length);
        int reason = result > 0 ? SSL_ERROR_NONE : SSL_get_error(ssl, result);
        int64_t error = flush(status, context, ssl, handle);
        if (*status) return 0;
        if (error < 0) return error;
        if (result > 0) return result;
        if (reason == SSL_ERROR_ZERO_RETURN) return 0;
#ifdef __APPLE__
        if(reason==SSL_ERROR_WANT_RETRY_VERIFY){
            DarwinTrust *state=SSL_get_app_data(ssl);
            if(!state||!state->trust||state->done)return GIZLANG_TLS_VERIFY-X509_V_ERR_APPLICATION_VERIFICATION;
            int64_t evaluated=gizlang_native_work(status,context,darwin_evaluate,state);
            if(*status)return 0;
            // Admission/cancellation/backend errors fail before accepting TLS.
            if(evaluated<0&&evaluated!=GIZLANG_TLS_VERIFY-X509_V_ERR_CERT_UNTRUSTED)return evaluated;
            state->result=(int32_t)evaluated;state->done=1;continue;
        }
#endif
        if (reason != SSL_ERROR_WANT_READ) return failure(ssl);
        char chunk[CHUNK];
        int64_t count = gizlang_stream_receive(status, context, handle, chunk, sizeof(chunk));
        if (*status) return 0;
        if (count < 0) return count;
        /* A peer that closes without close_notify ends a read like a clean
         * end; during a handshake or write it is a reset. */
        if (count == 0) return step == receive ? 0 : UV_ECONNRESET;
        BIO_write(SSL_get_rbio(ssl), chunk, (int)count);
    }
}

static int64_t layer_read(int32_t *status, Gizlang_Context *context, void *state, int64_t handle, void *into, int64_t limit) {
    return drive(status, context, state, handle, receive, into, limit > INT_MAX ? INT_MAX : (int)limit);
}
static int64_t layer_write(int32_t *status, Gizlang_Context *context, void *state, int64_t handle, const void *data, int64_t length) {
    int64_t written = 0;
    while (written < length) {
        int64_t part = length - written > INT_MAX ? INT_MAX : length - written;
        int64_t result = drive(status, context, state, handle, send_bytes, (char *)data + written, (int)part);
        if (*status) return 0;
        if (result <= 0) return result ? result : UV_ECONNRESET;
        written += result;
    }
    return written;
}
static void layer_finish(int32_t *status, Gizlang_Context *context, void *state, int64_t handle) {
    SSL_shutdown(state); flush(status, context, state, handle);
}
static void layer_release(void *state) { release_ssl(state); }
/* Records or plaintext that OpenSSL holds, or bytes in its input BIO: a read takes them without the connection. */
static int layer_pending(void *state) { SSL *ssl = state; return SSL_has_pending(ssl) || BIO_ctrl_pending(SSL_get_rbio(ssl)) > 0; }
static const char *layer_describe(int64_t code) {
    if (code <= GIZLANG_TLS_VERIFY) return X509_verify_cert_error_string(GIZLANG_TLS_VERIFY - code);
    const char *reason = ERR_reason_error_string(ERR_PACK(ERR_LIB_SSL, 0, (int)(GIZLANG_TLS_PROTOCOL - code)));
    return reason ? reason : "TLS handshake failed";
}
static const Gizlang_StreamLayer layer = {
    layer_read, layer_write, layer_finish, layer_release, layer_describe, GIZLANG_TLS_PROTOCOL, GIZLANG_TLS_LAST, layer_pending,
};

/* Handshake on a context ready for one side; 0 or a negative code. A lazy
 * server installs the layer at once and its first read runs the handshake
 * (SSL_read does), so accepting never waits on a client. A client that does
 * not CHECK puts HOST in SNI only (a name, not an address) and verifies no name. */
static int64_t start(int32_t *status, Gizlang_Context *context, int64_t handle, SSL_CTX *settings, const char *host, int lazy, int check) {
    SSL *ssl = SSL_new(settings);
    SSL_CTX_free(settings);
    BIO *in = BIO_new(BIO_s_mem()), *out = BIO_new(BIO_s_mem());
    if (!ssl || !in || !out) { release_ssl(ssl); BIO_free(in); BIO_free(out); *status = GIZLANG_FAULT_MEMORY; return 0; }
    SSL_set_bio(ssl, in, out);
    if (host) {
        unsigned char numeric[16];
        int literal = inet_pton(AF_INET, host, numeric) == 1 || inet_pton(AF_INET6, host, numeric) == 1;
        /* Names go in SNI; an address literal may not (RFC 6066). */
        int identified=!check?1:literal?X509_VERIFY_PARAM_set1_ip_asc(SSL_get0_param(ssl),host):SSL_set1_host(ssl,host);
        if ((!literal && *host && !SSL_set_tlsext_host_name(ssl, host)) || identified!=1) { int64_t error = failure(ssl); release_ssl(ssl); return error; }
        SSL_set_connect_state(ssl);
    } else SSL_set_accept_state(ssl);
    if (lazy) { int64_t installed = gizlang_stream_layer(status, handle, &layer, ssl); if (*status || installed) release_ssl(ssl); return *status ? 0 : installed; }
    int64_t result = drive(status, context, ssl, handle, handshake, NULL, 0);
    if (!*status && result > 0) result = gizlang_stream_layer(status, handle, &layer, ssl);
    else if (!*status && result == 0) result = UV_ECONNRESET;
    if (*status || result) release_ssl(ssl);
    return *status ? 0 : result;
}
/* Each PEM certificate in the bytes, given to `add`; how many. */
static int certificates(const void *data, int64_t length, SSL_CTX *settings, int (*add)(SSL_CTX *, X509 *, int),int public_ca) {
    BIO *source = BIO_new_mem_buf(data, (int)length);
    int count = 0;
    while(source){
        if(public_ca){
            char *remaining=NULL;long available=BIO_get_mem_data(source,&remaining);
            while(available>0&&(*remaining==' '||*remaining=='\t'||*remaining=='\r'||*remaining=='\n')){char skipped;BIO_read(source,&skipped,1);available=BIO_get_mem_data(source,&remaining);}
            if(!available)break;
            const char marker[]="-----BEGIN CERTIFICATE-----";
            if(available<(long)sizeof(marker)-1||memcmp(remaining,marker,sizeof(marker)-1)){count=-1;break;}
        }
        X509 *certificate=PEM_read_bio_X509(source,NULL,NULL,NULL);
        if(!certificate){if(public_ca)count=-1;break;}
        if(public_ca==1&&X509_check_ca(certificate)<=0){X509_free(certificate);count=-1;break;}
        // add consumes the certificate on success and failure.
        if(add(settings,certificate,count++)!=1){count=-1;break;}
    }
    BIO_free(source); ERR_clear_error();
    return count;
}
static int trust(SSL_CTX *settings, X509 *certificate, int index) {
    (void)index; int added = X509_STORE_add_cert(SSL_CTX_get_cert_store(settings), certificate);
    X509_free(certificate); return added;
}
static int chain(SSL_CTX *settings, X509 *certificate, int index) {
    if(index>0){int added=(int)SSL_CTX_add_extra_chain_cert(settings,certificate);if(added!=1)X509_free(certificate);return added;}
    int used = SSL_CTX_use_certificate(settings, certificate);
    X509_free(certificate); return used;
}
/* The system's trusted roots in SETTINGS; whether they loaded. */
static int system_roots(SSL_CTX *settings){
    int loaded=0;
#ifdef __APPLE__
    // SecTrust owns system trust; no OpenSSL paths, env overrides, copied
    // anchors, permissive callback or trust exception. Legacy renegotiation
    // is disabled so retained peer evaluation belongs to one handshake.
    SSL_CTX_set_options(settings,SSL_OP_NO_RENEGOTIATION);
    SSL_CTX_set_cert_verify_callback(settings,darwin_verify,NULL);loaded=1;
#elif defined(_WIN32)
    // The system ROOT store (OpenSSL 3.2+ winstore): OpenSSL's default paths name the build machine's folders.
    loaded=SSL_CTX_load_verify_store(settings,"org.openssl.winstore://")==1;
#else
    // The distribution's roots: OpenSSL's default paths name the folder it was built in (a managed or release
    // OpenSSL found no root on the hosts and every https fetch failed, 10/19). SSL_CERT_FILE or SSL_CERT_DIR still wins.
    if(getenv("SSL_CERT_FILE")||getenv("SSL_CERT_DIR")){loaded=SSL_CTX_set_default_verify_paths(settings)==1;}
    else{
        static const char *const bundles[]={"/etc/ssl/certs/ca-certificates.crt","/etc/pki/tls/certs/ca-bundle.crt","/etc/ssl/ca-bundle.pem","/etc/pki/tls/cacert.pem","/etc/pki/ca-trust/extracted/pem/tls-ca-bundle.pem","/etc/ssl/cert.pem"};
        for(size_t i=0;!loaded&&i<sizeof(bundles)/sizeof(bundles[0]);i++){loaded=access(bundles[i],R_OK)==0&&SSL_CTX_load_verify_locations(settings,bundles[i],NULL)==1;}
        if(!loaded){ERR_clear_error();loaded=SSL_CTX_set_default_verify_paths(settings)==1;}
    }
#endif
    return loaded;
}
/* One client context owner serves offline authority admission and handshakes.
 * Explicit authority never reads or falls back to a host root store. */
static SSL_CTX *client_settings(int32_t *status,const void *authority,int64_t length,int64_t *error){
    *error=0;SSL_CTX *settings=SSL_CTX_new(TLS_client_method());
    if(!settings){*status=GIZLANG_FAULT_MEMORY;return NULL;}
    SSL_CTX_set_min_proto_version(settings,TLS1_2_VERSION);SSL_CTX_set_verify(settings,SSL_VERIFY_PEER,NULL);
    int loaded=0;
    if(length){loaded=certificates(authority,length,settings,trust,1)>0;}
    else loaded=system_roots(settings);
    if(!loaded){SSL_CTX_free(settings);ERR_clear_error();*error=GIZLANG_TLS_VERIFY-X509_V_ERR_UNABLE_TO_GET_ISSUER_CERT_LOCALLY;return NULL;}return settings;
}
int64_t gizlang_tls_authority(int32_t *status,Gizlang_Context *context,int64_t address,int64_t length){
    (void)context;if(length<=0||length>MOST_AUTHORITY_BYTES)return UV_EINVAL;
    int64_t error=0;SSL_CTX *settings=client_settings(status,(const void *)(uintptr_t)address,length,&error);if(settings)SSL_CTX_free(settings);return error;
}

/* Secure a connected stream as the client of `host`, verifying the server's
 * certificate against the PEM `authority`, or the system's roots when empty. */
int64_t gizlang_tls_client(int32_t *status, Gizlang_Context *context, int64_t handle, int64_t host_address, int64_t host_length,
                           int64_t authority, int64_t authority_length) {
    char host[256];
    if (host_length <= 0 || host_length >= (int64_t)sizeof(host) || authority_length < 0 || authority_length > MOST_AUTHORITY_BYTES) return UV_EINVAL;
    memcpy(host, (const void *)(uintptr_t)host_address, (size_t)host_length); host[host_length] = 0;
    if (memchr(host, 0, (size_t)host_length)) return UV_EINVAL;
    int64_t error=0;SSL_CTX *settings=client_settings(status,(const void *)(uintptr_t)authority,authority_length,&error);if(!settings)return error;
    return start(status, context, handle, settings, host, 0, 1);
}

/* A client that checks the server's certificate but does not refuse it, as Node's TLS client: its caller decides
 * (rejectUnauthorized) from gizlang_tls_session's verify result. NAME goes in SNI when it is a name, not an address;
 * AUTHORITY replaces the system's roots when it is not empty. The host check is the caller's (checkServerIdentity). */
int64_t gizlang_tls_client_unchecked(int32_t *status, Gizlang_Context *context, int64_t handle, int64_t name_address, int64_t name_length,
                                     int64_t authority, int64_t authority_length) {
    char name[256];
    if (name_length < 0 || name_length >= (int64_t)sizeof(name) || authority_length < 0 || authority_length > MOST_AUTHORITY_BYTES) return UV_EINVAL;
    memcpy(name, (const void *)(uintptr_t)name_address, (size_t)name_length); name[name_length] = 0;
    if (memchr(name, 0, (size_t)name_length)) return UV_EINVAL;
    SSL_CTX *settings = SSL_CTX_new(TLS_client_method());
    if (!settings) { *status = GIZLANG_FAULT_MEMORY; return 0; }
    SSL_CTX_set_min_proto_version(settings, TLS1_2_VERSION);
    SSL_CTX_set_verify(settings, SSL_VERIFY_NONE, NULL);
    // A store that fails to load leaves the result an error (unable to get the issuer), as Node reports it.
    if (authority_length) (void)certificates((const void *)(uintptr_t)authority, authority_length, settings, trust, 0);
    else (void)system_roots(settings);
    ERR_clear_error();
    return start(status, context, handle, settings, name, 0, 0);
}
/* What Node's TLSWrap reports of a secured stream, as lines of tab-separated fields: protocol, cipher, standardName,
 * servername, verify (the X509 result) and verifyText, then the peer's certificate when it sent one: subject and issuer
 * (one line per entry: subject.CN, issuer.O, ...), subjectaltname, valid_from, valid_to, serialNumber, fingerprint,
 * fingerprint256 and raw (hex DER). Empty when the stream has no TLS. */
void gizlang_tls_session(int32_t *status, Gizlang_Context *context, int64_t handle, Gizlang_OwnedSlice *out) {
    out->address = 0; out->length = 0;
    SSL *ssl = gizlang_stream_layer_state(status, handle, &layer);
    if (!ssl) return;
    BIO *text = BIO_new(BIO_s_mem());
    if (!text) { *status = GIZLANG_FAULT_MEMORY; return; }
    const SSL_CIPHER *cipher = SSL_get_current_cipher(ssl);
    const char *servername = SSL_get_servername(ssl, TLSEXT_NAMETYPE_host_name);
    long verify = SSL_get_verify_result(ssl);
    BIO_printf(text, "protocol\t%s\ncipher\t%s\nstandardName\t%s\nservername\t%s\nverify\t%ld\nverifyText\t%s\n", SSL_get_version(ssl),
               cipher ? SSL_CIPHER_get_name(cipher) : "", cipher ? SSL_CIPHER_standard_name(cipher) : "", servername ? servername : "",
               verify, X509_verify_cert_error_string(verify));
    X509 *peer = SSL_get1_peer_certificate(ssl);
    if (peer) {
        const char *sides[] = {"subject", "issuer"};
        X509_NAME *names[] = {X509_get_subject_name(peer), X509_get_issuer_name(peer)};
        for (int side = 0; side < 2; side++) {
            for (int i = 0; i < X509_NAME_entry_count(names[side]); i++) {
                X509_NAME_ENTRY *entry = X509_NAME_get_entry(names[side], i);
                unsigned char *value = NULL;
                int length = ASN1_STRING_to_UTF8(&value, X509_NAME_ENTRY_get_data(entry));
                if (length < 0) continue;
                BIO_printf(text, "%s.%s\t%.*s\n", sides[side], OBJ_nid2sn(OBJ_obj2nid(X509_NAME_ENTRY_get_object(entry))), length, value);
                tls_free(value);
            }
        }
        int at = X509_get_ext_by_NID(peer, NID_subject_alt_name, -1);
        if (at >= 0) { BIO_printf(text, "subjectaltname\t"); X509V3_EXT_print(text, X509_get_ext(peer, at), 0, 0); BIO_printf(text, "\n"); }
        BIO_printf(text, "valid_from\t"); ASN1_TIME_print(text, X509_get0_notBefore(peer));
        BIO_printf(text, "\nvalid_to\t"); ASN1_TIME_print(text, X509_get0_notAfter(peer));
        BIGNUM *serial = ASN1_INTEGER_to_BN(X509_get0_serialNumber(peer), NULL);
        char *hex = serial ? BN_bn2hex(serial) : NULL;
        BIO_printf(text, "\nserialNumber\t%s\n", hex ? hex : "");
        tls_free(hex); BN_free(serial);
        const char *digests[] = {"fingerprint", "fingerprint256"};
        const EVP_MD *kinds[] = {EVP_sha1(), EVP_sha256()};
        for (int d = 0; d < 2; d++) {
            unsigned char md[EVP_MAX_MD_SIZE]; unsigned int size = 0;
            if (X509_digest(peer, kinds[d], md, &size) != 1) continue;
            BIO_printf(text, "%s\t", digests[d]);
            for (unsigned int i = 0; i < size; i++) BIO_printf(text, i ? ":%02X" : "%02X", md[i]);
            BIO_printf(text, "\n");
        }
        unsigned char *der = NULL;
        int length = i2d_X509(peer, &der);
        if (length > 0) { BIO_printf(text, "raw\t"); for (int i = 0; i < length; i++) BIO_printf(text, "%02x", der[i]); BIO_printf(text, "\n"); }
        tls_free(der);
        X509_free(peer);
    }
    ERR_clear_error();
    char *data = NULL;
    long count = BIO_get_mem_data(text, &data);
    unsigned char *copy = count > 0 ? gizlang_buffer_allocate(context, (uint64_t)count) : NULL;
    if (count > 0 && !copy) *status = GIZLANG_FAULT_MEMORY;
    else if (count > 0) { memcpy(copy, data, (size_t)count); *out = (Gizlang_OwnedSlice){(uint64_t)(uintptr_t)copy, (int64_t)count}; }
    BIO_free(text);
}
/* ALPN (RFC 7301): h2 when the client offers it, else http/1.1. gizlang:http
 * serves HTTP/2 on a connection that starts with its preface; a client that
 * offers neither gets no protocol, as before ALPN. */
static int alpn_select(SSL *ssl, const unsigned char **out, unsigned char *out_length,
                       const unsigned char *offered, unsigned int offered_length, void *argument) {
    (void)ssl; (void)argument;
    static const unsigned char preferred[] = "\x02h2\x08http/1.1";
    unsigned char *selected = NULL;
    if (SSL_select_next_proto(&selected, out_length, preferred, sizeof(preferred) - 1, offered, offered_length) != OPENSSL_NPN_NEGOTIATED) return SSL_TLSEXT_ERR_NOACK;
    *out = selected;
    return SSL_TLSEXT_ERR_OK;
}
/* Secure an accepted stream as a server presenting the PEM certificate chain
 * (the server's own certificate first) and its PEM private key. */
/* HTTP/3 transport (RFC 9000, RFC 9114): the QUIC server of OpenSSL 3.5 or later, found at run time (dlsym), so a host with an older
 * OpenSSL still runs everything else and `gizlang_quic_supported` says 0. OpenSSL owns the UDP socket; gizlang:http3 drives it:
 * `wait` sleeps off the event loop until a datagram or the next timer, `events` runs the engine, and the connections and streams
 * are non-blocking handles. A handle belongs to the thread that opened it. */
#ifndef _WIN32
#include <dlfcn.h>
#include <fcntl.h>
#include <netinet/in.h>
#include <poll.h>
#include <sys/socket.h>
#include <sys/time.h>
#include <unistd.h>
enum { QUIC_LISTENER = 1, QUIC_CONNECTION, QUIC_STREAM };
enum { QUIC_ACCEPT_NO_BLOCK = 1, QUIC_STREAM_UNI = 1, QUIC_STREAM_NO_BLOCK = 2, QUIC_WRITE_CONCLUDE = 1, QUIC_STREAM_BIDI_TYPE = 3, QUIC_NO_DEFAULT_STREAM = 0 };
typedef struct { uint64_t error_code; } QuicReset;
typedef struct { uint64_t error_code; const char *reason; } QuicShutdown;
static struct QuicApi {
    int checked, supported;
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
static void *quic_symbol(const char *name) { return dlsym(RTLD_DEFAULT, name); }
static int quic_ready(void) {
    if (!quic_api.checked) {
        quic_api.server_method = quic_symbol("OSSL_QUIC_server_method"); quic_api.new_listener = quic_symbol("SSL_new_listener");
        quic_api.listen = quic_symbol("SSL_listen"); quic_api.accept_connection = quic_symbol("SSL_accept_connection");
        quic_api.accept_stream = quic_symbol("SSL_accept_stream"); quic_api.new_stream = quic_symbol("SSL_new_stream");
        quic_api.handle_events = quic_symbol("SSL_handle_events"); quic_api.get_event_timeout = quic_symbol("SSL_get_event_timeout");
        quic_api.write_ex2 = quic_symbol("SSL_write_ex2"); quic_api.conclude = quic_symbol("SSL_stream_conclude");
        quic_api.stream_type = quic_symbol("SSL_get_stream_type"); quic_api.stream_reset = quic_symbol("SSL_stream_reset");
        quic_api.shutdown_ex = quic_symbol("SSL_shutdown_ex"); quic_api.set_blocking = quic_symbol("SSL_set_blocking_mode");
        quic_api.set_default_stream_mode = quic_symbol("SSL_set_default_stream_mode");
        quic_api.supported = quic_api.server_method && quic_api.new_listener && quic_api.listen && quic_api.accept_connection && quic_api.accept_stream
            && quic_api.new_stream && quic_api.handle_events && quic_api.get_event_timeout && quic_api.write_ex2 && quic_api.conclude && quic_api.stream_type
            && quic_api.stream_reset && quic_api.shutdown_ex && quic_api.set_blocking && quic_api.set_default_stream_mode;
        quic_api.checked = 1;
    }
    return quic_api.supported;
}
/* h3 only (RFC 9114 §3.1). */
static int alpn_select_h3(SSL *ssl, const unsigned char **out, unsigned char *out_length,
                          const unsigned char *offered, unsigned int offered_length, void *argument) {
    (void)ssl; (void)argument;
    static const unsigned char preferred[] = "\x02h3";
    unsigned char *selected = NULL;
    if (SSL_select_next_proto(&selected, out_length, preferred, sizeof(preferred) - 1, offered, offered_length) != OPENSSL_NPN_NEGOTIATED) return SSL_TLSEXT_ERR_ALERT_FATAL;
    *out = selected;
    return SSL_TLSEXT_ERR_OK;
}
#endif

typedef int (*AlpnSelect)(SSL *, const unsigned char **, unsigned char *, const unsigned char *, unsigned int, void *);
static SSL_CTX *server_settings_for(const SSL_METHOD *method, AlpnSelect select, int32_t *status, int64_t chain_address, int64_t chain_length,
                               int64_t key_address, int64_t key_length, int64_t *error) {
    *error=0;
    if (chain_length <= 0 || chain_length > MOST_AUTHORITY_BYTES || key_length <= 0 || key_length > MOST_AUTHORITY_BYTES) { *error=UV_EINVAL; return NULL; }
    SSL_CTX *settings = SSL_CTX_new(method);
    if (!settings) { *status = GIZLANG_FAULT_MEMORY; return NULL; }
    SSL_CTX_set_min_proto_version(settings, TLS1_2_VERSION);
    SSL_CTX_set_alpn_select_cb(settings, select, NULL);
    BIO *source = BIO_new_mem_buf((const void *)(uintptr_t)key_address, (int)key_length);
    EVP_PKEY *key = source ? PEM_read_bio_PrivateKey(source, NULL, NULL, NULL) : NULL;
    BIO_free(source);
    int ready = certificates((const void *)(uintptr_t)chain_address, chain_length, settings, chain,2) > 0
             && key && SSL_CTX_use_PrivateKey(settings, key) == 1 && SSL_CTX_check_private_key(settings) == 1;
    EVP_PKEY_free(key);
    if (!ready) { *error = failure(NULL); SSL_CTX_free(settings); return NULL; }
    return settings;
}
static SSL_CTX *server_settings(int32_t *status, int64_t chain_address, int64_t chain_length, int64_t key_address, int64_t key_length, int64_t *error) {
    return server_settings_for(TLS_server_method(), alpn_select, status, chain_address, chain_length, key_address, key_length, error);
}

/* OpenSSL contexts cannot be source values. This one TLS primitive owns them.
 * The creating task owns the cell until its children settle. A locked registry
 * validates monotonically issued IDs, including IDs shared with Task.thread.
 * SSL_new retains a snapshot; replacement never alters an established SSL. */
typedef struct Credentials {
    Gizlang_TaskDefer end;
    int64_t id;
    SSL_CTX *settings;
    unsigned char *staple; long staple_length;
    char *chain; int64_t chain_length;  /* the PEM chain, which an OCSP answer was checked against */
    uint64_t generation;  /* how often the credentials were replaced */
    SSL_CTX *quic;  /* the same certificate for QUIC (HTTP/3); NULL when the OpenSSL has no QUIC server */
    struct Alias *aliases;  /* the names that other credentials answer for */
    struct Credentials *next;
} Credentials;
static uv_once_t credentials_once=UV_ONCE_INIT;
static uv_mutex_t credentials_lock;
static Credentials *credentials_head;
static int64_t credentials_id;
static void credentials_init(void){uv_mutex_init(&credentials_lock);}
static void credentials_end(Gizlang_Context *context,Gizlang_TaskDefer *end){
    (void)context;Credentials *value=(Credentials *)end;
    uv_mutex_lock(&credentials_lock);
    Credentials **at=&credentials_head;while(*at&&*at!=value)at=&(*at)->next;
    if(*at)*at=value->next;
    SSL_CTX *old=value->settings;uv_mutex_unlock(&credentials_lock);
    SSL_CTX_free(old);SSL_CTX_free(value->quic);free(value->staple);free(value->chain);
    aliases_free(&value->aliases);
    free(value);
}
/* The credentials NAME selects among those that VALUE answers for, with the lock held; NULL when none. */
static Credentials *alias_target(Credentials *value,const char *name){
    for(Alias *a=value->aliases;a;a=a->next)if(name_matches(a->pattern,name)){
        Credentials *at=credentials_head;while(at&&at->id!=a->id)at=at->next;return at;
    }
    return NULL;
}
/* TLS over TCP: the handshake continues with the context of the credentials that answer for the name (its certificate, its stapled status). */
static int sni_tls(SSL *ssl,int *alert,void *argument){
    (void)alert;const char *name=SSL_get_servername(ssl,TLSEXT_NAMETYPE_host_name);
    if(!name)return SSL_TLSEXT_ERR_OK;
    uv_mutex_lock(&credentials_lock);
    Credentials *target=alias_target(argument,name);SSL_CTX *other=target?target->settings:NULL;if(other)SSL_CTX_up_ref(other);
    uv_mutex_unlock(&credentials_lock);
    if(other){SSL_set_SSL_CTX(ssl,other);SSL_CTX_free(other);}
    return SSL_TLSEXT_ERR_OK;
}
/* QUIC: the connection takes the certificate, key and chain of the credentials that answer for the name. */
static int sni_quic(SSL *ssl,int *alert,void *argument){
    (void)alert;const char *name=SSL_get_servername(ssl,TLSEXT_NAMETYPE_host_name);
    if(!name)return SSL_TLSEXT_ERR_OK;
    uv_mutex_lock(&credentials_lock);
    Credentials *target=alias_target(argument,name);SSL_CTX *other=target?target->settings:NULL;
    if(other){STACK_OF(X509) *extra=NULL;SSL_CTX_get_extra_chain_certs(other,&extra);
        SSL_use_cert_and_key(ssl,SSL_CTX_get0_certificate(other),SSL_CTX_get0_privatekey(other),extra,1);}
    uv_mutex_unlock(&credentials_lock);
    return SSL_TLSEXT_ERR_OK;
}
static void sni_use(SSL_CTX *settings,SSL_CTX *quic,Credentials *value){
    SSL_CTX_set_tlsext_servername_callback(settings,sni_tls);SSL_CTX_set_tlsext_servername_arg(settings,value);
    if(quic){SSL_CTX_set_tlsext_servername_callback(quic,sni_quic);SSL_CTX_set_tlsext_servername_arg(quic,value);}
}
/* Credentials CREDENTIALS answer for NAME with credentials OTHER (0: no longer). */
int64_t gizlang_tls_alias(int32_t *status,Gizlang_Context *context,int64_t credentials,int64_t name_address,int64_t name_length,int64_t other){
    (void)context;uv_once(&credentials_once,credentials_init);
    if(name_length<=0||name_length>253)return UV_EINVAL;
    char *pattern=malloc((size_t)name_length+1);if(!pattern){*status=GIZLANG_FAULT_MEMORY;return 0;}
    memcpy(pattern,(const void *)(uintptr_t)name_address,(size_t)name_length);pattern[name_length]=0;
    uv_mutex_lock(&credentials_lock);
    Credentials *at=credentials_head;while(at&&at->id!=credentials)at=at->next;
    Credentials *target=credentials_head;while(target&&target->id!=other)target=target->next;
    int64_t result=0;
    if(!at||(other&&!target))result=UV_EINVAL;
    else result=alias_set(&at->aliases,&pattern,other);
    uv_mutex_unlock(&credentials_lock);free(pattern);return result;
}
/* OCSP stapling: the response of the certificate's responder is kept with the credentials, and a client that asks for the status
 * gets it in the handshake. A replacement of the credentials drops it, since the certificate changed. */
static int staple_send(SSL *ssl, void *arg){
    Credentials *value=arg;unsigned char *copy=NULL;long length=0;
    uv_mutex_lock(&credentials_lock);
    if(value->staple&&(copy=tls_malloc((size_t)value->staple_length))){memcpy(copy,value->staple,(size_t)value->staple_length);length=value->staple_length;}
    uv_mutex_unlock(&credentials_lock);
    if(!copy)return SSL_TLSEXT_ERR_NOACK;
    if(!SSL_set_tlsext_status_ocsp_resp(ssl,copy,length)){tls_free(copy);return SSL_TLSEXT_ERR_NOACK;}
    return SSL_TLSEXT_ERR_OK;
}
static void staple_use(SSL_CTX *settings,Credentials *value){SSL_CTX_set_tlsext_status_cb(settings,staple_send);SSL_CTX_set_tlsext_status_arg(settings,value);}
/* The PEM chain of credentials CREDENTIALS: sdk/net/tls.giz builds and checks their OCSP request and answer. */
void gizlang_tls_chain(int32_t *status,Gizlang_Context *context,int64_t credentials,Gizlang_OwnedSlice *out){
    out->address=0;out->length=0;uv_once(&credentials_once,credentials_init);
    uv_mutex_lock(&credentials_lock);
    Credentials *at=credentials_head;while(at&&at->id!=credentials)at=at->next;
    int64_t length=at?at->chain_length:0;char *copy=length>0?malloc((size_t)length):NULL;
    if(copy)memcpy(copy,at->chain,(size_t)length);
    uv_mutex_unlock(&credentials_lock);
    if(!at){*status=GIZLANG_FAULT_TASK;return;}
    unsigned char *data=copy?gizlang_buffer_allocate(context,(uint64_t)length):NULL;
    if(!data){free(copy);*status=GIZLANG_FAULT_MEMORY;return;}
    memcpy(data,copy,(size_t)length);free(copy);*out=(Gizlang_OwnedSlice){(uint64_t)(uintptr_t)data,length};
}
/* Keeps the OCSP answer at ADDRESS, which sdk/net/tls.giz checked against the PEM chain at CHAIN, for stapling: 0, or
 * UV_EAGAIN when the credentials were replaced since. */
int64_t gizlang_tls_ocsp_staple(int32_t *status,Gizlang_Context *context,int64_t credentials,int64_t address,int64_t length,
                                int64_t chain,int64_t chain_length){
    (void)context;uv_once(&credentials_once,credentials_init);
    unsigned char *copy=length>0?malloc((size_t)length):NULL;
    if(!copy){*status=GIZLANG_FAULT_MEMORY;return 0;}
    memcpy(copy,(const void *)(uintptr_t)address,(size_t)length);
    uv_mutex_lock(&credentials_lock);
    Credentials *at=credentials_head;while(at&&at->id!=credentials)at=at->next;
    int64_t result=UV_EAGAIN;
    if(at&&at->chain_length==chain_length&&memcmp(at->chain,(const void *)(uintptr_t)chain,(size_t)chain_length)==0){
        free(at->staple);at->staple=copy;at->staple_length=(long)length;copy=NULL;result=0;
    }
    uv_mutex_unlock(&credentials_lock);free(copy);
    if(!at)*status=GIZLANG_FAULT_TASK;
    return result;
}
int64_t gizlang_tls_credentials(int32_t *status,Gizlang_Context *context,int64_t chain_address,int64_t chain_length,
                               int64_t key_address,int64_t key_length,int64_t previous){
    uv_once(&credentials_once,credentials_init);
    int64_t error;SSL_CTX *settings=server_settings(status,chain_address,chain_length,key_address,key_length,&error);
    if(!settings)return error;
    char *chain=malloc((size_t)chain_length);
    if(!chain){SSL_CTX_free(settings);*status=GIZLANG_FAULT_MEMORY;return 0;}
    memcpy(chain,(const void *)(uintptr_t)chain_address,(size_t)chain_length);
    SSL_CTX *quic=NULL;
#ifndef _WIN32
    if(quic_ready()){int64_t ignored;quic=server_settings_for(quic_api.server_method(),alpn_select_h3,status,chain_address,chain_length,key_address,key_length,&ignored);ERR_clear_error();}
#endif
    uv_mutex_lock(&credentials_lock);
    if(previous){
        Credentials *at=credentials_head;while(at&&at->id!=previous)at=at->next;
        if(!at){uv_mutex_unlock(&credentials_lock);free(chain);SSL_CTX_free(settings);SSL_CTX_free(quic);*status=GIZLANG_FAULT_TASK;return 0;}
        SSL_CTX *old_quic=at->quic;at->quic=quic;at->generation++;char *old_chain=at->chain;at->chain=chain;at->chain_length=chain_length;
        SSL_CTX *old=at->settings;staple_use(settings,at);sni_use(settings,quic,at);at->settings=settings;free(at->staple);at->staple=NULL;at->staple_length=0;
        uv_mutex_unlock(&credentials_lock);SSL_CTX_free(old);SSL_CTX_free(old_quic);free(old_chain);return previous;
    }
    Credentials *value=calloc(1,sizeof(*value));
    if(!value||credentials_id==INT64_MAX){free(value);uv_mutex_unlock(&credentials_lock);free(chain);SSL_CTX_free(settings);SSL_CTX_free(quic);*status=GIZLANG_FAULT_MEMORY;return 0;}
    value->id=++credentials_id;value->settings=settings;value->quic=quic;value->chain=chain;value->chain_length=chain_length;
    staple_use(settings,value);sni_use(settings,quic,value);value->next=credentials_head;credentials_head=value;
    uv_mutex_unlock(&credentials_lock);
    value->end.run=credentials_end;gizlang_task_defer(context,&value->end);return value->id;
}
/* The QUIC context of credentials CREDENTIALS with a reference (NULL when there is none), and its generation: how often the credentials
 * were replaced. */
static SSL_CTX *quic_settings(int64_t credentials,uint64_t *generation){
    uv_once(&credentials_once,credentials_init);uv_mutex_lock(&credentials_lock);
    Credentials *at=credentials_head;while(at&&at->id!=credentials)at=at->next;
    SSL_CTX *settings=at?at->quic:NULL;if(settings)SSL_CTX_up_ref(settings);*generation=at?at->generation:0;
    uv_mutex_unlock(&credentials_lock);return settings;
}
#ifndef _WIN32
typedef struct { SSL *ssl; SSL_CTX *ctx; int kind, fd, fin, bidi; int64_t error; uint32_t generation; int64_t credentials; uint64_t issued; } Quic;
static GIZLANG_TLS Quic **quic_table;
static GIZLANG_TLS uint32_t quic_count, quic_capacity, quic_generation;
enum { QUIC_INDEX_BITS = 20 };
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
/* A listener on host:port (UDP) with the QUIC side of credentials CREDENTIALS. */
int64_t gizlang_quic_open(int32_t *status, Gizlang_Context *context, int64_t credentials, int64_t host_address, int64_t host_length, int64_t port) {
    (void)context;
    if (!quic_ready()) return UV_ENOTSUP;
    uint64_t generation;
    SSL_CTX *settings = quic_settings(credentials, &generation);
    if (!settings) return UV_ENOTSUP;
    char host[64];
    if (host_length < 0 || host_length >= (int64_t)sizeof(host) || port < 0 || port > 65535) { SSL_CTX_free(settings); return UV_EINVAL; }
    memcpy(host, (const void *)(uintptr_t)host_address, (size_t)host_length); host[host_length] = 0;
    struct sockaddr_storage address; socklen_t size = 0; memset(&address, 0, sizeof(address));
    struct sockaddr_in *v4 = (struct sockaddr_in *)&address; struct sockaddr_in6 *v6 = (struct sockaddr_in6 *)&address;
    if (host[0] == 0) { v6->sin6_family = AF_INET6; v6->sin6_addr = in6addr_any; v6->sin6_port = htons((uint16_t)port); size = sizeof(*v6); }
    else if (inet_pton(AF_INET, host, &v4->sin_addr) == 1) { v4->sin_family = AF_INET; v4->sin_port = htons((uint16_t)port); size = sizeof(*v4); }
    else if (inet_pton(AF_INET6, host, &v6->sin6_addr) == 1) { v6->sin6_family = AF_INET6; v6->sin6_port = htons((uint16_t)port); size = sizeof(*v6); }
    else { SSL_CTX_free(settings); return UV_EINVAL; }
    int fd = socket(address.ss_family, SOCK_DGRAM, 0);
    int on = 1, off = 0;
    if (fd < 0) { SSL_CTX_free(settings); return -errno; }
    setsockopt(fd, SOL_SOCKET, SO_REUSEADDR, &on, sizeof(on)); setsockopt(fd, SOL_SOCKET, SO_REUSEPORT, &on, sizeof(on));
    if (address.ss_family == AF_INET6) setsockopt(fd, IPPROTO_IPV6, IPV6_V6ONLY, host[0] == 0 ? &off : &on, sizeof(on));
    fcntl(fd, F_SETFL, fcntl(fd, F_GETFL, 0) | O_NONBLOCK);
    if (bind(fd, (struct sockaddr *)&address, size) != 0) { int error = errno; close(fd); SSL_CTX_free(settings); return -error; }
    SSL *listener = quic_api.new_listener(settings, 0);
    if (!listener || !SSL_set_fd(listener, fd) || !quic_api.set_blocking(listener, 0) || !quic_api.listen(listener)) {
        if (listener) SSL_free(listener);
        close(fd); SSL_CTX_free(settings); ERR_clear_error(); return UV_EIO;
    }
    int64_t handle = quic_add(status, listener, settings, QUIC_LISTENER, fd, 0);
    if (handle) { Quic *q = quic_table[(handle & ((1 << QUIC_INDEX_BITS) - 1)) - 1]; q->credentials = credentials; q->issued = generation; }
    if (!handle) { SSL_free(listener); close(fd); SSL_CTX_free(settings); }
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
    ERR_clear_error();
    QuicWait wait = { q->fd, (int)milliseconds };
    gizlang_native_work(status, context, quic_poll, &wait);
    return 0;
}
/* A listener keeps the context it was opened with, which new handshakes copy their certificate from: when the credentials were replaced,
 * the certificate and key of their context go into it. This runs on the listener's thread, the one that makes the handshakes. */
static void quic_refresh(Quic *q) {
    uint64_t generation;
    SSL_CTX *current = quic_settings(q->credentials, &generation);
    if (!current) return;
    if (generation != q->issued) {
        X509 *certificate = SSL_CTX_get0_certificate(current); EVP_PKEY *key = SSL_CTX_get0_privatekey(current); STACK_OF(X509) *chain = NULL;
        SSL_CTX_get0_chain_certs(current, &chain);
        if (certificate && key && SSL_CTX_use_certificate(q->ctx, certificate) == 1 && SSL_CTX_use_PrivateKey(q->ctx, key) == 1) {
            SSL_CTX_clear_chain_certs(q->ctx);
            for (int i = 0; chain && i < sk_X509_num(chain); i++) SSL_CTX_add1_chain_cert(q->ctx, sk_X509_value(chain, i));
            q->issued = generation;
        }
        ERR_clear_error();
    }
    SSL_CTX_free(current);
}
/* Runs the engine (receives, sends, timers); the milliseconds until its next timer, or -1 when it has none. */
int64_t gizlang_quic_events(int32_t *status, Gizlang_Context *context, int64_t handle) {
    (void)context; Quic *q = quic_find(status, handle, QUIC_LISTENER);
    if (!q) return 0;
    quic_refresh(q);
    quic_api.handle_events(q->ssl);
    struct timeval timer; int infinite = 1;
    ERR_clear_error();
    if (quic_api.get_event_timeout(q->ssl, &timer, &infinite) != 1 || infinite) return -1;
    return (int64_t)timer.tv_sec * 1000 + (timer.tv_usec + 999) / 1000;
}
/* The next connection whose handshake is done, or 0. */
int64_t gizlang_quic_accept(int32_t *status, Gizlang_Context *context, int64_t handle) {
    (void)context; Quic *q = quic_find(status, handle, QUIC_LISTENER);
    if (!q) return 0;
    SSL *connection = quic_api.accept_connection(q->ssl, QUIC_ACCEPT_NO_BLOCK);
    ERR_clear_error();
    if (!connection) return 0;
    quic_api.set_default_stream_mode(connection, QUIC_NO_DEFAULT_STREAM);
    int64_t added = quic_add(status, connection, NULL, QUIC_CONNECTION, -1, 0);
    if (!added) SSL_free(connection);
    return added;
}
static int64_t quic_stream(int32_t *status, SSL *stream) {
    if (!stream) { ERR_clear_error(); return 0; }
    SSL_ctrl(stream, SSL_CTRL_MODE, SSL_MODE_ENABLE_PARTIAL_WRITE | SSL_MODE_ACCEPT_MOVING_WRITE_BUFFER, NULL);
    int64_t added = quic_add(status, stream, NULL, QUIC_STREAM, -1, quic_api.stream_type(stream) == QUIC_STREAM_BIDI_TYPE);
    if (!added) SSL_free(stream);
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
    return q && SSL_get_shutdown(q->ssl) == 0;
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
    if (SSL_read_ex(q->ssl, scratch, (size_t)limit, &got) == 1 && got > 0) {
        unsigned char *data = gizlang_buffer_allocate(context, (uint64_t)got);
        if (!data) { *status = GIZLANG_FAULT_MEMORY; return; }
        memcpy(data, scratch, got);
        *out = (Gizlang_OwnedSlice){(uint64_t)(uintptr_t)data, (int64_t)got};
        return;
    }
    int reason = SSL_get_error(q->ssl, 0);
    if (reason == SSL_ERROR_ZERO_RETURN) q->fin = 1;
    else if (reason != SSL_ERROR_WANT_READ && reason != SSL_ERROR_WANT_WRITE) q->error = -UV_ECONNRESET;
    ERR_clear_error();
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
    if (length == 0) { if (last && !quic_api.conclude(q->ssl, 0)) { ERR_clear_error(); return UV_EPIPE; } return 0; }
    size_t written = 0;
    if (quic_api.write_ex2(q->ssl, (const void *)(uintptr_t)address, (size_t)length, last ? QUIC_WRITE_CONCLUDE : 0, &written) == 1) return (int64_t)written;
    int reason = SSL_get_error(q->ssl, 0);
    ERR_clear_error();
    return reason == SSL_ERROR_WANT_WRITE || reason == SSL_ERROR_WANT_READ ? 0 : UV_EPIPE;
}
/* Stops sending on a stream with an application error code (RFC 9114 §8.1). */
int64_t gizlang_quic_reset(int32_t *status, Gizlang_Context *context, int64_t handle, int64_t code) {
    (void)context; Quic *q = quic_find(status, handle, QUIC_STREAM);
    if (!q) return 0;
    QuicReset args = { (uint64_t)code };
    int done = quic_api.stream_reset(q->ssl, &args, sizeof(args));
    ERR_clear_error();
    return done == 1;
}
/* Starts closing a connection with an application error code, without waiting for the peer. */
int64_t gizlang_quic_close_connection(int32_t *status, Gizlang_Context *context, int64_t handle, int64_t code) {
    (void)context; Quic *q = quic_find(status, handle, QUIC_CONNECTION);
    if (!q) return 0;
    QuicShutdown args = { (uint64_t)code, "" };
    quic_api.shutdown_ex(q->ssl, 1u << 2, &args, sizeof(args));
    ERR_clear_error();
    return 1;
}
/* Releases a listener, connection or stream handle. */
int64_t gizlang_quic_free(int32_t *status, Gizlang_Context *context, int64_t handle) {
    (void)context; uint32_t index = (uint32_t)(handle & ((1 << QUIC_INDEX_BITS) - 1));
    if (index == 0 || index > quic_count || !quic_table[index - 1] || quic_table[index - 1]->generation != (uint32_t)(handle >> QUIC_INDEX_BITS)) { *status = GIZLANG_FAULT_TASK; return 0; }
    Quic *q = quic_table[index - 1]; quic_table[index - 1] = NULL;
    SSL_free(q->ssl);
    if (q->kind == QUIC_LISTENER) { close(q->fd); SSL_CTX_free(q->ctx); }
    free(q);
    return 1;
}
#endif
#endif
#if defined(_WIN32) || defined(GIZLANG_LIBC)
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

#ifndef GIZLANG_LIBC
int64_t gizlang_tls_server(int32_t *status,Gizlang_Context *context,int64_t handle,int64_t credentials,int64_t lazy){
    uv_once(&credentials_once,credentials_init);uv_mutex_lock(&credentials_lock);
    Credentials *at=credentials_head;while(at&&at->id!=credentials)at=at->next;
    SSL_CTX *settings=at?at->settings:NULL;
    if(settings)SSL_CTX_up_ref(settings);
    uv_mutex_unlock(&credentials_lock);
    if(!settings){*status=GIZLANG_FAULT_TASK;return 0;}
    return start(status,context,handle,settings,NULL,lazy,1);
}
#else
/* A static program has no OpenSSL (runtime/libc). Its client and server are the Gizlang TLS engines of
 * sdk/net/tls.giz, which these entries reach by name (compiler/native_module.giz runtimeEntry); QUIC is not
 * supported there yet. The layer keeps the plaintext a read has not taken, so `pending` needs no
 * Gizlang call. */
#include <fcntl.h>
int64_t gizlang_tls_begin(int32_t *, Gizlang_Context *, int64_t host, int64_t host_length, int64_t authority,
                          int64_t authority_length, int64_t system, int64_t system_length, int64_t now, int64_t random,
                          int64_t unchecked);
int64_t gizlang_tls_accept(int32_t *, Gizlang_Context *, int64_t chain, int64_t chain_length, int64_t key,
                           int64_t key_length, int64_t staple, int64_t staple_length, int64_t random, int64_t named);
int64_t gizlang_tls_name(int32_t *, Gizlang_Context *, int64_t id, int64_t into, int64_t limit);
int64_t gizlang_tls_choose(int32_t *, Gizlang_Context *, int64_t id, int64_t chain, int64_t chain_length, int64_t key,
                           int64_t key_length, int64_t staple, int64_t staple_length);
int64_t gizlang_tls_check(int32_t *, Gizlang_Context *, int64_t chain, int64_t chain_length, int64_t key,
                          int64_t key_length);
int64_t gizlang_tls_output(int32_t *, Gizlang_Context *, int64_t id, int64_t into, int64_t limit);
int64_t gizlang_tls_feed(int32_t *, Gizlang_Context *, int64_t id, int64_t from, int64_t length);
int64_t gizlang_tls_plain(int32_t *, Gizlang_Context *, int64_t id, int64_t into, int64_t limit);
int64_t gizlang_tls_describe(int32_t *, Gizlang_Context *, int64_t id, int64_t into, int64_t limit);
int64_t gizlang_tls_send(int32_t *, Gizlang_Context *, int64_t id, int64_t from, int64_t length);
int64_t gizlang_tls_end(int32_t *, Gizlang_Context *, int64_t id, int64_t close);
int64_t gizlang_tls_eof(int32_t *, Gizlang_Context *, int64_t id);
/* A handshake ends within HANDSHAKE_MS whatever each wait's timeout: a peer that sends a byte at a time holds no
 * engine longer. */
enum { CHUNK = 16384, ENGINE_OPEN = 1, ENGINE_ENDED = 2, ENGINE_NAMED = 3, MOST_ROOTS_BYTES = 4 << 20, MOST_PEM_BYTES = 65536,
       HANDSHAKE_MS = 30000 };
typedef struct Engine {
    int64_t id;
    struct Gizlang_WorldServices *world;  /* the World whose table holds the engine */
    uint8_t *plain; int64_t start, end, capacity;
    int64_t ended;                        /* ENGINE_ENDED or a failure code once the engine stopped */
    int64_t credentials;                  /* a server's, whose aliases answer the name its client asks for */
    int64_t handshaking;                  /* the handshake's deadline is on the stream */
    struct Engine *next;                  /* in `released` */
} Engine;
/* Engines whose streams ended. A release has no context to call Gizlang, so the next engine of the same World frees
 * their slots. The lock also guards the credentials below. */
static Engine *released;
static uv_mutex_t engines_lock;
static uv_once_t engines_once = UV_ONCE_INIT;
/* The system's roots, read once per process: Gizlang parses them once per World. */
static char *system_roots; static int64_t system_roots_length;
static void engines_init(void) {
    uv_mutex_init(&engines_lock);
    int fd = open("/etc/ssl/certs/ca-certificates.crt", O_RDONLY | O_CLOEXEC);
    if (fd < 0) return;
    char *data = malloc(MOST_ROOTS_BYTES); int64_t length = 0;
    while (data && length < MOST_ROOTS_BYTES) {
        ssize_t count = read(fd, data + length, (size_t)(MOST_ROOTS_BYTES - length));
        if (count <= 0) break;
        length += count;
    }
    close(fd);
    system_roots = data; system_roots_length = data ? length : 0;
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
        {GIZLANG_TLS_VERIFY - 10, "certificate has expired"},
        {GIZLANG_TLS_VERIFY - 20, "unable to get local issuer certificate"},
        {GIZLANG_TLS_VERIFY - 22, "certificate chain too long"},
        {GIZLANG_TLS_VERIFY - 26, "unsupported certificate purpose"},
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
int64_t gizlang_tls_authority(int32_t *status, Gizlang_Context *context, int64_t address, int64_t length) {
    (void)status; (void)context; (void)address; (void)length; return UV_ENOTSUP;
}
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
    engine->world = context->world_services;
    engine->id = gizlang_tls_begin(status, context, host_address, host_length, authority, authority_length,
                                   (int64_t)(uintptr_t)system_roots, system_roots_length,
                                   now.tv_sec * 1000 + now.tv_usec / 1000, (int64_t)(uintptr_t)random, unchecked);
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
        Pem *old = at->pem; at->pem = pem;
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
#endif
