# Gizlang for VS Code

Language support and debugging for `.giz` and `.ghtml` files. The extension starts the toolchain's language server
(`giz lsp`) and debug adapter (`giz debug --dap`), so the editor shows what the compiler says: diagnostics as you type,
completion, hover, definitions, rename, formatting, inlay hints and quick fixes; the Test Explorer; and breakpoints,
stepping and variables by their Gizlang names.

Install the toolchain, then run `giz vscode`. The
[editors and debugging guide](https://platform.gizstack.com/docs/guides/editors) has the features, the settings and the
`launch.json` attributes.

## Build

```sh
npm install
npm run build
npm run package
```
