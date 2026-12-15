# Verify the compiler bootstrap

Use the [build prerequisites](../CONTRIBUTING.md#build-and-test). Start in the repository root.
The launcher checks both compressed LLVM IR files against [SHA256SUMS](SHA256SUMS)
before it uses them. Compare that file with a revision you trust. The `seed` command
updates it together with the compressed files.

```sh
(cd bootstrap && sha256sum -c SHA256SUMS)  # macOS: shasum -a 256 -c SHA256SUMS
xz -t bootstrap/*.ll.xz
xz -dc bootstrap/compiler.ll.xz | less
xz -dc bootstrap/runtime.ll.xz | less
```

Run `bin/gizlang bootstrap`. The launcher links the seed compiler with the host section of the
runtime seed. The seed compiles the source in `compiler/`. That compiler rebuilds itself and
generates the runtime from source. The launcher compares the compiler IR from stages one and two.
If they differ, it builds a third stage and requires stages two and three to match byte for byte.
The successful build reports `bootstrap: fixed point`.

## Check with another compiler

After the normal bootstrap, run `bin/gizlang bootstrap --verify-with /path/to/trusted/compiler`.
Use a compatible compiler executable built independently of these seeds. It must support the package
and runtime emit options. The check builds the compiler and runtime from source twice in a temporary
directory and compares both final IR files against the normal bootstrap. It never installs the result.
Record the revision, SDK mode, host, LLVM version and provenance of the second compiler.
Using another copy of the same compiler tests repeatability only. A match still relies on the
trusted compiler, host tools and source review. It does not establish the safety of the program.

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
