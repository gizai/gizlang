// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { execFile, spawn } from 'node:child_process'
import { once } from 'node:events'
import { existsSync } from 'node:fs'
import { chmod, mkdir, mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import os from 'node:os'
import path from 'node:path'
import { test } from 'node:test'
import { promisify } from 'node:util'
import { createRequire } from 'node:module'
import { fileURLToPath, pathToFileURL } from 'node:url'
const npmRequire = createRequire(new URL('../../../tools/cli/npm/package.json', import.meta.url))
const fromNpm = spec => import(pathToFileURL(npmRequire.resolve(spec)).href)
const { Client } = await fromNpm('@modelcontextprotocol/sdk/client/index.js')
const { StdioClientTransport } = await fromNpm('@modelcontextprotocol/sdk/client/stdio.js')
const { Server } = await fromNpm('@modelcontextprotocol/sdk/server/index.js')
const { StreamableHTTPServerTransport } = await fromNpm('@modelcontextprotocol/sdk/server/streamableHttp.js')
const { CallToolRequestSchema, ListToolsRequestSchema } = await fromNpm('@modelcontextprotocol/sdk/types.js')

const cli = process.env.GIZ_TEST_CLI || fileURLToPath(new URL('../../../tools/cli/npm/cli/giz.mjs', import.meta.url))
// Outside this checkout: inside one, giz runs the checkout's toolchain (checkoutToolchain), not the one under test.
process.chdir(os.tmpdir())
delete process.env.GIZ_TOOLCHAIN
const exec = promisify(execFile)

async function fixture(t) {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'giz-cli-test-'))
  const config = path.join(directory, 'credentials.json')
  const requests = []
  const tokens = []
  const routes = new Map()
  const server = createServer(async (request, response) => {
    let body = ''
    for await (const chunk of request) body += chunk
    requests.push({ path: request.url, authorization: request.headers.authorization, organization: request.headers['x-giz-organization'], body })
    const json = (value, status = 200) => response.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(value))
    const route = request.url.split('?')[0]
    if (routes.has(route)) return await routes.get(route)({ request, response, body, json })
    if (request.url.startsWith('/.well-known/')) return json({
      device_authorization_endpoint: `${baseUrl}/oauth/device/authorize`, authorization_endpoint: `${baseUrl}/oauth/authorize`, token_endpoint: `${baseUrl}/oauth/token`, revocation_endpoint: `${baseUrl}/oauth/revoke`
    })
    if (request.url.startsWith('/v1/messages')) return json({
      id: 'msg_fixture', type: 'message', role: 'assistant', model: 'claude-sonnet-4-6',
      content: [{ type: 'text', text: 'ok' }], stop_reason: 'end_turn', stop_sequence: null,
      usage: { input_tokens: 1, output_tokens: 1 }
    })
    if (request.url === '/oauth/token') {
      tokens.push(new URLSearchParams(body))
      return json({ access_token: 'fresh', refresh_token: 'rotated', expires_in: 3600, scope: 'giz.read giz.inference' })
    }
    if (request.url === '/oauth/revoke') return json({})
    if (request.headers.authorization !== 'Bearer fresh') return json({ message: 'Expired token.' }, 401)
    if (request.url === '/api/external/me') return json({ id: 'test-user', scopes: ['giz.read', 'giz.inference'] })
    if (request.url === '/api/tools/model.run') return json({ message: 'Scope giz.inference is required.' }, 403)
    if (request.url === '/api/storage/media') return json({ url: '/media/test.png', path: 'test.png' })
    if (request.url === '/api/tools/computer.exec') return json({ stdout: 'ok', stderr: '', exitCode: 0 })
    if (request.url !== '/api/mcp') return json({ message: 'Unknown route.' }, 404)
    const mcp = new Server({ name: 'fixture', version: '1.0.0' }, { capabilities: { tools: {} } })
    mcp.setRequestHandler(ListToolsRequestSchema, async () => ({ tools: [
      { name: 'read', description: 'Read a value', inputSchema: { type: 'object', properties: {} } }
    ] }))
    mcp.setRequestHandler(CallToolRequestSchema, async ({ params }) => ({
      content: [{ type: 'text', text: 'Read completed.' }], structuredContent: { value: params.arguments }, isError: false
    }))
    const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true })
    await mcp.connect(transport)
    try { await transport.handleRequest(request, response, body ? JSON.parse(body) : undefined) }
    finally { await mcp.close() }
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const baseUrl = `http://127.0.0.1:${server.address().port}`
  const env = { ...process.env, GIZ_CONFIG: config, GIZ_URL: baseUrl, GIZ_TOKEN: '' }
  t.after(async () => { server.closeAllConnections(); server.close(); await rm(directory, { recursive: true, force: true }) })
  const save = (data) => writeFile(config, JSON.stringify({ baseUrl, access_token: 'fresh', expires_at: Date.now() + 3600_000, ...data }), { mode: 0o600 })
  await save({})
  const run = (...args) => exec(process.execPath, [cli, ...args], { env, timeout: 10_000 })
  return { directory, config, baseUrl, env, requests, tokens, routes, save, run }
}

