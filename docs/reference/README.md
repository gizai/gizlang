---
description: "The Gizlang reference: the language, the differences from TypeScript, GHTML, the settings, the command line, the standard library and the libraries."
---
# Reference

The written specifications are in this folder. The command line, the standard library and the library pages are generated from the toolchain
(`giz doc --json`), so they match the installed version. A release writes them here. In a checkout, run `giz doc` or
`giz help COMMAND`.

| Reference | Contents |
| --- | --- |
| [The language](language.md) | The meaning of every form of a `.giz` file |
| [Differences from TypeScript](typescript.md) | Every difference, on one page |
| [GHTML](ghtml.md) | `.ghtml` pages and components |
| [Command line](https://platform.gizstack.com/docs/reference/cli) | Every `giz` command with its options, examples and exit status (generated) |
| [Settings](settings.md) | Every environment variable that Gizlang reads |
| [Compile errors and run-time faults](language.md#diagnostics) | Every error code and fault code |
| [Standard library](https://platform.gizstack.com/docs/reference/sdk) | Every `gizlang/NAME` module with its public declarations (generated) |
| [@giz/model](https://platform.gizstack.com/docs/reference/model) | Application data layer: shapes, typed queries, sources, policies and search (generated) |
| [@giz/app](https://platform.gizstack.com/docs/reference/app) | Web framework: pages, models, actions, live views (generated) |
| [@giz/hw](https://platform.gizstack.com/docs/reference/hw) | GPUs, NPUs, cameras, audio, codecs and other devices (generated) |
| [@giz/browser](https://github.com/gizai/gizlang/blob/main/browser/README.md) | Browser engine overview and source guide |
