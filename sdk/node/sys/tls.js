// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

// The Node leaf of the TLS stream layer (sdk/sys/tls.giz, gizlang/sys/tls) on node:tls. A stream is a TCP handle of the system
// leaf: securing it puts a TLSSocket in the handle's place, so the handle keeps its id and its reads and writes go through TLS.
// Credentials are a handle to a SecureContext that keeps its PEM; an alias is an entry of its map, which the server's SNICallback
// reads. The codes are those of runtime/tls.c: a negative errno, a certificate check's VERIFY code (its X509 number, OpenSSL's),
// or a handshake failure. Node names the failure rather than numbering its alert, so a handshake failure is the generic code.
import net from "node:net";
import os from "node:os";
import tls from "node:tls";
import crypto from "node:crypto";
import { handles, openHandle, handleOf, TCP, CREDENTIALS } from "./handles.js";


const EINVAL = -os.constants.errno.EINVAL;
const PROTOCOL = -46000;
const VERIFY = -47000;
const HANDSHAKE_ALERT = 40;
const UNTRUSTED = 27;
const MOST_PEM_BYTES = 65536;
const MOST_AUTHORITY_BYTES = 65536;
const MOST_HOST_BYTES = 255;
const MOST_ALIAS_BYTES = 253;

// The X509 numbers Node names (OpenSSL's X509_V_ERR codes); a name that is not here is UNTRUSTED.
const X509 = {
    CERT_NOT_YET_VALID: 9, CERT_HAS_EXPIRED: 10, DEPTH_ZERO_SELF_SIGNED_CERT: 18, SELF_SIGNED_CERT_IN_CHAIN: 19,
    UNABLE_TO_GET_ISSUER_CERT_LOCALLY: 20, CERT_CHAIN_TOO_LONG: 22, INVALID_PURPOSE: 26, ERR_TLS_CERT_ALTNAME_INVALID: 62,
    UNABLE_TO_GET_ISSUER_CERT: 2, UNABLE_TO_VERIFY_LEAF_SIGNATURE: 21, CERT_REVOKED: 23,
};
// The texts of those numbers, as sdk/net/tls.giz verifyText gives them.
const VERIFY_TEXT = {
    9: "certificate is not yet valid", 10: "certificate has expired", 18: "self-signed certificate",
    19: "self-signed certificate in certificate chain", 20: "unable to get local issuer certificate",
    22: "certificate chain too long", 26: "unsupported certificate purpose", 27: "certificate not trusted", 62: "hostname mismatch",
};

// The first certificate of a PEM chain: the leaf the credentials are checked with.
function leafOf(chain) {
    const match = chain.toString("latin1").match(/-----BEGIN CERTIFICATE-----[\s\S]*?-----END CERTIFICATE-----/);
    return match === null ? undefined : match[0];
}
// The SecureContext of a chain and its key, or undefined when they do not serve (the key is not the leaf's, or a PEM does not parse).
function contextOf(chain, key) {
    try {
        const context = tls.createSecureContext({ cert: chain, key });
        const leaf = leafOf(chain);
        if (leaf !== undefined && new crypto.X509Certificate(leaf).checkPrivateKey(crypto.createPrivateKey(key))) { return context; }
    } catch { /* not usable */ }
    return undefined;
}
// The credentials entry an alias of CRED answers NAME with: exact, or `*.suffix` (one label or more before the suffix).
function aliasFor(cred, name) {
    const exact = cred.aliases.get(name);
    if (exact !== undefined) { return exact; }
    for (const [pattern, other] of cred.aliases) {
        if (pattern.startsWith("*.") && name.length > pattern.length - 1 && name.endsWith(pattern.slice(1))) { return other; }
    }
    return undefined;
}
function credentialsAt(handle) {
    const entry = handles.get(handle);
    return entry !== undefined && entry.kind === CREDENTIALS ? entry : undefined;
}
// The code of a failed handshake: a socket's own errno; a certificate check's X509 number; else the generic handshake failure.
function handshakeCode(error) {
    if (typeof error.errno === "number") { return error.errno; }
    if (error.code in X509) { return VERIFY - X509[error.code]; }
    if (typeof error.code === "string" && /CERT|UNABLE_TO|SELF_SIGNED|CHAIN|PURPOSE|ALTNAME/.test(error.code)) { return VERIFY - UNTRUSTED; }
    return PROTOCOL - HANDSHAKE_ALERT;
}
// Resolves with 0 when the handshake reports EVENT, or with its failure's code.
function handshake(secured, event) {
    return new Promise((resolve) => {
        const finish = (code) => {
            secured.removeListener(event, onSecure);
            secured.removeListener("error", onError);
            resolve(code);
        };
        const onSecure = () => finish(0);
        const onError = (error) => finish(handshakeCode(error));
        secured.on(event, onSecure);
        secured.on("error", onError);
    });
}