test('stdio preserves MCP initialization, discovery and structured tool results', { timeout: 15_000 }, async (t) => {
  const f = await fixture(t)
  const transport = new StdioClientTransport({ command: process.execPath, args: [cli, 'mcp', 'serve'], env: f.env, stderr: 'pipe' })
  const client = new Client({ name: 'headless-test', version: '1' })
  t.after(() => client.close())
  await client.connect(transport)
  assert.equal(client.getServerVersion().name, 'fixture')
  assert.equal((await client.listTools()).tools[0].name, 'read')
  assert.deepEqual((await client.callTool({ name: 'read', arguments: { exact: 'value' } })).structuredContent, { value: { exact: 'value' } })
  assert.equal(JSON.parse((await f.run('mcp', 'check', '--json')).stdout).tools[0], 'read')
  assert(f.requests.filter((r) => r.path === '/api/mcp').every((r) => r.authorization === 'Bearer fresh'))
})

test('stdio exits on EOF while an upstream MCP request is pending', { timeout: 10_000 }, async (t) => {
  const f = await fixture(t)
  let received
  const pending = new Promise((resolve) => { received = resolve })
  f.routes.set('/api/mcp', () => { received() })
  const child = spawn(process.execPath, [cli, 'mcp', 'serve'], { env: f.env })
  t.after(() => child.kill())
  const exited = once(child, 'exit')
  child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: {
    protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'eof-test', version: '1' }
  } }) + '\n')
  await pending
  child.stdin.end()
  assert.deepEqual(await exited, [0, null])
})

test('logout serializes with refresh and rejects failed revocation', { timeout: 15_000 }, async (t) => {
  const f = await fixture(t)
  await f.save({ access_token: 'expired', refresh_token: 'original', expires_at: 0 })
  let received, release
  const pending = new Promise((resolve) => { received = resolve })
  const proceed = new Promise((resolve) => { release = resolve })
  f.routes.set('/oauth/token', async ({ json }) => {
    received()
    await proceed
    json({ access_token: 'fresh', refresh_token: 'rotated', expires_in: 3600 })
  })
  const refresh = f.run('auth', 'status', '--json')
  await pending
  const logout = f.run('auth', 'logout', '--json')
  await new Promise((resolve) => setTimeout(resolve, 1000))
  release()
  await Promise.all([refresh, logout])
  assert.equal(new URLSearchParams(f.requests.find((r) => r.path === '/oauth/revoke').body).get('token'), 'rotated')
  await assert.rejects(readFile(f.config), { code: 'ENOENT' })
  await f.save({ refresh_token: 'original' })
  f.routes.set('/oauth/revoke', ({ json }) => json({ error: 'server_error' }, 503))
  const error = await f.run('auth', 'logout', '--json').catch((e) => e)
  assert.equal(error.code, 1)
  assert.equal(JSON.parse(await readFile(f.config)).refresh_token, 'original')
})

test('failed commands and jobs preserve JSON output and return a failing process status', async (t) => {
  const f = await fixture(t)
  f.routes.set('/api/tools/computer.exec', ({ json }) => json({ stdout: '', stderr: 'failed', exitCode: 17 }))
  const command = await f.run('computer', 'exec', '--json', '--', 'false').catch((e) => e)
  assert.equal(command.code, 17)
  assert.equal(JSON.parse(command.stdout).exitCode, 17)
  f.routes.set('/api/tools/job.get', ({ json }) => json({ id: 'job_test', status: 'failed', error: 'failed' }))
  const job = await f.run('job', 'wait', 'job_test', '--json').catch((e) => e)
  assert.equal(job.code, 1)
  assert.equal(JSON.parse(job.stdout).status, 'failed')
})

test('a non-JSON API success is reported as a protocol failure', async (t) => {
  const f = await fixture(t)
  f.routes.set('/api/external/me', ({ response }) => response.end('<html>proxy error</html>'))
  const error = await f.run('auth', 'status', '--json').catch((e) => e)
  assert.equal(error.code, 1)
  assert.equal(error.stdout, '')
  assert.match(JSON.parse(error.stderr).error.message, /JSON/)
})

test('concurrent processes rotate an expired credential once and persist it with mode 0600', { timeout: 15_000 }, async (t) => {
  const f = await fixture(t)
  await f.save({ access_token: 'expired', refresh_token: 'original', expires_at: 0 })
  const results = await Promise.all(Array.from({ length: 4 }, () => f.run('auth', 'status', '--json')))
  assert(results.every((r) => JSON.parse(r.stdout).id === 'test-user'))
  assert.equal(f.tokens.length, 1)
  assert.equal(f.tokens[0].get('refresh_token'), 'original')
  assert.equal(JSON.parse(await readFile(f.config)).refresh_token, 'rotated')
  assert.equal((await stat(f.config)).mode & 0o777, 0o600)
})

