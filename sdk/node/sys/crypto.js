// The Node leaf of the crypto sys module (sdk/sys/crypto.giz) on node:crypto. Every export is the libcrypto operation of
// the same name and arity; no algorithm is written here. A handle is an entry of the shared table (handles.js): a release deletes
// the entry (a table that only grows would leak in a server). Failures the Gizlang side catches are
// thrown as strings with the reason the libcrypto path gives (lastErrorText reads the last one).
import crypto from "node:crypto";
// The shared handle table (handles.js): a crypto object is an entry of kind CRYPTO, and a release deletes the entry.
import { handles, openHandle, handleOf, CRYPTO } from "./handles.js";


let lastError = "unknown error";

function openObject(object) {
    return openHandle(CRYPTO, { object });
}
function objectOf(handle) {
    return handleOf(handle, CRYPTO).object;
}
function closeObject(handle) {
    const object = objectOf(handle);
    handles.delete(handle);
    return object;
}
// The cipher errors Node reports by code, as the libcrypto path names them.
const CIPHER_ERRORS = {
    ERR_CRYPTO_UNKNOWN_CIPHER: "Unknown cipher",
    ERR_CRYPTO_INVALID_IV: "Invalid initialization vector",
    ERR_CRYPTO_INVALID_KEYLEN: "Invalid key length",
    ERR_CRYPTO_INVALID_AUTH_TAG: "Invalid authentication tag length",
};
// A failure the Gizlang side throws: the reason is kept for lastErrorText, and the thrown value is that string.
function failure(error) {
    lastError = CIPHER_ERRORS[error.code] ?? error.message;
    return lastError;
}
// The AEAD modes, the ones whose tag length is an option of the cipher (CCM and OCB), as crypto.giz sets it.
const TAG_LENGTH_MODES = new Set(["ccm", "ocb"]);
const AEAD_MODES = new Set(["gcm", "ccm", "ocb"]);

export function lastErrorText() {
    const message = lastError;
    lastError = "unknown error";
    return message;
}

// Digests. A name is an OpenSSL digest name; Node's createHash takes the same ones.
export function hasDigest(name) {
    try { crypto.createHash(name); return true; } catch { return false; }
}
export function digestSize(name) {
    try { return crypto.createHash(name).digest().length; } catch { return -1; }
}
export function digestXof(name) {
    return /^shake/i.test(name);
}
export function digestOpen(name) {
    try { return openObject(crypto.createHash(name)); } catch { return 0; }
}
export function digestUpdate(digest, data) {
    objectOf(digest).update(data);
}
export function digestCopy(digest) {
    return openObject(objectOf(digest).copy());
}
export function digestFinish(digest, xof, length) {
    const hash = closeObject(digest);
    return new Uint8Array(xof ? hash.digest({ outputLength: length }) : hash.digest());
}

// sdk/sys/crypto.giz hostSha256, hostSha1 and hostHmacSha256: one whole hash, no handle.
export function hostSha256(data) { return new Uint8Array(crypto.createHash("sha256").update(data).digest()); }
export function hostSha1(data) { return new Uint8Array(crypto.createHash("sha1").update(data).digest()); }
export function hostHmacSha256(key, data) { return new Uint8Array(crypto.createHmac("sha256", key).update(data).digest()); }

// MACs and key derivation.
export function hmacOpen(name, key) {
    try { return openObject(crypto.createHmac(name, key)); } catch { return 0; }
}
export function hmacUpdate(hmac, data) {
    objectOf(hmac).update(data);
}
export function hmacFinish(hmac) {
    return new Uint8Array(closeObject(hmac).digest());
}
export function pbkdf2(name, password, salt, iterations, length) {
    try { return new Uint8Array(crypto.pbkdf2Sync(password, salt, iterations, length, name)); } catch { return undefined; }
}
export function scrypt(password, salt, n, r, p, maxMemory, length) {
    try {
        return new Uint8Array(crypto.scryptSync(password, salt, length, { N: n, r, p, maxmem: maxMemory }));
    } catch { return undefined; }
}

