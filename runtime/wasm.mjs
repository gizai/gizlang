// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

// The Wasm host (runtime/wasm.c) for Node and browsers: it instantiates a
// wasm64 Gizlang program and grants it one import, gizlang.write, which
// reaches only the console it is given.
//   const program = await instantiate(bytes);  // or a compiled WebAssembly.Module (Workers)
//   program.call("act", input)  // an `export function act(input: bytes): bytes`
//   program.main()              // a process main's exit status
// As a Node command it runs main: node runtime/wasm.mjs PROGRAM.wasm
export async function instantiate(code, console = lines()) {
    let memory;
    const write = (stream, address, length) => console.write(stream, new Uint8Array(memory.buffer, Number(address), Number(length)).slice());
    // Bytes give {module, instance}; a Module (an edge host compiles it at deploy) gives the Instance.
    const made = await WebAssembly.instantiate(code, { gizlang: { write } });
    const instance = made instanceof WebAssembly.Instance ? made : made.instance;
    memory = instance.exports.memory;
    const x = instance.exports;
    return {
        main: () => x.main(0, 0n),
        /** INPUT (a Uint8Array) to the export NAME; its result bytes, or an
         * Error naming the fault as the native runtime prints it. */
        call(name, input = new Uint8Array(0)) {
            const encoded = new TextEncoder().encode(name);
            if (encoded.length > 256) throw new Error("gizlang: export name longer than 256 bytes");
            new Uint8Array(memory.buffer, Number(x.gizlang_name()), encoded.length).set(encoded);
            let at = 0n;
            if (input.length) {
                at = x.gizlang_input(BigInt(input.length));
                if (!at) throw new Error("gizlang: no memory for the input");
                new Uint8Array(memory.buffer, Number(at), input.length).set(input);
            }
            const status = x.gizlang_call(x.gizlang_name(), BigInt(encoded.length), at, BigInt(input.length));
            if (status) throw new Error(`runtime R${String(status).padStart(3, "0")}`);
            return new Uint8Array(memory.buffer, Number(x.gizlang_output()), Number(x.gizlang_output_length())).slice();
        },
    };
}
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