test('401 refresh is shared by API and uploads; 403 explains the missing scope without retrying', { timeout: 15_000 }, async (t) => {
  const f = await fixture(t)
  const file = path.join(f.directory, 'test.png')
  await writeFile(file, 'test-content')
  await f.save({ access_token: 'rejected', refresh_token: 'original' })
  assert.equal(JSON.parse((await f.run('upload', file, '--json')).stdout).url, `${f.baseUrl}/media/test.png`)
  assert.equal(f.tokens.length, 1)
  const error = await f.run('model', 'run', 'text-model', '--json').catch((e) => e)
  assert.equal(error.code, 1)
  assert.equal(error.stdout, '')
  const payload = JSON.parse(error.stderr)
  assert.equal(payload.error.status, 403)
  assert.match(payload.error.message, /giz.inference/)
  assert.match(payload.error.hint, /giz auth login/)
  assert.equal(f.tokens.length, 1)
})

test('login binds distinct callback ports, rejects stale state, requests inference, and keeps stdout JSON', { timeout: 15_000 }, async (t) => {
  const f = await fixture(t)
  const start = async (suffix) => {
    const child = spawn(process.execPath, [cli, 'auth', 'login', '--no-open', '--json'], { env: { ...f.env, GIZ_CONFIG: `${f.config}.${suffix}` } })
    t.after(() => child.kill())
    let stdout = ''
    child.stdout.on('data', (chunk) => { stdout += chunk })
    const exited = once(child, 'exit')
    const authorization = await new Promise((resolve) => child.stderr.on('data', (chunk) => {
      const url = String(chunk).match(/http[^\s]+/)
      if (url) resolve(new URL(url[0]))
    }))
    assert(authorization.searchParams.get('scope').split(' ').includes('giz.inference'))
    assert(['openid', 'email'].every((s) => authorization.searchParams.get('scope').split(' ').includes(s)))
    return { authorization, exited, output: () => stdout }
  }
  const logins = await Promise.all([start('a'), start('b')])
  assert.notEqual(...logins.map((l) => l.authorization.searchParams.get('redirect_uri')))
  for (const login of logins) {
    const callback = new URL(login.authorization.searchParams.get('redirect_uri'))
    callback.searchParams.set('state', 'stale')
    callback.searchParams.set('code', 'test-code')
    assert.equal((await fetch(callback)).status, 400)
    callback.searchParams.set('state', login.authorization.searchParams.get('state'))
    assert.equal((await fetch(callback)).status, 200)
    assert.equal((await login.exited)[0], 0)
    assert.equal(JSON.parse(login.output()).id, 'test-user')
    const token = f.tokens.find((params) => params.get('redirect_uri') === login.authorization.searchParams.get('redirect_uri'))
    assert.equal(createHash('sha256').update(token.get('code_verifier')).digest('base64url'), login.authorization.searchParams.get('code_challenge'))
  }
})

test('client registration uses stdio without secrets and preserves concrete client errors in JSON', { timeout: 15_000 }, async (t) => {
  const f = await fixture(t)
  const binary = path.join(f.directory, 'claude')
  await writeFile(binary, `#!${process.execPath}\nconsole.error(JSON.stringify(process.argv.slice(2)))`, { mode: 0o700 })
  f.env.PATH = `${f.directory}${path.delimiter}${process.env.PATH}`
  const added = await f.run('mcp', 'add', 'claude', '--json')
  assert.match(JSON.parse(added.stdout), /stdio/)
  const args = JSON.parse(added.stderr)
  assert.deepEqual(args.slice(0, 10), ['mcp', 'add', '--scope', 'user', '--transport', 'stdio', 'giz', '--env', `GIZ_CONFIG=${f.config}`, '--'])
  assert(args.includes('serve'))
  assert(!args.join(' ').includes('Bearer'))
  await writeFile(binary, `#!${process.execPath}\nconsole.error('MCP server giz already exists in user config');process.exitCode=1`, { mode: 0o700 })
  const error = await f.run('mcp', 'add', 'claude', '--json').catch((e) => e)
  assert.equal(error.stdout, '')
  assert.match(JSON.parse(error.stderr).error.message, /already exists in user config/)
})