// Ciphers. The info is Node's; a stream cipher's block size is 1, and an ECB cipher has no IV (length 0).
let ciphersByNid;
function infoOf(name) {
    const info = crypto.getCipherInfo(name);
    if (info === undefined) { return undefined; }
    return {
        name: info.name,
        nid: info.nid,
        blockSize: info.blockSize ?? 1,
        ivLength: info.ivLength ?? 0,
        keyLength: info.keyLength,
        mode: info.mode,
    };
}
export function cipherInfo(name) {
    return infoOf(name);
}
export function cipherInfoByNid(nid) {
    if (ciphersByNid === undefined) {
        ciphersByNid = new Map();
        for (const name of crypto.getCiphers()) {
            const info = infoOf(name);
            if (info !== undefined && !ciphersByNid.has(info.nid)) { ciphersByNid.set(info.nid, info); }
        }
    }
    return ciphersByNid.get(nid);
}
export function cipherAccepts(name, keyLength, ivLength) {
    const info = infoOf(name);
    if (info === undefined) { return false; }
    const key = new Uint8Array(keyLength >= 0 ? keyLength : info.keyLength);
    const ivSize = ivLength >= 0 ? ivLength : info.ivLength;
    const iv = ivSize === 0 ? null : new Uint8Array(ivSize);
    try { crypto.createCipheriv(name, key, iv); return true; } catch { return false; }
}
export function cipherOpen(name, encrypt, key, iv, authTagLength) {
    const info = infoOf(name);
    if (info === undefined) { throw failure({ code: "ERR_CRYPTO_UNKNOWN_CIPHER" }); }
    const options = {};
    if (authTagLength >= 0 && TAG_LENGTH_MODES.has(info.mode)) { options.authTagLength = authTagLength; }
    try {
        return openObject(encrypt
            ? crypto.createCipheriv(name, key, iv, options)
            : crypto.createDecipheriv(name, key, iv, options));
    } catch (error) { throw failure(error); }
}
export function cipherPadding(cipher, on) {
    objectOf(cipher).setAutoPadding(on);
    return true;
}
// Associated data. CCM takes its tag (decrypting) and the plaintext length before the data; the others take the data alone.
export function cipherSetAad(cipher, aad, plaintextLength, ccm, tag) {
    const object = objectOf(cipher);
    try {
        if (ccm) {
            if (tag.length > 0) { object.setAuthTag(tag); }
            object.setAAD(aad, { plaintextLength });
        } else {
            object.setAAD(aad);
        }
        return true;
    } catch { return false; }
}
export function cipherSetTag(cipher, tag) {
    try { objectOf(cipher).setAuthTag(tag); return true; } catch { return false; }
}
export function cipherUpdate(cipher, data) {
    try { return new Uint8Array(objectOf(cipher).update(data)); } catch { return undefined; }
}
export function cipherFinish(cipher, room, tagLength, wantTag) {
    const object = closeObject(cipher);
    try {
        const out = new Uint8Array(object.final());
        const tag = wantTag ? new Uint8Array(object.getAuthTag()) : new Uint8Array(0);
        return { ok: true, out, tag };
    } catch (error) {
        failure(error);
        return { ok: false, out: new Uint8Array(0), tag: new Uint8Array(0) };
    }
}