export async function gizlang_tls_credentials(chain, key, previous) {
    if (chain.length <= 0 || chain.length > MOST_PEM_BYTES || key.length <= 0 || key.length > MOST_PEM_BYTES) { return EINVAL; }
    const pemChain = Buffer.from(chain);
    const pemKey = Buffer.from(key);
    const context = contextOf(pemChain, pemKey);
    if (context === undefined) { return EINVAL; }
    if (previous !== 0) {
        // The replaced credentials keep serving their handshakes with the context they started with; new ones take this one.
        Object.assign(handleOf(previous, CREDENTIALS), { chain: pemChain, key: pemKey, context });
        return previous;
    }
    return openHandle(CREDENTIALS, { chain: pemChain, key: pemKey, context, staple: Buffer.alloc(0), aliases: new Map() });
}
export async function gizlang_tls_chain(credentials) {
    return new Uint8Array(handleOf(credentials, CREDENTIALS).chain);
}
export async function gizlang_tls_alias(credentials, name, other) {
    const cred = credentialsAt(credentials);
    if (cred === undefined) { return EINVAL; }
    const length = Buffer.byteLength(name);
    if (length <= 0 || length > MOST_ALIAS_BYTES) { return EINVAL; }
    if (other === 0) {
        cred.aliases.delete(name);
        return 0;
    }
    const target = credentialsAt(other);
    if (target === undefined) { return EINVAL; }
    cred.aliases.set(name, target);
    return 0;
}
export async function gizlang_tls_identity(credentials, name) {
    const cred = handleOf(credentials, CREDENTIALS);
    let pem;
    if (name === "") { pem = cred; } else if (Buffer.byteLength(name) < 256) { pem = aliasFor(cred, name); }
    if (pem === undefined) { return new Uint8Array(0); }
    // The lengths of the chain and the key (8 bytes each, little-endian: the host's order), then the chain, the key and the staple.
    const header = Buffer.alloc(16);
    header.writeBigUInt64LE(BigInt(pem.chain.length), 0);
    header.writeBigUInt64LE(BigInt(pem.key.length), 8);
    return new Uint8Array(Buffer.concat([header, pem.chain, pem.key, pem.staple]));
}

export async function gizlang_tls_server(stream, credentials, lazy) {
    const entry = handleOf(stream, TCP);
    const cred = handleOf(credentials, CREDENTIALS);
    const secured = entry.upgrade((raw) => new tls.TLSSocket(raw, {
        isServer: true,
        secureContext: cred.context,
        SNICallback: (name, done) => done(null, (aliasFor(cred, name) ?? cred).context),
    }));
    entry.secured = secured;
    // A lazy server's handshake runs in its first read (the task that reads it), as on giz.
    if (lazy !== 0) { return 0; }
    const code = await handshake(secured, "secure");
    if (code !== 0) { entry.secured = undefined; }
    return code;
}
// A client secures its stream to NAME: checked (its certificate must chain to AUTHORITY, or the bundled roots when none, and name
// the host), or unchecked (the verdict stays in the session, and SNI goes out with NAME when it is a name).
async function connect(stream, name, authority, unchecked, protocols) {
    const entry = handleOf(stream, TCP);
    const length = Buffer.byteLength(name);
    if (length < (unchecked ? 0 : 1) || length > MOST_HOST_BYTES || name.includes("\0") || authority.length > MOST_AUTHORITY_BYTES) {
        return EINVAL;
    }
    const ca = authority.length > 0 ? Buffer.from(authority) : undefined;
    const secured = entry.upgrade((raw) => tls.connect({
        socket: raw,
        servername: name === "" ? undefined : name,
        ca,
        rejectUnauthorized: !unchecked,
        ALPNProtocols: protocols === "" ? undefined : protocols.split(","),
    }));
    entry.servername = name;
    entry.secured = secured;
    const code = await handshake(secured, "secureConnect");
    if (code !== 0) { entry.secured = undefined; }
    return code;
}
export async function gizlang_tls_client(stream, host, authority, protocols) {
    return connect(stream, host, authority, false, protocols);
}
export async function gizlang_tls_client_unchecked(stream, name, authority, protocols) {
    return connect(stream, name, authority, true, protocols);
}

