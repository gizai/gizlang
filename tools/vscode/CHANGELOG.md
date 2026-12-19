# Changelog

## 0.6.0

- An error in an imported file shows in that file, at its line, and in the Problems list under it. Before, it showed
  as an underline of the first line of the open file.
- The HTML and CSS views of a `.vhtml` file and the end tag of a typed tag come from the language server. The
  extension has no scanner of its own.
- Restarts of the language server no longer keep the stopped clients.
- Completion offers every reserved word (`mut`, `in`, `enum`, `namespace`, `extends`, `readonly`, `effects`).

## 0.5.0

- The debug adapter is `vok debug --dap`: one adapter for every editor. A failed build fails the launch with its
  message. A test file debugs from the Test Explorer.
- The Test Explorer reads `vok test --json`: each test's status and time, and a failure at its line. A test inside
  `describe`, a skipped test and a run that did not finish each show as such.
- Run and Debug code lenses above `main`; highlights of a name's uses in the file; linked editing of a tag's name and
  its end tag in `.vhtml` files.
- The editor sends only the changed text of each edit, and files changed outside the editor (a checkout, a generator)
  are checked again.
- A missing `vok` says how to set `vok.path` instead of failing the extension.
- The place of a `.vhtml` position (code, tag, attribute, text, style) comes from the language server.
- Newer language client (LSP 3.18) and TypeScript 7; the bundle is minified.

## 0.4.0

- `.vhtml` files have the language features of `.vok` files in their script and `{}` holes: diagnostics at the place in
  the file, hover, go to definition, references, rename, completion, signature help, semantic highlighting, inlay hints
  and quick fixes. Completion offers the components a file may use and the directives of a tag.
- The HTML and CSS of a `.vhtml` file get the editor's HTML and CSS completion and hover, Emmet, the end tag when a tag
  is closed, folding by elements, and `<!-- -->` comments.
- Hover shows parameters, locals (with their inferred types), fields and imported modules.
- A module of a package checks with its package as `vok check` does, so its imports of toolchain libraries (`vokdb`,
  `vokapp`) resolve.

## 0.3.1

- `.vok` files show the Vok mark, and the extension has the Vok icon.
- Go to Definition (Ctrl+click) reaches a constant of another module and a function of the standard library.
- The Test Explorer lists the tests that the compiler finds, also the ones that are not exported. A file's tests are
  read when it is expanded, run or saved.

## 0.3.0

- Debugging: F5 or Debug File builds the file with `vok build --debug` and runs it under gdb (`-i=dap`) or lldb-dap,
  with breakpoints in `.vok` files, stepping, the call stack, and arguments and locals by their Vok names.
- Inlay hints of the types of locals, and quick fixes from the compiler.

## 0.2.0

- Completion, signature help, rename, formatting, semantic highlighting, folding and workspace symbols from `vok lsp`.
- The Test Explorer runs the tests of `*.test.vok` files with `vok test`.
- Diagnostics come from one resident compiler per project.

## 0.1.0

- Syntax highlighting, snippets, language server client, tasks.