// Keys. A key object is Node's KeyObject, which holds its own reference: keyFree only drops the handle.
export function keyFree(key) {
    closeObject(key);
}
export function keyShare(key) {
    return openObject(objectOf(key));
}
export function keyKind(key) {
    return objectOf(key).asymmetricKeyType ?? "unknown";
}
export function keyBits(key) {
    const object = objectOf(key);
    if (object.asymmetricKeyType === "rsa" || object.asymmetricKeyType === "rsa-pss" || object.asymmetricKeyType === "dsa") {
        return object.asymmetricKeyDetails.modulusLength;
    }
    throw new Error("not yet on node: keyBits");
}
export function keySize(key) {
    const object = objectOf(key);
    if (object.asymmetricKeyType === "rsa" || object.asymmetricKeyType === "rsa-pss") {
        return object.asymmetricKeyDetails.modulusLength / 8;
    }
    throw new Error("not yet on node: keySize");
}
export function keyEquals(key, other) {
    return objectOf(key).equals(objectOf(other));
}
export function keyTextParam(key, name) {
    const object = objectOf(key);
    if (name === "group" && object.asymmetricKeyType === "ec") { return object.asymmetricKeyDetails.namedCurve; }
    return undefined;
}
export function keyIntParam(key, name) {
    throw new Error("not yet on node: keyIntParam");
}
// A big number of an RSA key (n, e, d, p, q) from its JWK fields, as the bytes libcrypto gives (no leading zero).
export function keyNumberParam(key, name) {
    const jwk = objectOf(key).export({ format: "jwk" });
    const field = jwk[name];
    if (jwk.kty !== "RSA" || field === undefined) { return undefined; }
    return new Uint8Array(Buffer.from(field, "base64url"));
}
// The uncompressed point of an EC key ("pub"): 0x04, x, y.
export function keyOctetParam(key, name) {
    const object = objectOf(key);
    if (name !== "pub" || object.asymmetricKeyType !== "ec") { return undefined; }
    const jwk = object.export({ format: "jwk" });
    return new Uint8Array(Buffer.concat([Buffer.from([4]), Buffer.from(jwk.x, "base64url"), Buffer.from(jwk.y, "base64url")]));
}
export function keyRaw(key, isPrivate) {
    const jwk = objectOf(key).export({ format: "jwk" });
    const field = isPrivate ? jwk.d : jwk.x;
    if (jwk.kty !== "OKP" || field === undefined) { return undefined; }
    return new Uint8Array(Buffer.from(field, "base64url"));
}
// The DER prefix of a raw OKP key: PKCS #8 (private) or SubjectPublicKeyInfo (public), then the raw bytes. Node's JWK import
// wants x beside d for a private key, which a raw seed does not have, so the DER form is the one that takes the seed alone.
const RAW_PREFIX = {
    ed25519: ["302e020100300506032b657004220420", "302a300506032b6570032100"],
    x25519: ["302e020100300506032b656e04220420", "302a300506032b656e032100"],
    ed448: ["3047020100300506032b6571043b0439", "3043300506032b6571033a00"],
    x448: ["3046020100300506032b656f043a0438", "3042300506032b656f033900"],
};
export function rawKey(kind, data, isPrivate) {
    const prefix = RAW_PREFIX[kind];
    if (prefix === undefined) { return 0; }
    const der = Buffer.concat([Buffer.from(prefix[isPrivate ? 0 : 1], "hex"), Buffer.from(data)]);
    try {
        return openObject(isPrivate
            ? crypto.createPrivateKey({ key: der, format: "der", type: "pkcs8" })
            : crypto.createPublicKey({ key: der, format: "der", type: "spki" }));
    } catch { return 0; }
}
// The DER structures a private key is tried as, when the caller does not name one (libcrypto reads any of them).
const PRIVATE_DER_TYPES = ["pkcs8", "pkcs1", "sec1"];
export function parsePrivateKey(data, pem, structure, passphrase) {
    const key = Buffer.from(data);
    const secret = passphrase === "" ? undefined : passphrase;
    try {
        if (pem) { return openObject(crypto.createPrivateKey({ key, format: "pem", passphrase: secret })); }
        const types = structure === "pkcs8" ? ["pkcs8"] : PRIVATE_DER_TYPES;
        for (const type of types) {
            try { return openObject(crypto.createPrivateKey({ key, format: "der", type, passphrase: secret })); } catch { /* next */ }
        }
        throw new Error("error:1E08010C:DECODER routines::unsupported");
    } catch (error) { throw failure(error); }
}
export function parsePublicKey(data, pem, structure, passphrase) {
    const key = Buffer.from(data);
    try {
        if (pem) { return openObject(crypto.createPublicKey({ key, format: "pem" })); }
        return openObject(crypto.createPublicKey({ key, format: "der", type: structure === "pkcs1" ? "pkcs1" : "spki" }));
    } catch (error) { throw failure(error); }
}
// The export type of a key structure: a traditional PEM or DER private key is RSA's PKCS #1, EC's SEC1, else PKCS #8.
function privateType(object, pem, structure) {
    if (structure === "pkcs8") { return "pkcs8"; }
    if (object.asymmetricKeyType === "rsa") { return "pkcs1"; }
    if (object.asymmetricKeyType === "ec") { return "sec1"; }
    return "pkcs8";
}
export function keyWrite(key, isPrivate, pem, structure, cipher, passphrase) {
    let object = objectOf(key);
    // A public key of a private KeyObject is its derived public key: Node exports only a public type from a public key.
    if (!isPrivate && object.type === "private") { object = crypto.createPublicKey(object); }
    const format = pem ? "pem" : "der";
    if (!isPrivate && structure === "pkcs1" && object.asymmetricKeyType !== "rsa") {
        lastError = "Not an RSA key";
        throw lastError;
    }
    const options = { format };
    if (isPrivate) {
        options.type = privateType(object, pem, structure);
        if (cipher !== "") { options.cipher = cipher; options.passphrase = Buffer.from(passphrase); }
    } else {
        options.type = structure === "pkcs1" ? "pkcs1" : "spki";
    }
    try {
        const out = object.export(options);
        return new Uint8Array(Buffer.from(out));
    } catch (error) { throw failure(error); }
}
export function curveNid() {
    throw new Error("not yet on node: curveNid");
}
// A new key pair's private key. Node names the RSA exponent and the EC curve as libcrypto does; DSA and DH are not yet here.
export function generateKey(kind, bits, curve, exponent, qBits, generator) {
    const publicExponent = exponent > 0 ? exponent : 65537;
    try {
        switch (kind) {
            case "rsa": return openObject(crypto.generateKeyPairSync("rsa", { modulusLength: bits, publicExponent }).privateKey);
            case "rsa-pss": return openObject(crypto.generateKeyPairSync("rsa-pss", { modulusLength: bits, publicExponent }).privateKey);
            case "ec": return openObject(crypto.generateKeyPairSync("ec", { namedCurve: curve }).privateKey);
            case "ed25519": case "ed448": case "x25519": case "x448":
                return openObject(crypto.generateKeyPairSync(kind).privateKey);
            case "dsa": case "dh": throw new Error("not yet on node: generateKey");
            default: throw "unsupported key type";
        }
    } catch (error) {
        if (typeof error === "string") { throw error; }
        throw failure(error);
    }
}
// The digest a signature names (empty: none, as Ed25519 wants). A name libcrypto does not know is "Unknown digest".
function digestNamed(name) {
    if (name === "") { return null; }
    if (!hasDigest(name)) { throw "Unknown digest"; }
    return name;
}
// The RSA options of a signature: padding and PSS salt length (the constants are libcrypto's, as Node's).
function signOptions(object, padding, saltLength) {
    const rsa = object.asymmetricKeyType === "rsa" || object.asymmetricKeyType === "rsa-pss";
    const options = { key: object };
    if (rsa && padding > 0) { options.padding = padding; options.saltLength = saltLength; }
    return options;
}
export function sign(key, digestName, data, padding, saltLength) {
    const object = objectOf(key);
    const md = digestNamed(digestName);
    try { return new Uint8Array(crypto.sign(md, data, signOptions(object, padding, saltLength))); } catch (error) { throw failure(error); }
}
export function verify(key, digestName, data, signature, padding, saltLength) {
    const object = objectOf(key);
    const md = digestNamed(digestName);
    try { return crypto.verify(md, data, signOptions(object, padding, saltLength), signature); } catch (error) { throw failure(error); }
}
// RSA encrypt and decrypt; privateEncrypt is a raw signature and publicDecrypt its inverse, as the libcrypto path maps them.
export function rsaCipher(key, encrypt, isPrivate, data, padding, oaepDigest, label) {
    const object = objectOf(key);
    const options = { key: object, padding };
    if (padding === 4) {
        options.oaepHash = oaepDigest === "" ? "sha1" : oaepDigest;
        if (label.length > 0) { options.oaepLabel = label; }
    }
    try {
        let out;
        if (encrypt && !isPrivate) { out = crypto.publicEncrypt(options, data); }
        else if (!encrypt && isPrivate) { out = crypto.privateDecrypt(options, data); }
        else if (encrypt) { out = crypto.privateEncrypt(options, data); }
        else { out = crypto.publicDecrypt(options, data); }
        return new Uint8Array(out);
    } catch (error) { throw failure(error); }
}
export function derive(key, peer) {
    try {
        return new Uint8Array(crypto.diffieHellman({ privateKey: objectOf(key), publicKey: objectOf(peer) }));
    } catch (error) { throw failure(error); }
}
// A prime of BITS bits, big-endian: Node's generatePrimeSync gives the bytes so.
export function randomPrime(bits, safe) {
    try { return new Uint8Array(crypto.generatePrimeSync(bits, { safe, bigint: false })); } catch { return undefined; }
}
export function isPrime(data) {
    const hex = Buffer.from(data).toString("hex");
    if (hex === "") { return false; }
    return crypto.checkPrimeSync(BigInt(`0x${hex}`));
}
// The EC public point of PRIV on CURVE, uncompressed (0x04, x, y).
export function ecPublicPoint(curve, priv) {
    try {
        const ecdh = crypto.createECDH(curve);
        ecdh.setPrivateKey(priv);
        return new Uint8Array(ecdh.getPublicKey(null, "uncompressed"));
    } catch (error) {
        if (error.code === "ERR_CRYPTO_INVALID_CURVE") { throw "Invalid EC curve name"; }
        throw failure(error);
    }
}
export function curveNames() {
    return crypto.getCurves();
}

