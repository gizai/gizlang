// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

// The Wasm host (runtime/wasm.c) for Node and browsers: it instantiates a wasm64 Gizlang program and grants it the
// console it is given (gizlang.write), the clock, random bytes and the end of the run.
//   const program = await instantiate(bytes);  // or a compiled WebAssembly.Module (Workers)
//   program.call("act", input)  // an `export function act(input: bytes): bytes`
//   program.main()              // a process main's exit status
// As a Node command it runs main: node runtime/wasm.mjs PROGRAM.wasm
const textEncoder = new TextEncoder(), textDecoder = new TextDecoder();
export async function instantiate(code, console = lines(), services = {}) {
    let memory;
    // Stream 3 is the census (runtime/wasm.c gizlang_census), taken as text by census().
    let counted = "";
    const write = (stream, address, length) => {
        const bytes = new Uint8Array(memory.buffer, Number(address), Number(length)).slice();
        if (stream === 3) counted += textDecoder.decode(bytes); else console.write(stream, bytes);
    };
    const clock = () => BigInt(Date.now());
    const nanos = () => BigInt(Math.round(performance.now() * 1000000));
    // getRandomValues fills at most 65536 bytes per call.
    const random = (address, length) => {
        for (let at = 0; at < Number(length); at += 65536) {
            crypto.getRandomValues(new Uint8Array(memory.buffer, Number(address) + at, Math.min(65536, Number(length) - at)));
        }
        return 0n;
    };
    // System.exit ends the run: main returns its code, and a host call throws it.
    const quit = (code) => { throw new Exit(code); };
    // Bytes give {module, instance}; a Module (an edge host compiles it at deploy) gives the Instance.
    const made = await WebAssembly.instantiate(code, { ...services, gizlang: { write, clock, nanos, random, quit } });
    const instance = made instanceof WebAssembly.Instance ? made : made.instance;
    memory = instance.exports.memory;
    const x = instance.exports;
    // A call's fault as the native runtime reports one: its code, what was thrown, then the call path from the
    // innermost frame, each `at NAME (FILE:LINE)` (runtime/wasm.c gizlang_traced_frame).
    const fault = (status) => {
        const bytes = new Uint8Array(memory.buffer);
        const ends = (at) => { let end = at; while (bytes[end]) end++; return end; };
        let message = `runtime R${String(status).padStart(3, "0")}`;
        const thrown = Number(x.gizlang_traced_thrown_length());
        if (thrown >= 0) { const at = Number(x.gizlang_traced_thrown()); message += ` ${textDecoder.decode(bytes.subarray(at, at + Math.min(thrown, 65536)))}`; }
        for (let frame = 0n; ; frame++) {
            const at = Number(x.gizlang_traced_frame(frame)); if (!at) break;
            const named = ends(at), filed = ends(named + 1), line = Number(x.gizlang_traced_line(frame));
            const file = textDecoder.decode(bytes.subarray(named + 1, filed));
            const place = file && line > 0 ? `${file}:${line}` : file || (line > 0 ? `line ${line}` : "");
            message += `\n    at ${textDecoder.decode(bytes.subarray(at, named))}${place ? ` (${place})` : ""}`;
        }
        return new Error(message);
    };
    const names = new Map();
    const encodeName = (name) => {
        let encoded = names.get(name);
        if (!encoded) {
            encoded = textEncoder.encode(name);
            if (!encoded.length || encoded.length > 256) throw new Error("gizlang: export name must hold 1 to 256 bytes");
            names.set(name, encoded);
        }
        return encoded;
    };
    const callView = (name, input = new Uint8Array(0)) => {
        const encoded = encodeName(name);
        // Input may alias the previous output. Keep it before gizlang_call releases that output or memory grows.
        if (input.buffer === memory.buffer) input = input.slice();
        let at = 0n;
        if (input.length) {
            at = x.gizlang_input(BigInt(input.length));
            if (!at) throw new Error("gizlang: no memory for the input");
            new Uint8Array(memory.buffer, Number(at), input.length).set(input);
        }
        new Uint8Array(memory.buffer, Number(x.gizlang_name()), encoded.length).set(encoded);
        const status = x.gizlang_call(x.gizlang_name(), BigInt(encoded.length), at, BigInt(input.length));
        if (status) throw fault(status);
        return new Uint8Array(memory.buffer, Number(x.gizlang_output()), Number(x.gizlang_output_length()));
    };
    // Copies "NAME\n" + payload directly into Wasm linear memory without allocating a merged JS Uint8Array.
    const callNamedFile = (fileName, payload = new Uint8Array(0)) => {
        const encoded = encodeName("file");
        const head = textEncoder.encode(`${fileName}\n`);
        const total = head.length + payload.length;
        if (payload.buffer === memory.buffer) payload = payload.slice();
        const at = x.gizlang_input(BigInt(total));
        if (!at) throw new Error("gizlang: no memory for the input");
        const dest = new Uint8Array(memory.buffer, Number(at), total);
        dest.set(head, 0); dest.set(payload, head.length);
        new Uint8Array(memory.buffer, Number(x.gizlang_name()), encoded.length).set(encoded);
        const status = x.gizlang_call(x.gizlang_name(), BigInt(encoded.length), at, BigInt(total));
        if (status) throw fault(status);
        return new Uint8Array(memory.buffer, Number(x.gizlang_output()), Number(x.gizlang_output_length()));
    };
    return {
        /** The module's linear memory. A view must be renewed after a call that can grow it. */
        get memory() { return memory; },
        main() { try { return x.main(0, 0n); } catch (error) { if (error instanceof Exit) return error.code; throw error; } },
        /** INPUT (a Uint8Array) to the export NAME; its result bytes, or an
         * Error naming the fault as the native runtime prints it. */
        call(name, input = new Uint8Array(0)) {
            return callView(name, input).slice();
        },
        /** A borrowed output, valid until the next call or memory growth. Consume it before returning to the host. */
        callView,
        /** Delivers a named file directly into linear memory without a temporary JS copy. */
        callNamedFile,
        /** Where the program's memory is now, as text (Memory.census of its TOP largest of each kind). */
        census(top = 16) {
            counted = ""; const status = x.gizlang_census(BigInt(top));
            if (status) throw fault(status);
            return counted;
        },
    };
}
/** System.exit's code, thrown out of the module. */
class Exit extends Error { constructor(code) { super(`exit ${code}`); this.code = code; } }
/** A console that prints whole lines with console.log (a browser's). */
function lines() {
    const pending = ["", "", ""], decoder = new TextDecoder();
    return {
        write(stream, data) {
            const parts = (pending[stream] + decoder.decode(data)).split("\n");
            pending[stream] = parts.pop();
            for (const line of parts) (stream === 2 ? globalThis.console.error : globalThis.console.log)(line);
        },
    };
}
if (globalThis.process?.argv?.[1] && import.meta.url === (await import("node:url")).pathToFileURL(process.argv[1]).href) {
    const { readFileSync, writeSync } = await import("node:fs");
    const program = await instantiate(readFileSync(process.argv[2]), { write: (stream, data) => writeSync(stream === 2 ? 2 : 1, data) });
    process.exitCode = program.main();
}