test('HTTP client registration displays authorization prompts before waiting for approval', { timeout: 10_000 }, async (t) => {
  const f = await fixture(t)
  await writeFile(path.join(f.directory, 'codex'), `#!${process.execPath}\nconsole.log('Authorize Giz in your browser');process.stdin.once('data', () => process.exit(0));setTimeout(() => process.exit(2), 2000)`, { mode: 0o700 })
  const child = spawn(process.execPath, [cli, 'mcp', 'add', 'codex', '--transport', 'http', '--json'], {
    env: { ...f.env, PATH: `${f.directory}${path.delimiter}${process.env.PATH}` }
  })
  t.after(() => child.kill())
  const exited = once(child, 'exit')
  let stdout = ''
  child.stdout.on('data', (chunk) => { stdout += chunk })
  await new Promise((resolve, reject) => {
    child.stderr.on('data', (chunk) => { if (String(chunk).includes('Authorize Giz')) resolve() })
    child.once('exit', () => reject(new Error('Authorization prompt was hidden until the client exited.')))
  })
  child.stdin.end('approved\n')
  assert.deepEqual(await exited, [0, null])
  assert.match(JSON.parse(stdout), /Giz was added/)
})

test('audio generation forwards speech and sound inputs without inventing prompt or model fields', async (t) => {
  const f = await fixture(t)
  f.routes.set('/api/tools/generateAudio', ({ json }) => json({ id: 'job-audio', status: 'queued' }, 201))
  for (const input of [
    { purpose: 'speech', script: 'Hello', settings: { speed: 1.2 } },
    { purpose: 'sound', prompt: 'Rain', duration: 5 }
  ]) {
    const result = await f.run('generate', 'audio', '--input', JSON.stringify(input), '--json')
    assert.equal(JSON.parse(result.stdout).id, 'job-audio')
    assert.deepEqual(JSON.parse(f.requests.at(-1).body), input)
  }
})

test('computer exec keeps the target separate from argv and forwards the execution deadline', async (t) => {
  const f = await fixture(t)
  await f.run('computer', 'exec', '--json', '--', 'python', '--version')
  assert.deepEqual(JSON.parse(f.requests.at(-1).body), { command: ['python', '--version'] })
  await f.run('computer', 'exec', '--computer', 'ctr_test', '--deadline-ms', '1000', '--json', '--', 'sleep', '10')
  assert.deepEqual(JSON.parse(f.requests.at(-1).body), { command: ['sleep', '10'], computer: 'ctr_test', deadlineMs: 1000 })
})

test('table read and write name the table and pass the rows through unchanged', async (t) => {
  const f = await fixture(t)
  f.routes.set('/api/tools/table.readRows', ({ json }) => json({ rows: [] }))
  f.routes.set('/api/tools/table.writeRows', ({ json }) => json({ created: ['r1'] }))
  await f.run('table', 'read', 'Sales/Customers.view.ts', '--input', '{"limit":5}', '--json')
  assert.deepEqual(JSON.parse(f.requests.at(-1).body), { limit: 5, table: 'Sales/Customers.view.ts' })
  const rows = { create: [{ name: 'Acme' }], update: [{ id: 'r0', status: 'done' }], remove: ['r2'] }
  await f.run('table', 'write', 'Sales/Customers.view.ts', '--input', JSON.stringify(rows), '--computer', 'ctr_test', '--json')
  assert.deepEqual(JSON.parse(f.requests.at(-1).body), { ...rows, table: 'Sales/Customers.view.ts', computer: 'ctr_test' })
})

test('large table input comes from a file or stdin instead of one argument', async (t) => {
  const f = await fixture(t)
  f.routes.set('/api/tools/table.writeRows', ({ json }) => json({ created: ['r1'] }))
  const rows = { create: Array.from({ length: 200 }, (_, index) => ({ name: 'x'.repeat(1000), index })) }
  const file = path.join(f.directory, 'rows.json')
  await writeFile(file, JSON.stringify(rows))
  await f.run('table', 'write', 'issue', '--input', `@${file}`, '--json')
  assert.deepEqual(JSON.parse(f.requests.at(-1).body), { ...rows, table: 'issue' })
  const child = spawn(process.execPath, [cli, 'table', 'write', 'issue', '--input', '-', '--json'], { env: f.env })
  child.stdin.end(JSON.stringify(rows))
  const [code] = await once(child, 'exit')
  assert.equal(code, 0)
  assert.deepEqual(JSON.parse(f.requests.at(-1).body), { ...rows, table: 'issue' })
  await assert.rejects(f.run('table', 'write', 'issue', '--input', '@/missing/rows.json', '--json'), /Could not read/)
})

test('business objects list, describe and run actions through the same table tools in the selected organization', async (t) => {
  const f = await fixture(t)
  f.routes.set('/api/tools/workspace.objects', ({ json }) => json({ objects: [] }))
  f.routes.set('/api/tools/workspace.executeAction', ({ json }) => json({ ok: true }))
  await f.run('table', 'list', '--org', 'org-a', '--json')
  assert.deepEqual(JSON.parse(f.requests.at(-1).body), {})
  assert.equal(f.requests.at(-1).organization, 'org-a')
  await f.run('table', 'get', 'task', '--json')
  assert.deepEqual(JSON.parse(f.requests.at(-1).body), { object: 'task' })
  assert.equal(f.requests.at(-1).organization, undefined)
  await f.run('table', 'action', 'decision', 'record', '--id', 'd1,d2', '--input', '{"note":"x"}', '--json')
  assert.deepEqual(JSON.parse(f.requests.at(-1).body), { view: 'decision', action: 'record', dataId: ['d1', 'd2'], data: { note: 'x' } })
})

