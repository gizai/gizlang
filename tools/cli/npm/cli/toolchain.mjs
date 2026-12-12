// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

import { spawnSync } from 'node:child_process'
import { createHash, createPublicKey, verify as cryptoVerify } from 'node:crypto'
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

// The Gizlang toolchain (giz: serve, llm, init, run, build, test, deploy, auth, chat, drive, mcp, …) is a native program
// per OS. This package carries none of it: the first command installs it by gizstack.com's own install script for
// this OS after verifying its checksum (and Ed25519 signature when trusted keys are configured). Later runs execute
// the installed program at once.
// GIZ_TOOLCHAIN names another gizlang program instead. Inside a Gizlang checkout, giz runs that checkout's toolchain,
// bin/gizlang, and installs nothing.
const SITE = 'https://gizstack.com'
export const INSTALL_SENTINEL = '.giz-install'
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

/** The toolchain's program: GIZ_TOOLCHAIN when it is set, else the toolchain of the checkout around the current folder
 * (checkoutToolchain), else the installed launcher, ~/.giz/bin/giz. */
function programFile(env = process.env) {
  return env.GIZ_TOOLCHAIN || checkoutToolchain() || path.join(toolchainRoot(env), 'bin', windows ? 'giz.exe' : 'giz')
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

/** Runs the toolchain with ARGS, after installing it when it is missing. It names itself `giz` in its help and messages
 * (GIZ_COMMAND), and GIZ_SKILLS names the skills of this package, which `giz skill install` gives to the AI agents. */
export async function run(args) {
  const removal = 'To remove @gizai/cli itself, run: npm uninstall -g @gizai/cli'
  let file = programFile()
  if (!existsSync(file)) {
    // Nothing to remove is no reason to install.
    if (args[0] === 'uninstall') {
      console.log(`The Gizlang toolchain is not installed (${toolchainRoot()}).\n${removal}`)
      return
    }
    if (process.env.GIZ_TOOLCHAIN || !await install(toolchainRoot()) || !existsSync(file = programFile())) {
      process.stderr.write(`The Gizlang toolchain is not installed, so giz ${args[0] || ''} cannot run here. Supported platforms: ${SITE}/download\n`)
      process.exitCode = 1
      return
    }
  }
  const env = { ...process.env, GIZ_COMMAND: 'giz', GIZ_SKILLS: fileURLToPath(new URL('../skills', import.meta.url)) }
  const ran = spawnSync(file, args, { stdio: 'inherit', env })
  if (ran.error) throw new Error(`cannot run ${file}: ${ran.error.message}`)
  if (ran.signal) process.kill(process.pid, ran.signal)
  process.exitCode = ran.status ?? 1
  // The toolchain removed its own folder; this package is npm's to remove.
  if (args[0] === 'uninstall' && ran.status === 0 && !existsSync(file)) console.log(removal)
}
