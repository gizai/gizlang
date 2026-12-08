// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { mkdtemp, readFile, rm, writeFile, symlink, rename } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const exec = promisify(execFile)
const cli = process.env.GIZ_TEST_CLI || fileURLToPath(new URL('../../../tools/cli/npm/cli/giz.mjs', import.meta.url))

test('(CLI-PREINSTALL) terminal: status, Drive and models work without login; saved user login wins', async t => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'giz-cli-computer-'))
  const config = path.join(dir, 'credentials.json')
  const socketPath = path.join(dir, 'identity.sock')
  let exchanges = 0
  const requests = []
  const api = createServer(async (req, res) => {
    let body = ''; for await (const chunk of req) body += chunk
    requests.push({ path: req.url, auth: req.headers.authorization, body })
    res.setHeader('content-type', 'application/json')
    const user = req.headers.authorization === 'Bearer user-login'
    if (req.headers.authorization !== 'Bearer computer-access' && !user) { res.writeHead(401).end('{}'); return }
    if (req.url === '/api/external/me') {
      res.end(JSON.stringify({ id: 'owner', email: 'owner@example.invalid',
        ...(user ? {} : { identity: { type: 'computer', computerId: 'computer-a' } }) }))
    } else if (req.url === '/api/tools/drive.list') res.end(JSON.stringify({ entries: [{ name: 'welcome.txt' }] }))
    else if (req.url === '/api/tools/model.list') res.end(JSON.stringify({ models: [{ id: 'test-model', type: 'text', label: 'Test model' }] }))
    else { res.writeHead(404).end('{}') }
  })
  api.listen(0, '127.0.0.1'); await once(api, 'listening')
  const baseUrl = `http://127.0.0.1:${api.address().port}`
  let blocked = false
  const socket = createServer((_req, res) => {
    exchanges++
    res.setHeader('content-type', 'application/json')
    if (blocked) { res.writeHead(403).end(JSON.stringify({ error_description: 'Computer identity is blocked.' })); return }
    res.end(JSON.stringify({ access_token: 'computer-access', token_type: 'Bearer', expires_in: 900, baseUrl }))
  })
  socket.listen(socketPath); await once(socket, 'listening')
  t.after(async () => {
    for (const server of [api, socket]) { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)) }
    await rm(dir, { recursive: true, force: true })
  })
  // Redirect only the fixed production path in this subprocess; the product has no socket override.
  const preload = path.join(dir, 'socket-fixture.mjs')
  await writeFile(preload, `import http from 'node:http'; import fs from 'node:fs/promises'; import { syncBuiltinESMExports } from 'node:module';
const original = http.request; http.request = function(options, ...rest) {
  if (options?.socketPath === '/opt/giz/identity/identity.sock') options = { ...options, socketPath: ${JSON.stringify(socketPath)} };
  if (options?.socketPath === '/run/giz/identity.sock') options = { ...options, socketPath: ${JSON.stringify(path.join(dir, 'legacy.sock'))} };
  return original.call(this, options, ...rest);
}; const originalLstat = fs.lstat; fs.lstat = function(value, ...rest) {
  if (value === '/run/giz/identity.sock') value = ${JSON.stringify(path.join(dir, 'legacy.sock'))};
  return originalLstat(value === '/opt/giz/identity/identity.sock' ? ${JSON.stringify(socketPath)} : value, ...rest);
}; const originalReadFile = fs.readFile; fs.readFile = function(value, ...rest) {
  if (value instanceof URL && value.pathname.endsWith('/REVISION') && process.env.GIZ_TEST_MANAGED === '1') return Promise.resolve('test-region-release');
  return originalReadFile(value, ...rest);
}; syncBuiltinESMExports();\n`)
  const env = { ...process.env, GIZ_CONFIG: config, GIZ_URL: '', GIZ_TOKEN: '', GIZ_IDENTITY_SOCKET: path.join(dir, 'foreign.sock') }
  const run = (...args) => exec(process.execPath, ['--import', preload, cli, ...args], { env, timeout: 10_000 })
  const status = await run('auth', 'status')
  assert.equal(status.stdout.trim(), 'Signed in as a Computer identity (owner owner@example.invalid)')
  assert.equal(exchanges, 1, 'the in-process cached access token is reused')
  assert.match((await run('drive', 'ls')).stdout, /welcome.txt/)
  assert.match((await run('model', 'list')).stdout, /test-model/)
  assert.equal(exchanges, 3)
  await assert.rejects(readFile(config), { code: 'ENOENT' }, 'computer credentials never reach disk')
  await writeFile(config, JSON.stringify({ baseUrl, access_token: 'user-login', expires_at: Date.now() + 3600_000 }), { mode: 0o600 })
  assert.doesNotMatch((await run('auth', 'status')).stdout, /Computer identity/)
  assert.equal(exchanges, 3, 'the socket is never contacted when a user login exists')
  assert.equal(requests.at(-1).auth, 'Bearer user-login')
  await rm(config)
  // A new overlay must still authenticate against a gateway with the old mount for this release.
  await rename(socketPath, path.join(dir, 'legacy.sock'))
  assert.match((await run('auth', 'status')).stdout, /Signed in as a Computer identity/)
  await rename(path.join(dir, 'legacy.sock'), socketPath)
  blocked = true
  await assert.rejects(run('auth', 'status'), error => /blocked/.test(error.stderr) && /owner or an organization admin/.test(error.stderr))
  await new Promise(resolve => socket.close(resolve))
  await symlink('gateway-is-stopped.sock', socketPath)
  await assert.rejects(run('auth', 'status'), error => /Cannot reach the Computer identity service/.test(error.stderr) && /Try again/.test(error.stderr))
  await rm(socketPath)
  await assert.rejects(exec(process.execPath, ['--import', preload, cli, 'auth', 'status'], {
    env: { ...env, GIZ_TEST_MANAGED: '1' }, timeout: 10_000
  }), error => /Cannot verify the Computer identity/.test(error.stderr) && /Computer is running/.test(error.stderr))
  assert.match((await exec(process.execPath, ['--import', preload, cli, '--version'], {
    env: { ...env, GIZ_TEST_MANAGED: '1' }, timeout: 10_000
  })).stdout, /region test-region-release/)
})

test('(CLI-PREINSTALL) socket resolution prefers the boot-safe mount and never hides its lookup errors', async t => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'giz-cli-path-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  const moduleUrl = new URL('../../../tools/cli/npm/cli/computer-identity.mjs', import.meta.url).href
  const preload = path.join(dir, 'lookup.mjs')
  await writeFile(preload, `import fs from 'node:fs/promises'; import { syncBuiltinESMExports } from 'node:module';
fs.lstat = async value => {
  if (value !== '/opt/giz/identity/identity.sock') throw new Error('unexpected lookup');
  if (process.env.LOOKUP_CODE) throw Object.assign(new Error('lookup failed'), { code: process.env.LOOKUP_CODE });
  return {};
}; syncBuiltinESMExports();`)
  const run = code => exec(process.execPath, ['--import', preload, '--input-type=module', '-e',
    `import { resolveIdentitySocket } from ${JSON.stringify(moduleUrl)}; console.log(await resolveIdentitySocket());`],
    { env: { ...process.env, LOOKUP_CODE: code }, timeout: 10_000 })
  assert.equal((await run('')).stdout.trim(), '/opt/giz/identity/identity.sock')
  assert.equal((await run('ENOENT')).stdout.trim(), '/run/giz/identity.sock')
  await assert.rejects(run('EACCES'), error => /lookup failed/.test(error.stderr))
})
