# Vok for VS Code

Language support and debugging for `.vok` and `.vhtml` files. The extension starts the toolchain's language server
(`vok lsp`) and debug adapter (`vok debug --dap`), so the editor shows what the compiler says: diagnostics as you type,
completion, hover, definitions, rename, formatting, inlay hints and quick fixes; the Test Explorer; and breakpoints,
stepping and variables by their Vok names.

Install the toolchain, then run `vok vscode`. The
[editors and debugging guide](https://gizstack.com/docs/guides/editors) has the features, the settings and the
`launch.json` attributes.

## Build

```sh
npm install
npm run build
npm run package
```
