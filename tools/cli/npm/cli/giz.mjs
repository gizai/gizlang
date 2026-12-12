#!/usr/bin/env node
// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

// The `giz` command of @gizai/cli: it installs the Gizlang toolchain on the first run, then runs it. Every command is
// the toolchain's, giz.ai's (auth, chat, drive, mcp, …) included: this package holds no command of its own.
import './node.mjs'

const { run } = await import('./toolchain.mjs')
await run(process.argv.slice(2))
