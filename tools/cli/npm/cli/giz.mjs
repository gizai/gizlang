#!/usr/bin/env node
// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

// The `giz` command: for local/Gizlang toolchain commands, execute the bundled native binary from the platform
// optionalDependency (@gizai/cli-<os>-<arch>) directly with zero JS CLI overhead; giz.ai cloud/MCP, help, version,
// update, and uninstall commands continue through main.mjs.
import { spawnSync } from 'node:child_process'
import { bundledProgram, checkoutToolchain, toolchainCommand } from './toolchain.mjs'

const JS_COMMANDS = new Set([
  '', 'help', '-h', '--help', 'version', '-v', '--version',
  'auth', 'api-key', 'credits', 'model', 'models', 'chat', 'generate', 'job',
  'drive', 'computer', 'upload', 'mcp', 'invoke', 'plugin', 'app', 'table',
  'agent', 'connection', 'update', 'uninstall'
])
const firstArg = process.argv[2] ?? ''
const nativeBin = (
  process.env.GIZ_USE_JS_CLI === '1'
  || process.env.GIZ_TOOLCHAIN
  || JS_COMMANDS.has(firstArg)
  || firstArg.startsWith('-')
  || checkoutToolchain()
  || !toolchainCommand(firstArg)
) ? undefined : bundledProgram('gizlang')

if (nativeBin) {
  const ran = spawnSync(nativeBin, process.argv.slice(2), {
    stdio: 'inherit',
    env: { ...process.env, GIZ_COMMAND: 'giz' }
  })
  if (ran.error) { console.error(ran.error.message); process.exit(1) }
  if (ran.signal) process.kill(process.pid, ran.signal)
  process.exit(ran.status ?? 1)
}

import './node.mjs'

await import('./main.mjs')
