// The WebAssembly API over gizvm/wasm: a module from bytes, its imports and exports, a call into it and back out to
// JavaScript, its memory seen through Memory.buffer and grown, a table of its functions, a mutable global, traps as
// RuntimeError, bad bytes as CompileError, a missing import as LinkError, and the promise forms.
const bytes = new Uint8Array([
  0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00,
  // types: (i32 i32) -> i32, (i32) -> (), () -> i32
  0x01, 0x0f, 0x03, 0x60, 0x02, 0x7f, 0x7f, 0x01, 0x7f, 0x60, 0x01, 0x7f, 0x00, 0x60, 0x00, 0x01, 0x7f,
  // import env.log: (i32) -> ()
  0x02, 0x0b, 0x01, 0x03, 0x65, 0x6e, 0x76, 0x03, 0x6c, 0x6f, 0x67, 0x00, 0x01,
  // functions: add (type 0), tick (type 2), boom (type 2)
  0x03, 0x04, 0x03, 0x00, 0x02, 0x02,
  // table of 2 funcref, memory of 1 page
  0x04, 0x04, 0x01, 0x70, 0x00, 0x02,
  0x05, 0x03, 0x01, 0x00, 0x01,
  // global mut i32 = 7
  0x06, 0x06, 0x01, 0x7f, 0x01, 0x41, 0x07, 0x0b,
  // exports: add, tick, boom, mem, tab, g
  0x07, 0x25, 0x06,
  0x03, 0x61, 0x64, 0x64, 0x00, 0x01,
  0x04, 0x74, 0x69, 0x63, 0x6b, 0x00, 0x02,
  0x04, 0x62, 0x6f, 0x6f, 0x6d, 0x00, 0x03,
  0x03, 0x6d, 0x65, 0x6d, 0x02, 0x00,
  0x03, 0x74, 0x61, 0x62, 0x01, 0x00,
  0x01, 0x67, 0x03, 0x00,
  // element: table 0 at 0 holds add, tick
  0x09, 0x08, 0x01, 0x00, 0x41, 0x00, 0x0b, 0x02, 0x01, 0x02,
  // code
  0x0a, 0x24, 0x03,
  // add: local.get 0 local.get 1 i32.add
  0x07, 0x00, 0x20, 0x00, 0x20, 0x01, 0x6a, 0x0b,
  // tick: g += 1; log(g); i32.store8 at 0 of g; g
  0x16, 0x00, 0x23, 0x00, 0x41, 0x01, 0x6a, 0x24, 0x00, 0x23, 0x00, 0x10, 0x00, 0x41, 0x00, 0x23, 0x00, 0x3a, 0x00, 0x00, 0x23, 0x00, 0x0b,
  // boom: unreachable
  0x03, 0x00, 0x00, 0x0b,
]);
console.log(WebAssembly.validate(bytes), WebAssembly.validate(new Uint8Array([0, 97, 115, 110])));
const compiled = new WebAssembly.Module(bytes);
console.log(JSON.stringify(WebAssembly.Module.imports(compiled)));
console.log(JSON.stringify(WebAssembly.Module.exports(compiled)));
const seen = [];
const out = new WebAssembly.Instance(compiled, { env: { log: v => seen.push(v) } }).exports;
console.log(out.add(2, 3), out.add(0x7fffffff, 1));
console.log(out.tick(), out.tick(), seen.join(","));
console.log(new Uint8Array(out.mem.buffer)[0], out.mem.buffer.byteLength);
const old = out.mem.buffer;
console.log(out.mem.grow(1), out.mem.buffer.byteLength, old.byteLength);
console.log(out.tab.length, out.tab.get(0)(4, 5), out.tab.get(0) === out.add);
out.g.value = 41;
console.log(out.tick(), out.g.value);
try { out.boom(); } catch (e) { console.log(e instanceof WebAssembly.RuntimeError, e.message); }
try { new WebAssembly.Module(new Uint8Array([0, 97, 115, 109, 2, 0, 0, 0])); } catch (e) { console.log(e instanceof WebAssembly.CompileError); }
try { new WebAssembly.Instance(compiled, { env: {} }); } catch (e) { console.log(e instanceof WebAssembly.LinkError); }
const thrown = new Error("from JavaScript");
try { new WebAssembly.Instance(compiled, { env: { log() { throw thrown; } } }).out.tick(); } catch (e) { console.log(e === thrown); }
const memory = new WebAssembly.Memory({ initial: 1, maximum: 2 });
console.log(memory.buffer.byteLength, memory.grow(1), memory.buffer.byteLength);
try { memory.grow(1); } catch (e) { console.log(e instanceof RangeError); }
const big = new WebAssembly.Global({ value: "i64", mutable: true }, 5n);
big.value = 2n ** 63n;
console.log(big.value, String(WebAssembly));
WebAssembly.instantiate(bytes, { env: { log() {} } }).then(r => console.log("instantiated", r.instance.exports.add(1, 1), r.module instanceof WebAssembly.Module));
