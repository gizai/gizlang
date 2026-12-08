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
| [Command line](https://gizstack.com/docs/reference/cli) | Every `giz` command with its options, examples and exit status (generated) |
| [Settings](settings.md) | Every environment variable that Gizlang reads |
| [Compile errors and run-time faults](language.md#diagnostics) | Every error code and fault code |
| [SQL functions](sql.md) | Every SQL function that GizDB runs, by subject |
| [Language model formats](llm-formats.md) | Every model, weight and KV format the language model stack reads, runs and writes; the model folder byte by byte |
| [Standard library](https://gizstack.com/docs/reference/sdk) | Every `gizlang/NAME` module with its public declarations (generated) |
| [@giz/model](https://gizstack.com/docs/reference/model) | Application data layer: shapes, typed queries, sources, policies and search (generated) |
| [@giz/app](https://gizstack.com/docs/reference/app) | Web framework: pages, models, actions, live views (generated) |
| [@giz/hw](https://gizstack.com/docs/reference/hw) | GPUs, NPUs, cameras, audio, codecs and other devices (generated) |
| [@giz/db](https://gizstack.com/docs/reference/db) | Database: open, query, typed queries, the server (generated) |
| [@giz/fs](https://gizstack.com/docs/reference/fs) | Buckets and objects, embedded or on a range of machines (generated) |
| [@giz/ai](https://gizstack.com/docs/reference/ai) | Tensors, gradients, kernels and models (generated) |
| [Game simulation](../guides/games.md) | World, components, fixed ticks, scenes and editing transactions; rendering and browser surfaces use the shared SDK and GizApp |