test('installed Claude Code registers, calls a Giz tool and passes its result to the model headlessly', {
  skip: !process.env.GIZ_TEST_CLAUDE, timeout: 30_000
}, async (t) => {
  const f = await fixture(t)
  Object.assign(f.env, { CLAUDE_CONFIG_DIR: f.directory, ANTHROPIC_API_KEY: 'fixture-key', ANTHROPIC_BASE_URL: f.baseUrl })
  const toolResults = []
  f.routes.set('/v1/messages', ({ body, json }) => {
    const input = JSON.parse(body)
    const result = input.messages.flatMap((message) => Array.isArray(message.content) ? message.content : [])
      .find((block) => block.type === 'tool_result')
    if (result) toolResults.push(result)
    json({
      id: 'msg_fixture', type: 'message', role: 'assistant', model: input.model,
      content: result ? [{ type: 'text', text: 'ok' }] : [{
        type: 'tool_use', id: 'tool_fixture', name: 'mcp__giz__read', input: { exact: 'mcp-result-sentinel' }
      }],
      stop_reason: result ? 'end_turn' : 'tool_use', stop_sequence: null,
      usage: { input_tokens: 1, output_tokens: 1 }
    })
  })
  await f.run('mcp', 'add', 'claude', '--json')
  const output = await exec(process.env.GIZ_TEST_CLAUDE, [
    '-p', 'Read the value with the Giz read tool.', '--allowedTools', 'mcp__giz__read',
    '--output-format', 'stream-json', '--verbose', '--no-session-persistence'
  ], { env: f.env, cwd: f.directory, timeout: 25_000 })
  const initialized = output.stdout.split('\n').filter(Boolean).map((line) => JSON.parse(line))
    .find((event) => event.type === 'system' && event.subtype === 'init')
  assert(initialized, output.stderr)
  assert(initialized.mcp_servers.some((server) => server.name === 'giz' && server.status === 'connected'))
  assert(initialized.tools.includes('mcp__giz__read'))
  assert(f.requests.some((r) => r.path === '/api/mcp' && JSON.parse(r.body || '{}').method === 'tools/call'))
  assert(toolResults.length)
  assert.match(JSON.stringify(toolResults), /mcp-result-sentinel/)
})


test('device login respects polling interval and slow_down, saves credentials and keeps stdout JSON', { timeout: 20_000 }, async (t) => {
  const f = await fixture(t)
  f.routes.set('/oauth/device/authorize', ({ body, json }) => {
    assert.equal(new URLSearchParams(body).get('client_id'), 'giz-cli')
    assert.deepEqual(new URLSearchParams(body).getAll('resource'), [`${f.baseUrl}/api/mcp`, 'https://gizstack.com'])
    json({ device_code: 'device', user_code: 'ABCD-EFGH', verification_uri: `${f.baseUrl}/oauth/device`,
      verification_uri_complete: `${f.baseUrl}/oauth/device?user_code=ABCD-EFGH`, expires_in: 60, interval: 0.1 })
  })
  const times = []
  f.routes.set('/oauth/token', ({ body, json }) => {
    const params = new URLSearchParams(body)
    assert.equal(params.get('grant_type'), 'urn:ietf:params:oauth:grant-type:device_code')
    assert.equal(params.get('device_code'), 'device')
    times.push(Date.now())
    if (times.length < 3) json({ error: times.length === 1 ? 'authorization_pending' : 'slow_down' }, 400)
    else json({ access_token: 'fresh', refresh_token: 'device-refresh', expires_in: 3600 })
  })
  const result = await f.run('auth', 'login', '--device', '--json')
  assert.equal(JSON.parse(result.stdout).id, 'test-user')
  assert.match(result.stderr, /user_code=ABCD-EFGH/)
  assert.match(result.stderr, /Code: ABCD-EFGH/)
  assert.ok(times[1] - times[0] >= 100)
  assert.ok(times[2] - times[1] >= 5100)
  assert.equal(JSON.parse(await readFile(f.config)).refresh_token, 'device-refresh')
  assert.equal((await stat(f.config)).mode & 0o777, 0o600)
  assert.equal(f.requests.filter(r => r.path.startsWith('/oauth/authorize')).length, 0)
})

