// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

import { spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'

// The Gizlang toolchain (gizlang: init, run, build, test, deploy, … and gizdb) is a native program per OS. This
// package carries none of it: the first command that needs it installs it at once, with no question, by gizstack.com's
// own install script for this OS, which names the download size first, checks the release signature and every file,
// and selects the version (a project pin or the active one). Later runs execute the installed program at once.
// GIZ_TOOLCHAIN names another gizlang program instead: a checkout's bin/giz sets it to its bin/gizlang. Inside a
// Gizlang checkout, giz runs that checkout's toolchain too, and installs nothing.
const SITE = 'https://gizstack.com'
// The toolchain's public commands by help group, written from its command table (tools/cli/commands.giz) by
// tools/cli/npm/commands.giz. Only these, or a program file, install it: an agent that asks for help on a command that
// does not exist must get an error, not a 200 MB download. Once the toolchain is there, every command giz.ai does not
// know goes to it, and it owns the error.
export const GROUPS = JSON.parse(readFileSync(new URL('./gizlang-commands.json', import.meta.url), 'utf8')).groups
const COMMANDS = new Set(GROUPS.flatMap((group) => group.commands.map((command) => command.name)))
const windows = process.platform === 'win32'

export function toolchainRoot(env = process.env) {
  return env.GIZ_INSTALL || path.join(os.homedir(), '.giz')
}

/** The bin/gizlang of the Gizlang checkout that holds folder `from`, or undefined: inside a checkout, giz runs the
 * checkout's own toolchain, as its bin/giz does, not an older installed release. */
export function checkoutToolchain(from = process.cwd()) {
  for (let dir = path.resolve(from); ; dir = path.dirname(dir)) {
    const program = path.join(dir, 'bin', 'gizlang')
    if (!windows && existsSync(program) && existsSync(path.join(dir, 'tools', 'cli', 'npm', 'cli', 'giz.mjs'))) return program
    if (path.dirname(dir) === dir) return undefined
  }
}

/** The installed toolchain's launcher in bin/: the one name of it here (programFile, uninstall). */
export const LAUNCHER = 'giz'

/** The file of PROGRAM (gizlang or gizdb): for gizlang, GIZ_TOOLCHAIN when it is set, else the toolchain of the
 * checkout around the current folder (checkoutToolchain); else the installed one, bin/LAUNCHER. */
function programFile(program, env = process.env) {
  if (program === 'gizlang' && env.GIZ_TOOLCHAIN) return env.GIZ_TOOLCHAIN
  const checkout = program === 'gizlang' ? checkoutToolchain() : undefined
  if (checkout) return checkout
  return path.join(toolchainRoot(env), 'bin', (program === 'gizlang' ? LAUNCHER : program) + (windows ? '.exe' : ''))
}

/** Whether `giz COMMAND` is the toolchain's: one of its commands, a program file, or anything once it is there. */
export function toolchainCommand(command) {
  return COMMANDS.has(command) || /\.(giz|gizgraph)$|(^|[\\/])package\.json$/.test(command) || existsSync(programFile('gizlang'))
}

/** The toolchain's identity (`gizlang version`), what it said when that failed, or undefined when it is not there.
 * It never installs it. */
export function toolchainVersion() {
  const file = programFile('gizlang')
  if (!existsSync(file)) return undefined
  const ran = spawnSync(file, ['version'], { encoding: 'utf8' })
  if (ran.status === 0) return ran.stdout.trim()
  return `${file} fails: ${(ran.stderr || ran.error?.message || `exit ${ran.status}`).trim()}`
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

/** Runs PROGRAM (gizlang or gizdb) of the toolchain with ARGS, installing the toolchain first when it is missing.
 * GIZ_COMMAND=giz: the toolchain's help and messages name `giz`, the command the person typed. */
export async function runToolchain(program, args) {
  const file = programFile(program)
  if (!existsSync(file)) {
    if (process.env.GIZ_TOOLCHAIN || !await install(toolchainRoot()) || !existsSync(file)) {
      process.stderr.write(`The Gizlang toolchain is not installed, so giz ${args[0] || program} cannot run here. Supported platforms: ${SITE}/download\n`)
      process.exitCode = 1
      return
    }
  }
  const env = program === 'gizlang' ? { ...process.env, GIZ_COMMAND: 'giz' } : process.env
  const ran = spawnSync(file, args, { stdio: 'inherit', env })
  if (ran.error) throw new Error(`cannot run ${file}: ${ran.error.message}`)
  if (ran.signal) process.kill(process.pid, ran.signal)
  process.exitCode = ran.status ?? 1
}
