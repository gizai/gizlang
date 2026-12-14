# Verify the compiler bootstrap

Use the [build prerequisites](../CONTRIBUTING.md#build-and-test). Start in the repository root.
Check the two compressed LLVM IR files before building. The digests below identify the checked-in
bytes. Compare them with a revision you trust.

```sh
sha256sum bootstrap/*.ll.xz
xz -t bootstrap/*.ll.xz
xz -dc bootstrap/compiler.ll.xz | less
xz -dc bootstrap/runtime.ll.xz | less
```

| File | SHA-256 |
| --- | --- |
| compiler.ll.xz | bd14f4bb6631fd6f9b63c3bc056b384bb1eec33eded5adb0731842c59e22ae28 |
| runtime.ll.xz | 72e7f1d685b8996a6a3c41dcb0fc2986f745174efb7f28161f2446ba2aca9fa0 |

Run `bin/gizlang bootstrap`. The launcher links the seed compiler with the host section of the
runtime seed. The seed compiles the source in `compiler/`. That compiler rebuilds itself and
generates the runtime from source. The launcher compares the compiler IR from stages one and two.
If they differ, it builds a third stage and requires stages two and three to match byte for byte.
The successful build reports `bootstrap: fixed point`.

For a second build on the same host, use the same checkout, LLVM tools and SDK mode.

```sh
GIZLANG_BUILD="$PWD/build/verify-a" bin/gizlang bootstrap
GIZLANG_BUILD="$PWD/build/verify-b" bin/gizlang bootstrap
cmp build/verify-a/gizlang.ll build/verify-b/gizlang.ll
cmp build/verify-a/runtime.ll build/verify-b/runtime.ll
```

Full clones use Git objects named by `compiler/sdk.pin`. Shallow clones and source archives
use the SDK sources in the checkout. Use `GIZLANG_COMPILER_SDK=current` in a full clone to compare
it with a shallow clone. This checks reproducibility of the generated IR. It does not establish
independent trust in the seed or require the final native executables to be byte-identical.
