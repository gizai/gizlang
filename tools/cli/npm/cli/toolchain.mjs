// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

import { spawnSync } from 'node:child_process'
import { createHash, createPublicKey, verify as cryptoVerify } from 'node:crypto'
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'

// The Gizlang toolchain (gizlang: init, run, build, test, deploy, … and gizdb) is a native program per OS. This
// package carries none of it: the first command that needs it installs it by gizstack.com's own install script for
// this OS after verifying its checksum (and Ed25519 signature when trusted keys are configured). Later runs execute
// the installed program at once.
// GIZ_TOOLCHAIN names another gizlang program instead: a checkout's bin/giz sets it to its bin/gizlang. Inside a
// Gizlang checkout, giz runs that checkout's toolchain too, and installs nothing.
const SITE = 'https://gizstack.com'
export const INSTALL_SENTINEL = '.giz-install'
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

/** The file of PROGRAM (gizlang or gizdb): for gizlang, GIZ_TOOLCHAIN when it is set, else the toolchain of the
 * checkout around the current folder (checkoutToolchain); else the installed one. */
function programFile(program, env = process.env) {
  if (program === 'gizlang' && env.GIZ_TOOLCHAIN) return env.GIZ_TOOLCHAIN
  const checkout = program === 'gizlang' ? checkoutToolchain() : undefined
  if (checkout) return checkout
  return installedProgram(program, env)
}

