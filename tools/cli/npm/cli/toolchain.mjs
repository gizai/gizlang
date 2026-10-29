// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

import { spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'

// The Gizlang toolchain (GizStack: giz init, run, build, test, deploy, … and gizdb) is a native program per OS. This
// package carries none of it: the first command that needs it installs it at once, with no question, by gizstack.com's
// own install script for this OS, which names the download size first, checks the release signature and every file,
// and selects the version (a project pin or the active one). Later runs execute the installed program at once.
const SITE = 'https://gizstack.com'
// The toolchain's public commands by help group, written from its command table (tools/cli/commands.giz) by
// tools/cli/npm/commands.giz. Only these, or a program file, install it: an agent that asks for help on a command that
// does not exist must get an error, not a 200 MB download. Once the toolchain is installed, every command giz.ai does not
// know goes to it, and it owns the error.
export const GROUPS = JSON.parse(readFileSync(new URL('./gizlang-commands.json', import.meta.url), 'utf8')).groups
const COMMANDS = new Set(GROUPS.flatMap((group) => group.commands.map((command) => command.name)))
const windows = process.platform === 'win32'

export function toolchainRoot(env = process.env) {
  return env.GIZ_INSTALL || path.join(os.homedir(), '.giz')
}

/** Whether `giz COMMAND` is the toolchain's: one of its commands, a program file, or anything once it is installed. */
export function toolchainCommand(command) {
  return COMMANDS.has(command) || /\.(giz|gizgraph)$|(^|[\\/])package\.json$/.test(command) || existsSync(installed(toolchainRoot(), 'giz'))
}

function installed(root, program) {
  return path.join(root, 'bin', program + (windows ? '.exe' : ''))
}

/** The installed toolchain's identity (`giz version`), or undefined when it is not installed. It never installs it. */
export function toolchainVersion() {
  const file = installed(toolchainRoot(), 'giz')
  if (!existsSync(file)) return undefined
  const ran = spawnSync(file, ['version'], { encoding: 'utf8' })
  return ran.status === 0 ? ran.stdout.trim() : undefined
}

async function install(root) {
  const response = await fetch(`${SITE}/${windows ? 'install.ps1' : 'install'}`)
  if (!response.ok) throw new Error(`cannot download the install script: HTTP ${response.status} from ${SITE}`)
  const script = await response.text()
  // The script's progress goes to stderr: stdout stays the command's own. PATH is this package's: the script changes none.
  // NO_NEXT: the command the person typed runs next, so the script names no other.
  const env = { ...process.env, GIZ_INSTALL: root, NO_MODIFY_PATH: '1', NO_NEXT: '1' }
  if (!windows) {
    const ran = spawnSync('sh', ['-s', '--', '--no-modify-path'], { input: script, stdio: ['pipe', process.stderr, 'inherit'], env })
    if (ran.error) throw new Error(`cannot run the install script: ${ran.error.message}`)
    return ran.status === 0
  }
  // PowerShell runs a file whole; from stdin it runs line by line and breaks the script's blocks.
  const folder = mkdtempSync(path.join(os.tmpdir(), 'giz-install-'))
  try {
    const file = path.join(folder, 'install.ps1')
    writeFileSync(file, script)
    const ran = spawnSync('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', file], { stdio: ['ignore', process.stderr, 'inherit'], env })
    if (ran.error) throw new Error(`cannot run the install script: ${ran.error.message}`)
    return ran.status === 0
  } finally {
    rmSync(folder, { recursive: true, force: true })
  }
}

/** Runs PROGRAM (giz or gizdb) of the toolchain with ARGS, installing the toolchain first when it is missing. */
export async function runToolchain(program, args) {
  const root = toolchainRoot()
  const file = installed(root, program)
  if (!existsSync(file)) {
    if (!await install(root) || !existsSync(file)) {
      process.stderr.write(`The Gizlang toolchain is not installed, so giz ${args[0] || program} cannot run here. Supported platforms: ${SITE}/download\n`)
      process.exitCode = 1
      return
    }
  }
  const ran = spawnSync(file, args, { stdio: 'inherit' })
  if (ran.error) throw new Error(`cannot run ${file}: ${ran.error.message}`)
  if (ran.signal) process.kill(process.pid, ran.signal)
  process.exitCode = ran.status ?? 1
}