// SHA-256 compression (FIPS 180-4 6.2.2): the state (eight big-endian words) after `blocks` 64-byte blocks of data from `from`.
// The same function as runtime/hash.giz's gizlang_sha256_blocks; the SHA-NI path there is the giz one. Pure, so the JS is exact.
// A range outside data faults, as the C does.
const SHA256_K = Int32Array.from([
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);
export function gizlang_sha256_blocks(state, data, from, blocks) {
    if (state.length !== 32 || blocks < 0 || from < 0 || from > data.length || blocks > (data.length - from) / 64) {
        throw new Error("fault: sha256 blocks are out of range");
    }
    const h = new Int32Array(8);
    for (let i = 0; i < 8; i++) { h[i] = (state[4 * i] << 24) | (state[4 * i + 1] << 16) | (state[4 * i + 2] << 8) | state[4 * i + 3]; }
    const w = new Int32Array(64);
    for (let at = from; at < from + 64 * blocks; at += 64) {
        for (let i = 0; i < 16; i++) { const p = at + 4 * i; w[i] = (data[p] << 24) | (data[p + 1] << 16) | (data[p + 2] << 8) | data[p + 3]; }
        for (let i = 16; i < 64; i++) {
            const x = w[i - 15], y = w[i - 2];
            const s0 = ((x >>> 7) | (x << 25)) ^ ((x >>> 18) | (x << 14)) ^ (x >>> 3);
            const s1 = ((y >>> 17) | (y << 15)) ^ ((y >>> 19) | (y << 13)) ^ (y >>> 10);
            w[i] = w[i - 16] + s0 + w[i - 7] + s1;
        }
        let a = h[0], b = h[1], c = h[2], d = h[3], e = h[4], f = h[5], g = h[6], k = h[7];
        for (let i = 0; i < 64; i++) {
            const s1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
            const t1 = (k + s1 + ((e & f) ^ (~e & g)) + SHA256_K[i] + w[i]) | 0;
            const s0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
            const t2 = (s0 + ((a & b) ^ (a & c) ^ (b & c))) | 0;
            k = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
        }
        h[0] += a; h[1] += b; h[2] += c; h[3] += d; h[4] += e; h[5] += f; h[6] += g; h[7] += k;
    }
    const out = new Uint8Array(32);
    for (let i = 0; i < 8; i++) { out[4 * i] = h[i] >>> 24; out[4 * i + 1] = h[i] >>> 16; out[4 * i + 2] = h[i] >>> 8; out[4 * i + 3] = h[i]; }
    return out;
}

// The CPU has no AES instructions on Node: the bitsliced AES path runs (Os.gizlang_machine_crypto() === 0 in the composition).
export function gizlang_machine_crypto() { return 0; }

// Not yet ported (or not on node): each throws, so a caller never takes a wrong answer.
export function keyFromParams(kind, selection, params) { throw new Error("not yet on node: keyFromParams"); }
export function keyRegenerate(key) { throw new Error("not yet on node: keyRegenerate"); }
export function keySetText(key, name, value) { throw new Error("not yet on node: keySetText"); }