/** The file of PROGRAM (gizlang or gizdb) in the installed toolchain. */
export function installedProgram(program, env = process.env) {
  return path.join(toolchainRoot(env), 'bin', program + (windows ? '.exe' : ''))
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

function ed25519KeyFromRaw(hexKey) {
  const raw = Buffer.from(hexKey.trim(), 'hex')
  if (raw.length !== 32) return undefined
  // RFC 8410 SPKI prefix for Ed25519 public key (12 bytes) + 32-byte raw public key.
  const spkiPrefix = Buffer.from('302a300506032b6570032100', 'hex')
  return createPublicKey({ key: Buffer.concat([spkiPrefix, raw]), format: 'der', type: 'spki' })
}

async function verifyDownloadedInstaller(scriptPath, scriptBytes, response) {
  if (!response.url.startsWith('https://')) {
    throw new Error(`refusing installer downloaded over non-HTTPS URL: ${response.url}`)
  }
  const actualSha = createHash('sha256').update(scriptBytes).digest('hex')
  let expectedSha = (response.headers.get('x-giz-sha256') || '').trim().toLowerCase()
  if (!/^[0-9a-f]{64}$/.test(expectedSha)) {
    const sumResp = await fetch(`${SITE}/${scriptPath}.sha256`, { signal: AbortSignal.timeout(30_000) })
    if (!sumResp.ok || !sumResp.url.startsWith('https://')) {
      throw new Error(`cannot verify install script checksum: HTTP ${sumResp.status} from ${SITE}/${scriptPath}.sha256`)
    }
    expectedSha = (await sumResp.text()).trim().split(/\s+/)[0].toLowerCase()
  }
  if (!/^[0-9a-f]{64}$/.test(expectedSha) || actualSha !== expectedSha) {
    throw new Error(`install script SHA-256 verification failed (expected ${expectedSha || 'valid digest'}, got ${actualSha})`)
  }
  const trustedKeys = (process.env.GIZLANG_TRUSTED_KEYS || '').split(',').map((k) => k.trim()).filter(Boolean)
  if (trustedKeys.length > 0) {
    const sigResp = await fetch(`${SITE}/${scriptPath}.sig`, { signal: AbortSignal.timeout(30_000) })
    if (!sigResp.ok || !sigResp.url.startsWith('https://')) {
      throw new Error(`cannot download install script signature: HTTP ${sigResp.status} from ${SITE}/${scriptPath}.sig`)
    }
    const rawSig = Buffer.from(await sigResp.arrayBuffer())
    const sig = rawSig.length === 64 ? rawSig : Buffer.from(rawSig.toString('utf8').trim(), 'hex')
    if (sig.length !== 64) throw new Error('install script Ed25519 signature has invalid length')
    const verified = trustedKeys.some((hex) => {
      const key = ed25519KeyFromRaw(hex)
      return key ? cryptoVerify(null, scriptBytes, key, sig) : false
    })
    if (!verified) throw new Error('install script Ed25519 signature did not verify under GIZLANG_TRUSTED_KEYS')
  }
}

async function install(root) {
  const scriptPath = windows ? 'install.ps1' : 'install'
  const response = await fetch(`${SITE}/${scriptPath}`, { signal: AbortSignal.timeout(30_000) })
  if (!response.ok) throw new Error(`cannot download the install script: HTTP ${response.status} from ${SITE}`)
  const scriptBytes = Buffer.from(await response.arrayBuffer())
  await verifyDownloadedInstaller(scriptPath, scriptBytes, response)
  const script = scriptBytes.toString('utf8')
  // The script's progress goes to stderr: stdout stays the command's own. PATH is this package's: the script changes none.
  // NO_NEXT: the command the person typed runs next, so the script names no other.
  const env = { ...process.env, GIZ_INSTALL: root, NO_MODIFY_PATH: '1', NO_NEXT: '1' }
  let ok = false
  if (!windows) {
    const ran = spawnSync('sh', ['-s', '--', '--no-modify-path'], { input: script, stdio: ['pipe', process.stderr, 'inherit'], env })
    if (ran.error) throw new Error(`cannot run the install script: ${ran.error.message}`)
    ok = ran.status === 0
  } else {
    // PowerShell runs a file whole; from stdin it runs line by line and breaks the script's blocks.
    const folder = mkdtempSync(path.join(os.tmpdir(), 'giz-install-'))
    try {
      const file = path.join(folder, 'install.ps1')
      writeFileSync(file, script)
      const ran = spawnSync('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', file], { stdio: ['ignore', process.stderr, 'inherit'], env })
      if (ran.error) throw new Error(`cannot run the install script: ${ran.error.message}`)
      ok = ran.status === 0
    } finally {
      rmSync(folder, { recursive: true, force: true })
    }
  }
  if (ok && existsSync(root)) {
    try { writeFileSync(path.join(root, INSTALL_SENTINEL), 'gizlang-toolchain\n') } catch {}
  }
  return ok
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

// Standalone binary-only AI inference runtime (`giz serve`, `giz ai ...`, `giz pull`, `giz monitor`).
// Downloads only the single compiled native executable (zero source files, zero login, zero telemetry),
// verifies its SHA-256 digest against https://gizstack.com/ai/releases, and executes it directly.
const AI_COMMANDS = new Set(['ai', 'serve', 'pull', 'monitor'])

export function aiCommand(command) {
  return AI_COMMANDS.has(command)
}

export function aiRoot(env = process.env) {
  return env.GIZ_AI_INSTALL || path.join(os.homedir(), '.giz-ai')
}

export function installedAiBinary(env = process.env) {
  if (env.GIZ_AI_BIN) return env.GIZ_AI_BIN
  return path.join(aiRoot(env), 'bin', windows ? 'giz.exe' : 'giz')
}

export function aiTarget(platform = process.platform, arch = process.arch) {
  const cpu = arch === 'arm64' || arch === 'aarch64' ? 'aarch64' : arch === 'x64' || arch === 'x86_64' ? 'x86_64' : ''
  if (!cpu) return ''
  if (platform === 'win32') return `${cpu}-pc-windows-gnu`
  if (platform === 'darwin') return `${cpu}-apple-darwin`
  if (platform === 'linux') {
    const musl = existsSync('/lib/ld-musl-x86_64.so.1') || existsSync('/lib/ld-musl-aarch64.so.1')
    return `${cpu}-unknown-linux-${musl ? 'musl' : 'gnu'}`
  }
  return ''
}

function assertAllowedAiUrl(raw) {
  const parsed = new URL(raw)
  const local = ['127.0.0.1', 'localhost', '::1', '[::1]'].includes(parsed.hostname.toLowerCase())
  if (parsed.protocol !== 'https:' && !(parsed.protocol === 'http:' && local)) {
    throw new Error(`refusing non-HTTPS AI runtime URL: ${raw}`)
  }
  return parsed.href
}

async function ensureAiBinary(env = process.env) {
  const bin = installedAiBinary(env)
  if (existsSync(bin)) return bin
  if (env.GIZ_AI_BIN) {
    throw new Error(`GIZ_AI_BIN points to a missing file: ${bin}`)
  }
  const site = (env.GIZ_AI_SITE || SITE).replace(/\/+$/, '')
  const catalogUrl = assertAllowedAiUrl(`${site}/ai/releases`)
  const target = aiTarget()
  if (!target) {
    throw new Error(`unsupported platform for giz-ai runtime: ${process.platform}/${process.arch} (see ${SITE}/qwen4)`)
  }
  const resp = await fetch(catalogUrl, { signal: AbortSignal.timeout(30_000) })
  if (!resp.ok) {
    throw new Error(`cannot read AI runtime catalog: HTTP ${resp.status} from ${catalogUrl}`)
  }
  const entries = await resp.json()
  if (!Array.isArray(entries)) throw new Error('AI runtime catalog is not a JSON array')
  let entry = entries.find((item) => item && item.target === target && /^[0-9a-f]{64}$/.test(String(item.sha256 || '')))
  if (!entry && target === 'aarch64-apple-darwin') {
    entry = entries.find((item) => item && item.target === 'x86_64-apple-darwin' && /^[0-9a-f]{64}$/.test(String(item.sha256 || '')))
  }
  if (!entry) {
    const available = entries.map((item) => `${item?.target} (${item?.version})`).join(', ')
    throw new Error(`no giz-ai binary published for ${target} yet (available: ${available || 'none'}; see ${SITE}/qwen4)`)
  }
  const digest = String(entry.sha256).toLowerCase()
  const binUrl = assertAllowedAiUrl(`${site}/ai/bin/${digest}`)
  process.stderr.write(`Downloading giz-ai ${entry.version} (${entry.target}, binary-only runtime)...\n`)
  const dl = await fetch(binUrl, { signal: AbortSignal.timeout(10 * 60_000) })
  if (!dl.ok) throw new Error(`cannot download giz-ai binary: HTTP ${dl.status} from ${binUrl}`)
  const data = Buffer.from(await dl.arrayBuffer())
  const actual = createHash('sha256').update(data).digest('hex')
  if (actual !== digest) {
    throw new Error(`giz-ai binary SHA-256 mismatch: expected ${digest}, got ${actual}`)
  }
  const dir = path.dirname(bin)
  mkdirSync(dir, { recursive: true })
  const tmp = `${bin}.tmp-${process.pid}-${Date.now()}`
  try {
    writeFileSync(tmp, data)
    if (!windows) chmodSync(tmp, 0o755)
    renameSync(tmp, bin)
  } catch (error) {
    try { rmSync(tmp, { force: true }) } catch {}
    throw error
  }
  const mb = Math.round(data.length / (1024 * 1024))
  process.stderr.write(`Installed giz-ai ${entry.version} (${mb} MB, SHA-256 verified) to ${bin}\n`)
  return bin
}

export async function runAiRuntime(args, env = process.env) {
  const bin = await ensureAiBinary(env)
  const ran = spawnSync(bin, args, { stdio: 'inherit', env })
  if (ran.error) throw new Error(`cannot run ${bin}: ${ran.error.message}`)
  if (ran.signal) process.kill(process.pid, ran.signal)
  process.exitCode = ran.status ?? 1
}
