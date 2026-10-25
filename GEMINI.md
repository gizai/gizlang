# Working on Gizlang

[AGENTS.md](AGENTS.md) is the contributor guide. It owns the repository rules.
The notes below record VM investigation pitfalls; they add no second workflow.

- Build the VM executable from `vm/package.json`. `vm/main.giz` is its embedding library.
  [VM internals](docs/internals/vm.md) owns the build and execution commands.
- A binary in `/tmp` does not identify its sources. Keep a source revision and the
  uncommitted diff with each comparison. Run the baseline and the change on the
  same host, in turn, with the same build mode and Python bridge. Read engine
  versions from that run; do not copy them from an earlier report.
- List arithmetic needs Python semantics before specialization. `+=` keeps list
  identity, `+` creates a list, subclasses can override operators, and JavaScript
  arrays use coercion. `vm/object.giz` owns list storage operations;
  `tests/vm/cases/list-subclass-ops.py` and `array-arith.js` cover the boundary.
- An interpreter fast path must still record feedback for the JIT. A reduction in
  interpreter helper calls alone does not prove that the compiled path improved.
- Python's native modules need the same environment in an embedded VM as in a
  Python entry. `tools/cli/build.giz` owns that setup for `giz run`; test an import
  such as `json` without a manually supplied `GIZPYTHON`.
- A bytecode pattern may include `MOV` between a call and `GETITER`. Inspect the
  emitted MIR and counters before claiming that a pattern change took effect.
  Keep an escaping iterator an iterator; its aliases can observe exhaustion.
- `OP_NEWSET` operand C is the number of input registers, not a capacity. The
  empty-set and comprehension forms carry their separate flags in operand D.
- Check semantic outputs and the speed gate separately. A failure on unchanged
  HEAD is a baseline defect, not a pass. Never replace a failed benchmark with
  an omitted row or report old measurements as the result of a new edit.
- A documentation example that only checks may still fail at execution. Use a
  `run` fence with expected output for a runnable example, and distinct titles
  for files on the same page. [The docs suite](tests/docs/run.giz) owns validation.
- Subclass constructor inheritance must preserve constructor metadata. Calling
  `setPrototype(vm, f, parent)` updates prototype lookup while retaining `length`
  and `name` in inline slots. Replacing `f`'s map with `rootMapFor(vm, parent, ...)`
  wipes property slots and makes subclass names erroneously report their base class.
- Generators and async generators are dynamic ECMAScript Objects. In strict mode,
  setting properties (`iter.stream = stream` in Node readable streams) throws if
  `hasSlots` rejects `K_ITER` or if receiver identity checks rely on shallow
  map comparison (`mapOf(gen) === st(vm, R_ASYNC_GEN_MAP)`). Trace transitions to
  the root map via `M_PARENT`.
- Sparse arrays have unallocated backing stores (`O_ELEMENTS == 0` or `cap < length`).
  Array spreading, `Array.from`, and `listFromArrayLike` must never dereference
  `ld(v, O_ELEMENTS) + 8` without bounds checking against capacity.
- Empirical benchmark reporting must be absolute and transparent:
  1. Never cherry-pick or omit losing benchmark rows when comparing against Bun or PyPy.
  2. Measure wall-clock time and peak memory (`/usr/bin/time -v`) using release builds
     (`/tmp/gizvm-release`) on identical hardware under uniform CPU pinning.
  3. Never claim interpreter instruction specialization as a compiled speedup without
     verifying MIR emission and work counter deltas.