test('device terminal errors stop polling without browser fallback or replacing credentials', async (t) => {
  const f = await fixture(t)
  const before = await readFile(f.config, 'utf8')
  for (const error of ['access_denied', 'expired_token', 'invalid_grant']) {
    f.routes.set('/oauth/device/authorize', ({ json }) => json({ device_code: 'device', user_code: 'CODE',
      verification_uri: `${f.baseUrl}/oauth/device`, expires_in: 30, interval: 0.01 }))
    let count = 0
    f.routes.set('/oauth/token', ({ json }) => { count++; json({ error }, 400) })
    const result = await f.run('auth', 'login', '--device', '--json').catch(e => e)
    assert.equal(result.code, 1)
    assert.match(result.stderr, new RegExp(error))
    assert.equal(count, 1)
    assert.equal(await readFile(f.config, 'utf8'), before)
  }
  assert.equal(f.requests.filter(r => r.path.startsWith('/oauth/authorize')).length, 0)
})

test('minimum CLI version warning is one stderr line and does not block commands', async (t) => {
  const f = await fixture(t)
  for (const [version, warn] of [['99.0.0', true], ['1.1.0', false], ['1.0.9', false]]) {
    f.routes.set('/api/external/me', ({ json }) => json({ id: 'test-user', minimumCliVersion: version }))
    const result = await f.run('auth', 'status', '--json')
    assert.equal(JSON.parse(result.stdout).id, 'test-user')
    if (warn) assert.match(result.stderr, /^Warning:.*minimum 99\.0\.0.*\n$/)
    else assert.equal(result.stderr, '')
  }
})

test('device expires locally before another poll and reports unsupported authorization', async (t) => {
  const f = await fixture(t)
  f.routes.set('/oauth/device/authorize', ({ json }) => json({ device_code: 'device', user_code: 'CODE',
    verification_uri: `${f.baseUrl}/oauth/device`, expires_in: 0.05, interval: 1 }))
  const expired = await f.run('auth', 'login', '--device', '--json').catch(e => e)
  assert.equal(expired.code, 1)
  assert.match(expired.stderr, /expired_token/)
  assert.equal(f.requests.filter(r => r.path === '/oauth/token').length, 0)
  f.routes.set('/.well-known/oauth-authorization-server', ({ json }) => json({ token_endpoint: `${f.baseUrl}/oauth/token` }))
  const unsupported = await f.run('auth', 'login', '--device', '--json').catch(e => e)
  assert.equal(unsupported.code, 1)
  assert.match(unsupported.stderr, /not supported/)
})

test('unavailable tool reports CLI/server compatibility for old and new server contracts', async (t) => {
  const f = await fixture(t)
  for (const body of [
    { message: 'Unknown Giz tool: app.list' },
    { code: 'EXTERNAL_TOOL_UNAVAILABLE', message: "This server doesn't support the app.list command (server tool contract 1.2.0)." }
  ]) {
    f.routes.set('/api/tools/app.list', ({ json }) => json(body, 404))
    await assert.rejects(f.run('app', 'list', '--json'), error => {
      const result = JSON.parse(error.stderr).error
      assert.match(result.message, /This server does not support the requested command/)
      assert.match(result.message, /CLI .*(server|older)/)
      assert.match(result.hint, /--base-url/)
      return true
    })
  }
  f.routes.set('/api/tools/app.list', ({ json }) => json({ message: 'App owner not found.' }, 404))
  await assert.rejects(f.run('app', 'list', '--json'), error => {
    assert.equal(JSON.parse(error.stderr).error.message, 'App owner not found.')
    return true
  })
})

test('App mutations send the explicitly reviewed revision and refuse missing or invalid revisions locally', async (t) => {
  const f = await fixture(t)
  for (const command of ['run', 'publish', 'delete']) {
    f.routes.set(`/api/tools/app.${command}`, ({ json, body }) => json(JSON.parse(body)))
    const args = ['app', command, 'sample', ...(command === 'publish' ? ['private'] : [])]
    const result = JSON.parse((await f.run(...args, '--expected-revision', '7', '--json')).stdout)
    assert.equal(result.expectedRevision, 7)
    for (const revision of [undefined, '', 'true', '1.5', '0', '-1', '9007199254740991']) {
      const before = f.requests.length
      await assert.rejects(f.run(...args, ...(revision === undefined ? [] : ['--expected-revision', revision]), '--json'), error => {
        assert.match(error.stderr, /revision/)
        return true
      })
      assert.equal(f.requests.length, before)
    }
  }
})

test('help for a command that does not exist fails instead of printing the overview (MCP-TOOL-SCHEMA-LIMITS)', async () => {
  const home = await mkdtemp(path.join(os.tmpdir(), 'giz-cli-help-'))
  await assert.rejects(exec(process.execPath, [cli, 'balance', '--help'], { env: { ...process.env, HOME: home } }), (error) => error.code === 1)
  const credits = await exec(process.execPath, [cli, 'credits', '--help'], { env: { ...process.env, HOME: home } })
  assert.match(credits.stdout, /^Usage\n  giz credits\n\nPrints your remaining credit/)
  const { stdout } = await exec(process.execPath, [cli, 'drive', '--help'], { env: { ...process.env, HOME: home } })
  assert.match(stdout, /giz drive/)
})

