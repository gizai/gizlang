// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { test } from 'node:test'
import { promisify } from 'node:util'
import { execFile } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { checkForUpdate, compareVersions, explicitUpdate, installSource, maybeNotify, readUpdateCache, stableVersion, startBackgroundCheck, UPDATE_INTERVAL, UPDATE_URL } from '../../../tools/cli/npm/cli/update.mjs'

async function tempFile(t) {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'giz-update-test-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  return path.join(dir, 'cache.json')
}

function response(version, ok = true) { return { ok, status: ok ? 200 : 503, json: async () => ({ version }) } }

test('semantic versions compare stable releases and prereleases correctly', () => {
  assert.equal(compareVersions('1.2.3', '1.2.4'), -1)
  assert.equal(compareVersions('1.2.4', '1.2.4'), 0)
  assert.equal(compareVersions('1.2.5', '1.2.4'), 1)
  assert.equal(compareVersions('1.2.3-rc.2', '1.2.3-rc.10'), -1)
  assert.equal(compareVersions('999999999999999999999.0.0', '1000000000000000000000.0.0'), -1)
  assert.equal(compareVersions('1.2.3-rc.1', '1.2.3'), -1)
  assert.equal(compareVersions('1.2.3', '1.2.3-rc.1'), 1)
  assert.equal(stableVersion('1.2.3-canary.1').prerelease[0], 'canary')
})

test('cache is fresh for 24h; stale or corrupt cache is refreshed', async (t) => {
  const file = await tempFile(t)
  let calls = 0
  const fetcher = async (url) => { calls += 1; assert.equal(url, UPDATE_URL); return response('2.0.0') }
  assert.deepEqual(await checkForUpdate({ file, fetcher, now: () => 100_000 }), { checkedAt: 100_000, latest: '2.0.0' })
  assert.deepEqual(await checkForUpdate({ file, fetcher, now: () => 100_000 + UPDATE_INTERVAL - 1 }), { checkedAt: 100_000, latest: '2.0.0' })
  assert.equal(calls, 1)
  await checkForUpdate({ file, fetcher, now: () => 100_000 + UPDATE_INTERVAL })
  assert.equal(calls, 2)
  await writeFile(file, '{corrupt')
  assert.equal(await readUpdateCache(file), undefined)
  await checkForUpdate({ file, fetcher, now: () => 999_999 })
  assert.equal(calls, 3)
  assert.deepEqual(JSON.parse(await readFile(file, 'utf8')), { checkedAt: 999_999, latest: '2.0.0' })
})

test('network failure is non-fatal and leaves stale cache eligible for a retry', async (t) => {
  const file = await tempFile(t)
  await writeFile(file, JSON.stringify({ checkedAt: 1, latest: '1.2.3' }))
  const result = await checkForUpdate({ file, now: () => 50_000_000, fetcher: async () => { throw new Error('offline') } })
  assert.deepEqual(result, { checkedAt: 1, latest: '1.2.3' })
  assert.deepEqual(await readUpdateCache(file), result)
})

test('concurrent checks do not duplicate network work and cache writes are complete JSON', async (t) => {
  const file = await tempFile(t)
  let calls = 0
  const fetcher = async () => { calls += 1; await new Promise((resolve) => setTimeout(resolve, 40)); return response('3.0.0') }
  const results = await Promise.all([1, 2, 3].map(() => checkForUpdate({ file, fetcher, now: () => 7_000_000 })))
  assert.equal(calls, 1)
  assert.equal(results.filter(Boolean).length, 1)
  assert.deepEqual(JSON.parse(await readFile(file, 'utf8')), { checkedAt: 7_000_000, latest: '3.0.0' })
})

test('only an interactive terminal gets cached update notice; other modes stay silent', async (t) => {
  const file = await tempFile(t)
  await writeFile(file, JSON.stringify({ checkedAt: Date.now(), latest: '2.0.0' }))
  const invoke = async ({ source = { type: 'npm', command: 'npm install -g @gizai/cli' }, env = {}, stdoutTty = true, stderrTty = true } = {}) => {
    let text = ''
    let checks = 0
    await maybeNotify({ version: '1.0.0', source, env, stdout: { isTTY: stdoutTty }, stderr: { isTTY: stderrTty, write: (value) => { text += value } }, cacheFile: file, spawnCheck: () => { checks += 1 } })
    return { text, checks }
  }
  const visible = await invoke()
  assert.equal(visible.text, '@gizai/cli 2.0.0 is out (this is 1.0.0): giz upgrade\n')
  for (const settings of [{ stderrTty: false }, { stdoutTty: false }, { env: { CI: 'true' } }, { env: { GIZ_NO_UPDATE_CHECK: '1' } }, { env: { GIZ_JSON: '1' } }, { source: { type: 'source' } }]) {
    assert.equal((await invoke(settings)).text, '')
  }
})