function escapeSessionField(value) {
    return String(value ?? "")
        .replace(/\\/g, "\\\\")
        .replace(/\t/g, "\\t")
        .replace(/\n/g, "\\n")
        .replace(/\r/g, "\\r")
        .replace(/\0/g, "\\0");
}
// The peer's certificate as the session's lines: its names, the subject and the issuer, and its fields, as sdk/net/tls.giz reads them.
function peerLines(secured) {
    const cert = secured.getPeerCertificate(true);
    if (!cert || Object.keys(cert).length === 0) { return []; }
    const lines = [];
    for (const [key, value] of Object.entries(cert.subject ?? {})) { for (const v of [value].flat()) { lines.push([`subject.${key}`, v]); } }
    for (const [key, value] of Object.entries(cert.issuer ?? {})) { for (const v of [value].flat()) { lines.push([`issuer.${key}`, v]); } }
    if (cert.subjectaltname) { lines.push(["subjectaltname", cert.subjectaltname]); }
    lines.push(["valid_from", cert.valid_from], ["valid_to", cert.valid_to], ["serialNumber", cert.serialNumber || "0"]);
    lines.push(["fingerprint", cert.fingerprint], ["fingerprint256", cert.fingerprint256], ["raw", Buffer.from(cert.raw).toString("hex")]);
    return lines;
}
// What the stream negotiated, as tab-separated lines (sdk/net/tls.giz session); empty when it has no TLS yet.
export async function gizlang_tls_session(stream) {
    const entry = handleOf(stream, TCP);
    const secured = entry.secured;
    if (secured === undefined || entry.socket !== secured) { return new Uint8Array(0); }
    const protocol = secured.getProtocol();
    if (!protocol) { return new Uint8Array(0); }
    const cipher = secured.getCipher() ?? {};
    const verify = secured.isServer || secured.authorized ? 0 : (X509[secured.authorizationError] ?? UNTRUSTED);
    const servername = secured.isServer ? (secured.servername ?? "") : (net.isIP(entry.servername) === 0 ? entry.servername : "");
    const lines = [
        ["protocol", protocol], ["cipher", cipher.name ?? ""], ["standardName", cipher.standardName ?? ""],
        ["servername", servername], ["verify", String(verify)], ["verifyText", VERIFY_TEXT[verify] ?? "ok"],
        ["alpn", secured.alpnProtocol || ""],
    ];
    if (!secured.isServer) { lines.push(...peerLines(secured)); }
    return new TextEncoder().encode(
        lines.map(([name, value]) => `${escapeSessionField(name)}\t${escapeSessionField(value)}\n`).join("")
    );
}
// The OCSP staple of a credentials entry is not on node: the Node TLSSocket has no OCSPRequest event to answer.

// Not yet ported (or not on node): each throws, so a caller never takes a wrong answer.
export function gizlang_tls_ocsp_staple(credentials, response, chain) { throw new Error("not yet on node: gizlang_tls_ocsp_staple"); }

// The sys module wrappers: the same work as the natives they call (sdk/sys/tls.giz).
export async function client(stream, host, authority, protocols) { return gizlang_tls_client(stream, host, authority, protocols); }
export async function server(stream, credentials, lazy) { return gizlang_tls_server(stream, credentials, lazy); }
// The engine callbacks of runtime/tls.c pass addresses, which mean nothing on node: each one is a throw, with its arity.
export function gizlang_tls_begin(host, hostLength, authority, authorityLength, system, systemLength, now, random, unchecked, protocols, protocolsLength) { throw new Error("not on node: gizlang_tls_begin"); }
export function gizlang_tls_accept(chain, chainLength, key, keyLength, staple, stapleLength, random, named) { throw new Error("not on node: gizlang_tls_accept"); }
export function gizlang_tls_name(id, into, limit) { throw new Error("not on node: gizlang_tls_name"); }
export function gizlang_tls_choose(id, chain, chainLength, key, keyLength, staple, stapleLength) { throw new Error("not on node: gizlang_tls_choose"); }
export function gizlang_tls_check(chain, chainLength, key, keyLength) { throw new Error("not on node: gizlang_tls_check"); }
export function gizlang_tls_mark() { throw new Error("not on node: gizlang_tls_mark"); }
export function gizlang_tls_output(id, into, limit) { throw new Error("not on node: gizlang_tls_output"); }
export function gizlang_tls_feed(id, from, length) { throw new Error("not on node: gizlang_tls_feed"); }
export function gizlang_tls_eof(id) { throw new Error("not on node: gizlang_tls_eof"); }
export function gizlang_tls_peer(id, index, into, limit) { throw new Error("not on node: gizlang_tls_peer"); }
export function gizlang_tls_verdict(id, verify, checked) { throw new Error("not on node: gizlang_tls_verdict"); }
export function gizlang_tls_plain(id, into, limit) { throw new Error("not on node: gizlang_tls_plain"); }
export function gizlang_tls_describe(id, into, limit) { throw new Error("not on node: gizlang_tls_describe"); }
export function gizlang_tls_send(id, from, length) { throw new Error("not on node: gizlang_tls_send"); }
export function gizlang_tls_end(id, close) { throw new Error("not on node: gizlang_tls_end"); }
