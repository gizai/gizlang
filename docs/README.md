---
description: "Gizlang documentation organized by the result you want."
---
# Gizlang documentation

Gizlang (*giz* as in *gizmo*) is a native language with TypeScript syntax. Choose the page that matches your goal.

| Section | Use it for | Entry point |
| --- | --- | --- |
| Why Gizlang | Understand why Gizlang exists, see empirical evidence, and compare it with Mojo, Rust, C++, TypeScript, Python, Julia and others | [Why Gizlang](why-gizlang.md) |
| In Production | Check maturity and risks, what runs on Gizlang at `giz.ai` (17-GPU inference fleet, 85M+-row warehouse, game servers), and support | [Gizlang in Production](production.md) |
| Quickstart | Install Gizlang, then run, test and build a first program | [Quickstart](quickstart.md) |
| Learn | Follow a path by role, run the examples and complete a lab | [Learn Gizlang](learning.md) |
| Guides | Complete one task, from an empty folder to a result | [Guides](#guides) |
| Reference | Look up an exact rule of the language, SQL, a setting, a command or a declaration | [Reference](reference/README.md) |
| Internals | Change the compiler, runtime, tools or web stack | [Internals](#internals) |
| Operations | Check measured results and release changes | [Operations](#operations) |

## Labs

Each lab is a complete walkthrough that you can run.

- [Todo application](labs/todo-app.md): a typed model, a live page and two tabs that share it.

## Guides

| Your task | Guides |
| --- | --- |
| Write and develop native programs | [Language](guides/language.md), [command line](guides/command-line.md), [editors](guides/editors.md), [debugging](guides/debugging.md), [packages](guides/packages.md) |
| Build a web application | [GizApp](guides/app.md), [design screens](guides/design.md), [accounts and sign-in](guides/auth.md) |
| Model and access application data | [Models and policies](guides/model.md), [data access and external databases](guides/data-access.md) |
| Use GPUs, sensors and other devices | [Hardware and devices](guides/hardware.md) |
| Use another language's libraries | [JavaScript, TypeScript and Python](guides/javascript-python.md), [C and C++](guides/c-cpp.md) |
| Move an existing system to GizStack | [Migration](https://gizstack.com/docs/platform/migrate) |
| Access account services | [Giz account CLI](guides/giz-account.md) |
| Run language models, or use other GizStack products | [GizInfer](https://gizstack.com/inference), [GizStack docs](https://gizstack.com/docs) |

## Internals

| Area | Pages |
| --- | --- |
| Platform and repository architecture | [Platform architecture](internals/platform.md), [repository structure](internals/repository.md) |
| Compiler and language runtime | [Compiler](internals/compiler.md), [runtime](internals/runtime.md), [VM](internals/vm.md) |
| System and tools | [System](internals/system.md), [tools](internals/tools.md), [memory](internals/memory.md), [macOS](internals/macos.md) |
| Web | [Web](internals/app.md), [localization](internals/localization.md) |
| Measurement | [Measure and improve performance](guides/performance.md), [Benchmarks](operations/benchmarks.md) |

## Operations

- [Benchmarks](operations/benchmarks.md): each measured result with its date, machine and method.
- [Gizlang in Production](production.md): Developer Preview maturity, risk boundaries, live first-party deployments, and issue/enterprise support.
- [Changelog](https://gizstack.com/changelog): the release notes of each version.

To change a page, read the [documentation contract](DOCUMENTATION.md). Run `bin/gizlang test docs` after a change.
