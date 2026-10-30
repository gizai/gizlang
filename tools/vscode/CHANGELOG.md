# Changelog

## 0.3.2

- `.ghtml` files no longer raise "Document is not open" errors: only `.giz` files go to the language server.

## 0.3.1

- `.giz` files show the Giz mark, and the extension has the Giz icon.
- Go to Definition (Ctrl+click) reaches a constant of another module and a function of the standard library.
- The Test Explorer lists the tests that the compiler finds, also the ones that are not exported. A file's tests are
  read when it is expanded, run or saved.

## 0.3.0

- Debugging: F5 or Debug File builds the file with `giz build --debug` and runs it under gdb (`-i=dap`) or lldb-dap,
  with breakpoints in `.giz` files, stepping, the call stack, and arguments and locals by their Gizlang names.
- Inlay hints of the types of locals, and quick fixes from the compiler.

## 0.2.0

- Completion, signature help, rename, formatting, semantic highlighting, folding and workspace symbols from `giz lsp`.
- The Test Explorer runs the tests of `*.test.giz` files with `giz test`.
- Diagnostics come from one resident compiler per project.

## 0.1.0

- Syntax highlighting, snippets, language server client, tasks.