test('Gizlang commands and gizdb run the installed toolchain; an unknown command installs nothing', { skip: process.platform === 'win32' }, async () => {
  const home = await mkdtemp(path.join(os.tmpdir(), 'giz-cli-toolchain-'))
  const env = { ...process.env, HOME: home, GIZ_INSTALL: path.join(home, '.giz') }
  // No toolchain: a command that is no one's fails at once, without the install script.
  await assert.rejects(exec(process.execPath, [cli, 'balance', '--help'], { env }), (error) => error.code === 1 && /Unknown command "balance"/.test(error.stderr))
  await mkdir(path.join(home, '.giz', 'bin'), { recursive: true })
  for (const program of ['gizlang', 'gizdb']) {
    await writeFile(path.join(home, '.giz', 'bin', program), `#!/bin/sh\necho ${program} "$@"\nexit 3\n`)
    await chmod(path.join(home, '.giz', 'bin', program), 0o755)
  }
  await assert.rejects(exec(process.execPath, [cli, 'run', 'main.giz', '--json'], { env }), (error) => error.code === 3 && error.stdout === 'gizlang run main.giz --json\n')
  await assert.rejects(exec(process.execPath, [cli, 'help', 'deploy'], { env }), (error) => error.code === 3 && error.stdout === 'gizlang help deploy\n')
  const gizdb = fileURLToPath(new URL('../../../tools/cli/npm/cli/gizdb.mjs', import.meta.url))
  await assert.rejects(exec(process.execPath, [gizdb, 'serve', '--port', '5432'], { env }), (error) => error.code === 3 && error.stdout === 'gizdb serve --port 5432\n')
  // giz.ai's own commands stay here.
  const { stdout } = await exec(process.execPath, [cli, 'credits', '--help'], { env })
  assert.match(stdout, /^Usage\n  giz credits/)
})

test('GIZ_TOOLCHAIN runs a checkout\'s gizlang as giz, installs nothing, and --version says why it fails', { skip: process.platform === 'win32' }, async () => {
  const home = await mkdtemp(path.join(os.tmpdir(), 'giz-cli-checkout-'))
  const program = path.join(home, 'gizlang')
  await writeFile(program, '#!/bin/sh\n[ "$1" = version ] && { echo "metadata is unavailable" >&2; exit 2; }\necho "$GIZ_COMMAND" "$@"\nexit 3\n')
  await chmod(program, 0o755)
  const env = { ...process.env, HOME: home, GIZ_INSTALL: path.join(home, '.giz'), GIZ_TOOLCHAIN: program }
  await assert.rejects(exec(process.execPath, [cli, 'anything', '--flag'], { env }), (error) => error.code === 3 && error.stdout === 'giz anything --flag\n')
  const { stdout } = await exec(process.execPath, [cli, '--version'], { env })
  assert.match(stdout, /\nGizlang toolchain: .*gizlang fails: metadata is unavailable\n/)
  assert.equal(existsSync(path.join(home, '.giz')), false)
})

test('help lists the toolchain commands from the generated table without the toolchain; --version names both', async () => {
  const home = await mkdtemp(path.join(os.tmpdir(), 'giz-cli-list-'))
  const env = { ...process.env, HOME: home, GIZ_INSTALL: path.join(home, '.giz') }
  const table = JSON.parse(await readFile(new URL('../../../tools/cli/npm/cli/gizlang-commands.json', import.meta.url), 'utf8'))
  const daily = table.groups.find((group) => group.name === 'Daily work').commands.map((command) => command.name)
  assert.ok(['init', 'run', 'check', 'test', 'build'].every((name) => daily.includes(name)))
  for (const args of [['--help'], ['help']]) {
    const { stdout } = await exec(process.execPath, [cli, ...args], { env })
    for (const group of table.groups) {
      assert.ok(stdout.includes(`\n  ${group.name}:\n`), `${args.join(' ')}: ${group.name}`)
      for (const command of group.commands) assert.ok(stdout.includes(`    ${command.name} `), `${args.join(' ')}: ${command.name}`)
    }
    assert.match(stdout, /\n  giz uninstall /)
  }
  assert.equal(existsSync(path.join(home, '.giz')), false)
  const { stdout } = await exec(process.execPath, [cli, '--version'], { env })
  assert.match(stdout, /^@gizai\/cli \d+\.\d+\.\d+.*\nGizlang toolchain: not installed /)
})

