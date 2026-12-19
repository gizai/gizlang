---
description: "Vok documentation organized by the result you want."
---
# Vok documentation

Choose the page that matches your goal.

| Section | Use it for | Entry point |
| --- | --- | --- |
| Why Vok | Understand why Vok exists, see empirical evidence, and compare it with Mojo, Rust, C++, TypeScript, Python, Julia and others | [Why Vok](why-vok.md) |
| In Production | Check maturity and risks, what runs on Vok at `giz.ai` (17-GPU inference fleet, 85M+-row warehouse, game servers), and support | [Vok in Production](production.md) |
| Quickstart | Install Vok, then run, test and build a first program | [Quickstart](quickstart.md) |
| Learn | Follow a path by role, run the examples and complete a lab | [Learn Vok](learning.md) |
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
| Build a web application | [VokApp](guides/app.md), [routing](guides/app-routing.md), [forms](guides/app-forms.md), [live views](guides/app-live.md), [access](guides/app-access.md), [deploy](guides/app-deploy.md), [design screens](guides/design.md), [accounts and sign-in](guides/auth.md) |
| Model and access application data | [Models and policies](guides/model.md), [data access and external databases](guides/data-access.md) |
| Run and operate the VokDB server | [VokDB server guide](guides/vokdb-server.md) |
| Use GPUs, sensors and other devices | [Hardware and devices](guides/hardware.md) |
| Use another language's libraries | [JavaScript, TypeScript and Python](guides/javascript-python.md), [C and C++](guides/c-cpp.md) |
| Run language models locally | [GPU commands and benchmarks](https://vok.sh/inference), [Language model guide](https://vok.sh/docs/platform/llm) |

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
- [Vok in Production](production.md): Developer Preview maturity, risk boundaries, live first-party deployments, and issue/enterprise support.
- [Changelog](https://vok.sh/changelog): the release notes of each version.

To change a page, read the [documentation contract](https://github.com/vok-sh/vok/blob/main/docs/DOCUMENTATION.md). Run `bin/vok test docs` after a change.
