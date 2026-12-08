#!/usr/bin/env node
// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

// The `giz` command: when a platform native binary package (@gizai/cli-<os>-<arch>) is installed via
// optionalDependencies, execute the native binary directly with zero JS CLI overhead; otherwise run main.mjs.
import { spawnSync } from 'node:child_process'
import { bundledProgram } from './toolchain.mjs'

const nativeBin = process.env.GIZ_USE_JS_CLI === '1' ? undefined : bundledProgram('giz')
if (nativeBin) {
  const ran = spawnSync(nativeBin, process.argv.slice(2), {
    stdio: 'inherit',
    env: { ...process.env, GIZ_COMMAND: 'giz' }
  })
  if (ran.error) { console.error(ran.error.message); process.exit(1) }
  process.exit(ran.status ?? 1)
}

import './node.mjs'

await import('./main.mjs')