test('background network work is detached from the command path and cache check is throttled', async (t) => {
  const file = await tempFile(t)
  let called = false
  const pending = new Promise(() => {})
  await maybeNotify({ version: '1.0.0', source: { type: 'npm', command: 'npm install -g @gizai/cli' },
    stdout: { isTTY: true }, stderr: { isTTY: false, write() {} }, cacheFile: file,
    spawnCheck: () => { called = true; return pending } })
  assert.equal(called, true)
  await writeFile(file, JSON.stringify({ checkedAt: Date.now(), latest: '1.0.0' }))
  called = false
  await maybeNotify({ version: '1.0.0', source: { type: 'npm' }, stdout: { isTTY: true }, stderr: { isTTY: false, write() {} }, cacheFile: file, spawnCheck: () => { called = true } })
  assert.equal(called, false)
})

test('background check spawns detached without attaching to command stdio', () => {
  let childOptions
  const result = startBackgroundCheck({ file: '/tmp/cache.json', spawnProcess: (_node, _args, options) => { childOptions = options; return { unref() { childOptions.unrefCalled = true } } } })
  assert.equal(result, true)
  assert.equal(childOptions.detached, true)
  assert.deepEqual(childOptions.stdio, 'ignore')
  assert.equal(childOptions.unrefCalled, true)
})

test('install source distinguishes source, npm and manager-owned paths', () => {
  assert.deepEqual(installSource('/src/gizlang/tools/cli/npm'), { type: 'source' })
  assert.equal(installSource('/usr/lib/node_modules/@gizai/cli').type, 'npm')
  assert.equal(installSource('/home/test/.local/share/pnpm/global/5/node_modules/@gizai/cli').type, 'pnpm')
  assert.equal(installSource('/home/test/.bun/install/global/node_modules/@gizai/cli').type, 'bun')
  assert.equal(installSource('/home/test/.yarn/global/node_modules/@gizai/cli').type, 'yarn')
  // giz uninstall prints the owning manager's removal.
  assert.equal(installSource('/usr/lib/node_modules/@gizai/cli').remove, 'npm uninstall -g @gizai/cli')
  assert.equal(installSource('/home/test/.local/share/pnpm/global/5/node_modules/@gizai/cli').remove, 'pnpm remove -g @gizai/cli')
})

test('explicit update uses the detected package manager and leaves source builds alone', async () => {
  let invocation
  const result = await explicitUpdate({ version: '1.0.0', source: { type: 'npm', executable: 'npm', args: ['install', '-g', '@gizai/cli'], command: 'npm install -g @gizai/cli' }, fetcher: async () => response('2.0.0'), run: (...args) => { invocation = args; return { status: 0 } } })
  assert.equal(result.updated, true)
  assert.equal(invocation[0], 'npm')
  assert.deepEqual(invocation[1], ['install', '-g', '@gizai/cli'])
  let managedRun
  const managed = await explicitUpdate({ version: '1.0.0', source: { type: 'pnpm', executable: 'pnpm', args: ['add', '-g', '@gizai/cli'], command: 'pnpm add -g @gizai/cli' }, fetcher: async () => response('2.0.0'), run: (...args) => { managedRun = args; return { status: 0 } } })
  // pnpm, yarn and bun installs are updated by their own manager, as npm ones are.
  assert.equal(managed.updated, true)
  assert.deepEqual(managedRun.slice(0, 2), ['pnpm', ['add', '-g', '@gizai/cli']])
  await assert.rejects(explicitUpdate({ version: '1.0.0', source: { type: 'source' }, fetcher: async () => response('2.0.0'), run: () => ({ status: 0 }) }), /source checkout/)
  const current = await explicitUpdate({ version: '2.0.0', source: { type: 'npm' }, fetcher: async () => response('2.0.0'), run: () => { throw new Error('must not run') } })
  assert.equal(current.updated, false)
})


test('an invalid installed version cannot start a package install', async () => {
  await assert.rejects(explicitUpdate({ version: 'invalid', source: { type: 'npm' },
    fetcher: async () => response('2.0.0'), run: () => { throw new Error('install must not start') }
  }), /installed CLI version is invalid/)
})


test('CLI --help lists upgrade, not update, and the version command completes locally', async () => {
  const cli = fileURLToPath(new URL('../../../tools/cli/npm/cli/giz.mjs', import.meta.url))
  const exec = promisify(execFile)
  const home = await mkdtemp(path.join(os.tmpdir(), 'giz-update-cli-'))
  // From HOME, outside any checkout: inside one, giz runs the checkout's gizlang (checkoutToolchain), which a fresh HOME builds.
  try {
    const env = { ...process.env, HOME: home, XDG_CACHE_HOME: path.join(home, 'cache'), GIZ_CONFIG: path.join(home, 'credentials.json'), GIZ_URL: 'http://127.0.0.1:1', GIZ_NO_UPDATE_CHECK: '1' }
    const overview = await exec(process.execPath, [cli, '--help'], { env, cwd: home, timeout: 3000 })
    assert.doesNotMatch(overview.stdout, /giz update/)
    const helpText = await exec(process.execPath, [cli, 'upgrade', '--help'], { env, cwd: home, timeout: 3000 })
    assert.match(helpText.stdout, /giz upgrade/)
    const promptStart = Date.now()
    await exec(process.execPath, [cli, '--version'], { env, cwd: home, timeout: 3000 })
    assert.ok(Date.now() - promptStart < 2500, 'version command is available without network')
  } finally { await rm(home, { recursive: true, force: true }) }
})
