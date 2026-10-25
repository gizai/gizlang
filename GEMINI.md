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
