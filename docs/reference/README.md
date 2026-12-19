---
description: "The Vok reference: the language, the differences from TypeScript, VHTML, the settings, the command line, the standard library and the libraries."
---
# Reference

The written specifications are in this folder. The command line, the standard library and the library pages are generated from the toolchain
(`vok doc --json`), so they match the installed version. A release writes them here. In a checkout, run `vok doc` or
`vok help COMMAND`.

| Reference | Contents |
| --- | --- |
| [The language](language.md) | The meaning of every form of a `.vok` file |
| [Differences from TypeScript](typescript.md) | Every difference, on one page |
| [VHTML](vhtml.md) | `.vhtml` pages and components |
| [Command line](https://gizstack.com/docs/reference/cli) | Every `vok` command with its options, examples and exit status (generated) |
| [Settings](settings.md) | Every environment variable that Vok reads |
| [Compile errors and run-time faults](language.md#diagnostics) | Every error code and fault code |
| [Standard library](https://gizstack.com/docs/reference/sdk) | Every `vok/NAME` module with its public declarations (generated) |
| [@vok/model](https://gizstack.com/docs/reference/model) | Application data layer: shapes, typed queries, sources, policies and search (generated) |
| [@vok/app](https://gizstack.com/docs/reference/app) | Web framework: pages, models, actions, live views (generated) |
| [@vok/hw](https://gizstack.com/docs/reference/hw) | GPUs, NPUs, cameras, audio, codecs and other devices (generated) |
| [@vok/browser](https://github.com/vok-sh/vok/blob/main/browser/README.md) | Browser engine overview and source guide |
