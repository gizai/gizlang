// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

// The agent's code mode runner (@vok/ai/agent/code): runs one JavaScript function, /body.js, in a process isolated from the
// machine (SpawnOptions.isolated), on the VM without its JIT. The function's tools reach the console only through this
// process's pipes, one line each way: a line that starts with MARK is a message for the console, any other line is
// the program's own output (console.log).
//   out: MARK {"kind": "call", "call": NAME, "input": JSON text}   in: {"ok": bool, "text": what the tool said}
//   out: MARK {"kind": "done", "done": bool, "value": the JSON of the function's value, or why it threw}
(() => {
  const MARK = "\u001e";
  const rawLog = console.log.bind(console);
  const clean = (v) => typeof v === "string" ? v.replaceAll("\u001e", "") : v;
  for (const name of ["log", "info", "warn", "debug"]) {
    if (typeof console[name] === "function") {
      const orig = console[name].bind(console);
      console[name] = (...args) => orig(...args.map(clean));
    }
  }
  const rawRead = read;
  const rawReadline = readline;
  try { globalThis.read = undefined; } catch {}
  try { globalThis.readline = undefined; } catch {}

  function say(ok, value) {
    rawLog(MARK + JSON.stringify({ kind: "done", done: ok, value: value }));
  }

  // One answer line, read a byte at a time so nothing past it is taken; a closed pipe (the console stopped the run) ends
  // the program.
  function call(name, input) {
    rawLog(MARK + JSON.stringify({ kind: "call", call: String(name), input: String(input) }));
    const line = rawReadline();
    if (line === null) { process.exit(1); }
    return line;
  }

  const body = rawRead("/body.js");
  if (body === null) {
    say(false, "The code is missing.");
  } else {
    let code = null;
    try {
      code = new Function("__call", "__done", "read", "readline", body);
    } catch (error) {
      say(false, String(error));
    }
    if (code !== null) {
      code(call, (value, ok) => say(ok === true, value === undefined ? "null" : String(value)), undefined, undefined);
    }
  }
})();
