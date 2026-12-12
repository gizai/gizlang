// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

import { randomBytes } from 'node:crypto'
import { mkdir, open, readFile, rename, stat, unlink, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { spawn, spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

export const UPDATE_INTERVAL = 24 * 60 * 60 * 1000
export const UPDATE_URL = 'https://registry.npmjs.org/@gizai%2fcli/latest'
export const UPDATE_COMMAND = 'npm install -g @gizai/cli'
const packageRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const cachePath = path.join(process.env.XDG_CACHE_HOME || path.join(os.homedir(), '.cache'), 'giz', 'cli-update.json')

export function installSource(root = packageRoot) {
  const resolved = path.resolve(root)
  const parts = resolved.split(path.sep)
  const nodeModules = parts.lastIndexOf('node_modules')
  if (nodeModules < 0) return { type: 'source' }
  const normalized = resolved.toLowerCase()
  if (normalized.includes(`${path.sep}.pnpm${path.sep}`) || /[\\/]pnpm[\\/]global[\\/]/.test(normalized)) return { type: 'pnpm', executable: 'pnpm', args: ['add', '-g', '@gizai/cli'], command: 'pnpm add -g @gizai/cli', remove: 'pnpm remove -g @gizai/cli' }
  if (normalized.includes(`${path.sep}.bun${path.sep}`)) return { type: 'bun', executable: 'bun', args: ['add', '-g', '@gizai/cli'], command: 'bun add -g @gizai/cli', remove: 'bun remove -g @gizai/cli' }
  if (normalized.includes(`${path.sep}.yarn${path.sep}`) || normalized.includes(`${path.sep}yarn${path.sep}global${path.sep}`)) return { type: 'yarn', executable: 'yarn', args: ['global', 'add', '@gizai/cli'], command: 'yarn global add @gizai/cli', remove: 'yarn global remove @gizai/cli' }
  return { type: 'npm', executable: 'npm', args: ['install', '-g', '@gizai/cli'], command: UPDATE_COMMAND, remove: 'npm uninstall -g @gizai/cli' }
}

export function stableVersion(value) {
  const match = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/.exec(String(value || ''))
  if (!match) return undefined
  const prerelease = match[4]?.split('.')
  if (prerelease?.some((part) => !part || (/^\d+$/.test(part) && part.length > 1 && part.startsWith('0')))) return undefined
  return { major: match[1], minor: match[2], patch: match[3], prerelease }
}

export function compareVersions(left, right) {
  const a = stableVersion(left)
  const b = stableVersion(right)
  if (!a || !b) return undefined
  for (const key of ['major', 'minor', 'patch']) {
    if (a[key] === b[key]) continue
    return a[key].length === b[key].length ? (a[key] < b[key] ? -1 : 1) : (a[key].length < b[key].length ? -1 : 1)
  }
  if (!a.prerelease && !b.prerelease) return 0
  if (!a.prerelease) return 1
  if (!b.prerelease) return -1
  for (let index = 0; index < Math.max(a.prerelease.length, b.prerelease.length); index += 1) {
    if (a.prerelease[index] === undefined) return -1
    if (b.prerelease[index] === undefined) return 1
    if (a.prerelease[index] === b.prerelease[index]) continue
    const an = /^\d+$/.test(a.prerelease[index])
    const bn = /^\d+$/.test(b.prerelease[index])
    if (an && bn) {
      const left = a.prerelease[index]
      const right = b.prerelease[index]
      return left.length === right.length ? (left < right ? -1 : 1) : (left.length < right.length ? -1 : 1)
    }
    if (an !== bn) return an ? -1 : 1
    return a.prerelease[index] < b.prerelease[index] ? -1 : 1
  }
  return 0
}

export async function readUpdateCache(file = cachePath) {
  try {
    const cache = JSON.parse(await readFile(file, 'utf8'))
    if (!Number.isFinite(cache.checkedAt) || typeof cache.latest !== 'string' || !stableVersion(cache.latest)) return undefined
    return cache
  } catch { return undefined }
}

async function atomicCache(file, value) {
  await mkdir(path.dirname(file), { recursive: true, mode: 0o700 })
  const temporary = `${file}.${process.pid}.${randomBytes(6).toString('hex')}.tmp`
  try {
    await writeFile(temporary, `${JSON.stringify(value)}\n`, { mode: 0o600, flag: 'wx' })
    await rename(temporary, file)
  } finally { await unlink(temporary).catch(() => {}) }
}

export async function latestStableVersion(fetcher = fetch, url = UPDATE_URL) {
  const response = await fetcher(url, { signal: AbortSignal.timeout(5000), headers: { accept: 'application/json', 'npm-command': 'view' } })
  if (!response.ok) throw new Error(`Registry HTTP ${response.status}`)
  const version = (await response.json()).version
  const parsed = stableVersion(version)
  if (!parsed || parsed.prerelease) throw new Error('Registry returned no stable version')
  return version
}

export async function checkForUpdate({ file = cachePath, fetcher = fetch, now = Date.now, url = UPDATE_URL } = {}) {
  const lockFile = `${file}.lock`
  let createdLock = false
  try { await mkdir(path.dirname(file), { recursive: true, mode: 0o700 }) } catch { return undefined }
  let lockHandle
  try { lockHandle = await open(lockFile, 'wx', 0o600); createdLock = true }
  catch (error) {
    if (error.code === 'EEXIST') {
      try { if (now() - (await stat(lockFile)).mtimeMs > 5 * 60_000) { await unlink(lockFile); return await checkForUpdate({ file, fetcher, now, url }) } } catch {}
    }
    return undefined
  }
  try {
    const cached = await readUpdateCache(file)
    if (cached && now() - cached.checkedAt < UPDATE_INTERVAL) return cached
    let latest
    try {
      latest = await latestStableVersion(fetcher, url)
    } catch { return cached }
    if (!latest) return undefined
    const result = { checkedAt: now(), latest }
    await atomicCache(file, result)
    return result
  } finally {
    await lockHandle.close().catch(() => {})
    if (createdLock) await unlink(lockFile).catch(() => {})
  }
}

export async function explicitUpdate({ version, source = installSource(), fetcher = fetch, run = spawnSync }) {
  if (source.type === 'source') throw new Error('This Giz CLI is running from a source checkout; update it with your source control workflow.')
  const latest = await latestStableVersion(fetcher)
  const comparison = compareVersions(latest, version)
  if (comparison === undefined) throw new Error('The installed CLI version is invalid; update it with your package manager.')
  if (comparison <= 0) return { latest, updated: false, message: `@gizai/cli ${version} is installed and current.` }
  // The manager that installed the package updates it: npm, pnpm, yarn or bun. On Windows each is a .cmd file, which
  // Node starts only through a shell (without one: ENOENT, or EINVAL since Node 20.12), as one command line of fixed
  // words: arguments beside shell: true are deprecated (DEP0190, Node 24).
  const result = process.platform === 'win32'
    ? run(source.command, [], { encoding: 'utf8', stdio: 'inherit', shell: true })
    : run(source.executable, source.args, { encoding: 'utf8', stdio: 'inherit' })
  if (result.error || result.status !== 0) throw new Error(`${source.executable} update failed (${result.error?.code || result.signal || result.status}). Run: ${source.command}`)
  return { latest, updated: true, message: `✓ Upgraded @gizai/cli ${version} -> ${latest}.` }
}

export function startBackgroundCheck({ file = cachePath, fetcherUrl = UPDATE_URL, entry = path.join(path.dirname(fileURLToPath(import.meta.url)), 'giz.mjs'), spawnProcess = spawn } = {}) {
  try {
    const child = spawnProcess(process.execPath, [entry, '__update-check', '--cache', file, '--registry', fetcherUrl], {
      detached: true, stdio: 'ignore', env: { ...process.env, GIZ_UPDATE_CHECK_BACKGROUND: '1' }
    })
    child.on?.('error', () => {})
    child.unref()
    return true
  } catch { return false }
}

export async function maybeNotify({ version, source = installSource(), mode = 'notify', env = process.env,
  stderr = process.stderr, stdout = process.stdout, cacheFile = cachePath, now = Date.now,
  spawnCheck = startBackgroundCheck } = {}) {
  if (source.type === 'source' || mode === 'off' || env.GIZ_NO_UPDATE_CHECK === '1') return
  const cache = await readUpdateCache(cacheFile)
  if (!cache || cache.checkedAt <= 0 || now() - cache.checkedAt >= UPDATE_INTERVAL) spawnCheck({ file: cacheFile })
  if (env.CI || !stderr.isTTY || stdout.isTTY !== true || env.GIZ_JSON === '1') return
  if (cache && compareVersions(cache.latest, version) > 0) {
    stderr.write(`@gizai/cli ${cache.latest} is out (this is ${version}): giz upgrade\n`)
  }
}