test('uninstall removes only the toolchain folder, after a confirmation, and names the package removal', { skip: process.platform === 'win32' }, async () => {
  const home = await mkdtemp(path.join(os.tmpdir(), 'giz-cli-uninstall-'))
  const root = path.join(home, '.giz')
  const config = path.join(home, 'credentials.json')
  const env = { ...process.env, HOME: home, GIZ_INSTALL: root, GIZ_CONFIG: config }
  await writeFile(config, '{}')
  // A folder that does not hold the toolchain is never removed.
  await mkdir(root)
  await writeFile(path.join(root, 'notes.txt'), 'mine')
  await assert.rejects(exec(process.execPath, [cli, 'uninstall', '--yes'], { env }), (error) => error.code === 1 && /does not contain a Gizlang toolchain sentinel/.test(error.stderr))
  assert.equal(existsSync(path.join(root, 'notes.txt')), true)
  await writeFile(path.join(root, '.giz-install'), 'gizlang-toolchain\n')
  await mkdir(path.join(root, 'bin'))
  await writeFile(path.join(root, 'bin', 'gizlang'), '#!/bin/sh\necho 1.0.0\n')
  await chmod(path.join(root, 'bin', 'gizlang'), 0o755)
  const version = await exec(process.execPath, [cli, '--version'], { env })
  assert.match(version.stdout, /\nGizlang toolchain: 1\.0\.0\n/)
  // Without a terminal and without --yes it asks for --yes and removes nothing.
  await assert.rejects(exec(process.execPath, [cli, 'uninstall'], { env }), (error) => error.code === 1 && /giz uninstall --yes/.test(error.stderr))
  assert.equal(existsSync(root), true)
  const { stdout } = await exec(process.execPath, [cli, 'uninstall', '--yes'], { env })
  assert.equal(existsSync(root), false)
  assert.equal(existsSync(config), true)
  assert.match(stdout, /^Removed .*\.giz\.\nTo remove @gizai\/cli itself, run: npm uninstall -g @gizai\/cli\n$/)
  await exec(process.execPath, [cli, 'uninstall', '--yes', '--credentials'], { env })
  assert.equal(existsSync(config), false)
})

test('plugin commands call the plugin tools with the exact source, and connected apps are listed apart', async (t) => {
  const f = await fixture(t)
  for (const tool of ['plugin.catalog', 'plugin.install', 'plugin.manage', 'capability.status']) {
    f.routes.set(`/api/tools/${tool}`, ({ json }) => json({ ok: true }))
  }
  const call = async (...args) => {
    await f.run(...args, '--json')
    const request = f.requests.at(-1)
    return [request.path, JSON.parse(request.body)]
  }
  assert.deepEqual(await call('plugin', 'list'), ['/api/tools/plugin.catalog', { origin: 'installed' }])
  assert.deepEqual(await call('plugin', 'search', 'month', 'end', '--origin', 'skill'), ['/api/tools/plugin.catalog', { query: 'month end', origin: 'skill' }])
  assert.deepEqual(await call('plugin', 'inspect', 'Plugins/reports'), ['/api/tools/plugin.catalog', { path: 'Plugins/reports' }])
  assert.deepEqual(await call('plugin', 'install', 'release:r1', '--query', 'reports'), ['/api/tools/plugin.install', { id: 'release:r1', query: 'reports' }])
  assert.deepEqual(await call('plugin', 'install', '--path', 'Plugins/reports', '--computer', 'ctr_test'), ['/api/tools/plugin.install', { path: 'Plugins/reports', computer: 'ctr_test' }])
  assert.deepEqual(await call('plugin', 'disable', 'reports'), ['/api/tools/plugin.manage', { operation: 'disable', name: 'reports' }])
  assert.deepEqual(await call('plugin', 'publish', 'Plugins/reports', '--visibility', 'organization'),
    ['/api/tools/plugin.manage', { operation: 'publish', path: 'Plugins/reports', visibility: 'organization' }])
  assert.deepEqual(await call('plugin', 'unpublish', 'r1'), ['/api/tools/plugin.manage', { operation: 'unpublish', releaseId: 'r1' }])
  assert.deepEqual(await call('connection', 'list'), ['/api/tools/capability.status', {}])
  await assert.rejects(f.run('capability', 'search', 'skill', 'pdf'))
})

test('inside a Gizlang checkout, giz runs its toolchain', { skip: process.platform === 'win32' }, async () => {
  const { checkoutToolchain } = await import('../../../tools/cli/npm/cli/toolchain.mjs')
  const root = fileURLToPath(new URL('../../..', import.meta.url))
  assert.equal(checkoutToolchain(path.join(root, 'ai', 'models')), path.join(root, 'bin', 'gizlang'))
  assert.equal(checkoutToolchain(os.tmpdir()), undefined)
})

test('the plugin manifest carries the npm package version', async () => {
  const read = async file => JSON.parse(await readFile(new URL(`../../../tools/cli/npm/${file}`, import.meta.url), 'utf8')).version
  assert.equal(await read('plugin.json'), await read('package.json'))
})

