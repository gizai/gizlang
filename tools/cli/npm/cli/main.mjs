#!/usr/bin/env node
// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

import { computerIdentity, managedRevision } from './computer-identity.mjs'
import { checkForUpdate, explicitUpdate, installSource, maybeNotify } from './update.mjs'
import { GROUPS, INSTALL_SENTINEL, checkoutToolchain, installedProgram, runToolchain, toolchainCommand, toolchainRoot, toolchainVersion } from './toolchain.mjs'
import { createHash, randomBytes } from 'node:crypto'
import { existsSync, openAsBlob, rmSync, statSync } from 'node:fs'
import { mkdir, readFile, rename, rm, unlink, writeFile } from 'node:fs/promises'
import { createInterface } from 'node:readline/promises'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { createRequire } from 'node:module'
import os from 'node:os'
import path from 'node:path'
import { spawn, spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const { version: CLI_VERSION } = createRequire(import.meta.url)('../package.json')
const DEFAULT_URL = 'https://www.giz.ai'
const CLIENT_ID = 'giz-cli'
// openid and email: GizStack admits a Giz token only with a verified email claim (gizstack gizid verified).
const SCOPES = ['giz.read', 'giz.inference', 'giz.write', 'giz.execute', 'giz.destructive', 'openid', 'email', 'offline_access']
// Named at sign-in: giz.ai exchanges a refresh token only for a resource the sign-in named (signin.giz gizstackToken).
const GIZSTACK_RESOURCE = 'https://gizstack.com'
const BOOLEAN_OPTIONS = new Set(['help', 'json', 'no-open', 'version', 'device', 'yes', 'credentials'])
const configPath = path.resolve(process.env.GIZ_CONFIG ||
  path.join(os.homedir(), '.config', 'giz', 'credentials.json'))

class CliError extends Error {
  constructor(message, hint, status) {
    super(message)
    this.hint = hint
    this.status = status
  }
}

function parse(argv) {
  const positionals = []
  const options = {}
  for (let index = 0; index < argv.length; index += 1) {
    const value = argv[index]
    if (value === '--') {
      positionals.push(...argv.slice(index + 1))
      break
    }
    if (!value.startsWith('--')) {
      positionals.push(value)
      continue
    }
    const [rawName, inline] = value.slice(2).split(/=(.*)/s, 2)
    const next = argv[index + 1]
    const parsed = inline !== undefined
      ? inline
      : BOOLEAN_OPTIONS.has(rawName) || !next || next.startsWith('--')
        ? true
        : next
    if (rawName === 'upload') {
      options.upload = [...(Array.isArray(options.upload) ? options.upload : []), parsed]
    } else {
      options[rawName] = parsed
    }
    if (inline === undefined && parsed !== true) index += 1
  }
  return { positionals, options }
}

async function readConfig() {
  try {
    return JSON.parse(await readFile(configPath, 'utf8'))
  } catch (error) {
    if (error?.code === 'ENOENT') return undefined
    throw new CliError('Could not read Giz credentials.', `Remove or repair ${configPath}.`)
  }
}

// The config's lock: a folder beside it, made at once or not at all, at the path older versions lock too. A lock
// left 30 s unchanged is a crashed command's; a live one is waited for up to a minute.
async function lockConfig() {
  const held = `${configPath}.lock`
  for (let waited = 0; ; waited += 100) {
    try {
      await mkdir(held)
      return () => rm(held, { recursive: true, force: true })
    } catch (error) {
      if (error.code !== 'EEXIST') throw error
    }
    const since = statSync(held, { throwIfNoEntry: false })?.mtimeMs
    if (since !== undefined && Date.now() - since > 30_000) { await rm(held, { recursive: true, force: true }); continue }
    if (waited > 60_000) throw new CliError('Another giz command holds the giz config.', `If none runs, remove ${held}.`)
    await new Promise((resolve) => setTimeout(resolve, 100))
  }
}

async function updateConfig(update) {
  await mkdir(path.dirname(configPath), { recursive: true, mode: 0o700 })
  const release = await lockConfig()
  const temporary = `${configPath}.${randomBytes(8).toString('hex')}`
  try {
    const config = await update(await readConfig())
    if (config) {
      await writeFile(temporary, `${JSON.stringify(config, null, 2)}\n`, { mode: 0o600, flag: 'wx' })
      await rename(temporary, configPath)
    } else {
      await unlink(configPath).catch((error) => { if (error.code !== 'ENOENT') throw error })
    }
    return config
  } finally {
    try { await unlink(temporary).catch((error) => { if (error.code !== 'ENOENT') throw error }) }
    finally { await release() }
  }
}

function assertSecureOAuthUrl(raw, label) {
  let parsed
  try { parsed = new URL(raw) } catch {
    throw new CliError(`Invalid OAuth ${label} URL.`, 'Use an https:// URL.')
  }
  const host = parsed.hostname.toLowerCase()
  const isLocal = host === 'localhost' || host === '127.0.0.1' || host === '::1' || host === '[::1]'
  if (parsed.protocol !== 'https:' && !(parsed.protocol === 'http:' && isLocal)) {
    throw new CliError(`OAuth ${label} must use https:// (got ${parsed.protocol}).`, 'Use an https:// --base-url.')
  }
  return parsed
}

async function discovery(baseUrl) {
  const discoveryUrl = assertSecureOAuthUrl(new URL('/.well-known/oauth-authorization-server', baseUrl).href, 'discovery endpoint')
  const response = await fetch(discoveryUrl, { signal: AbortSignal.timeout(30_000) })
  if (!response.ok) {
    throw new CliError(
      `OAuth discovery failed: HTTP ${response.status}.`,
      `Check ${discoveryUrl}.`
    )
  }
  const metadata = await response.json()
  for (const field of ['authorization_endpoint', 'token_endpoint', 'device_authorization_endpoint', 'revocation_endpoint']) {
    if (metadata?.[field]) assertSecureOAuthUrl(metadata[field], field)
  }
  return metadata
}

async function exchangeToken(baseUrl, metadata, grant, config = {}) {
  const body = new URLSearchParams({
    client_id: CLIENT_ID,
    resource: new URL('/api/mcp', baseUrl).href,
    ...grant
  })
  const response = await fetch(metadata.token_endpoint, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body,
    signal: AbortSignal.timeout(30_000)
  })
  const payload = await response.json()
  if (!response.ok) {
    const error = new CliError(payload.error_description || payload.error || 'OAuth token exchange failed.', 'Run: giz auth login')
    error.oauthError = payload.error
    throw error
  }
  return {
    ...config,
    baseUrl,
    ...payload,
    refresh_token: payload.refresh_token || config.refresh_token,
    expires_at: Date.now() + Number(payload.expires_in || 3600) * 1000
  }
}

async function credentials(baseUrl, rejectedToken) {
  if (process.env.GIZ_TOKEN) return { access_token: process.env.GIZ_TOKEN, baseUrl }
  const config = await readConfig()
  if (!config?.access_token) {
    const computer = await computerIdentity(rejectedToken)
    if (!computer) throw new CliError('Not authenticated.', 'Run: giz auth login')
    if (computer.baseUrl !== baseUrl) throw new CliError('A Computer identity cannot be used with another server.', 'Run giz auth login with your user account.')
    return computer
  }
  if (String(config.baseUrl).replace(/\/+$/, '') !== baseUrl) {
    throw new CliError(
      `Credentials belong to ${config.baseUrl}.`,
      `Run: giz auth login --base-url ${baseUrl}`
    )
  }
  const expired = (value) => value.access_token === rejectedToken || Number(value.expires_at || 0) <= Date.now() + 60_000
  if (expired(config)) {
    return await updateConfig(async (config) => {
      if (config?.baseUrl !== baseUrl) throw new CliError('Giz credentials changed.', 'Run: giz auth login')
      if (expired(config)) {
        if (!config.refresh_token) throw new CliError('Giz session expired.', 'Run: giz auth login')
        return await exchangeToken(baseUrl, await discovery(baseUrl), {
          grant_type: 'refresh_token', refresh_token: config.refresh_token
        }, config)
      }
      return config
    })
  }
  return config
}

async function authenticatedFetch(baseUrl, url, init = {}) {
  const headers = new Headers(init.headers)
  let auth = await credentials(baseUrl)
  const signal = AbortSignal.timeout(25 * 60_000)
  const send = () => {
    headers.set('authorization', `Bearer ${auth.access_token}`)
    // The server resolves membership and roles; the CLI only names the organization, as the web's selector does.
    if (process.env.GIZ_ORGANIZATION) headers.set('x-giz-organization', process.env.GIZ_ORGANIZATION)
    return fetch(url, { ...init, headers, signal: init.signal ? AbortSignal.any([init.signal, signal]) : signal })
  }
  let response = await send()
  if (response.status === 401 && !process.env.GIZ_TOKEN) {
    await response.body?.cancel()
    auth = await credentials(baseUrl, auth.access_token)
    response = await send()
  }
  return response
}

async function jsonResponse(response, baseUrl) {
  const text = await response.text()
  let payload
  try { payload = JSON.parse(text) } catch {
    if (response.ok) throw new CliError('Giz API returned invalid JSON.', `Request: ${new URL(response.url).pathname}`)
    // A gateway's error page is HTML: show the status, not the page.
    payload = response.status >= 500 ? {} : { message: text.slice(0, 500) }
  }
  if (response.status >= 500) {
    throw new CliError(
      payload?.message || payload?.error?.message || `The Giz server is not available now (HTTP ${response.status}).`,
      'Wait a minute, then run the same command again.',
      response.status
    )
  }
  if (!response.ok) {
    const message = payload?.message || payload?.error?.message || `Giz API returned HTTP ${response.status}.`
    // Older servers have only the legacy message; classify that exact contract without hiding other 404s.
    if (response.status === 404 && (payload?.code === 'EXTERNAL_TOOL_UNAVAILABLE' ||
        (new URL(response.url).pathname.startsWith('/api/tools/') && /^Unknown Giz tool: /.test(message)))) {
      const compatibility = payload?.code === 'EXTERNAL_TOOL_UNAVAILABLE'
        ? message : 'The server version is unknown (older server).'
      throw new CliError(
        `This server does not support the requested command. CLI ${CLI_VERSION}. ${compatibility}`,
        `Check the server address (${baseUrl}) and its supported version; choose a supporting server with --base-url.`,
        response.status
      )
    }
    throw new CliError(
      message,
      response.status === 403 && /scope/i.test(message)
        ? (process.env.GIZ_TOKEN ? 'Provide a GIZ_TOKEN with the required scope.' : `Run: giz auth login --base-url ${baseUrl}`)
        : `Request: ${new URL(response.url).pathname}`,
      response.status
    )
  }
  return payload
}

async function api(baseUrl, pathname, data, options = {}) {
  const response = await authenticatedFetch(baseUrl, new URL(pathname, baseUrl), {
    method: options.method || (data === undefined ? 'GET' : 'POST'),
    headers: { accept: 'application/json', ...(data === undefined ? {} : { 'content-type': 'application/json' }) },
    ...(data === undefined ? {} : { body: JSON.stringify(data) })
  })
  const payload = await jsonResponse(response, baseUrl)
  if (pathname === '/api/external/me' && payload.minimumCliVersion) {
    const current = CLI_VERSION.split('.').map(Number)
    const minimum = String(payload.minimumCliVersion).split('.').map(Number)
    const differing = minimum.findIndex((part, index) => part !== current[index])
    if (differing >= 0 && current[differing] < minimum[differing]) {
      process.stderr.write(`Warning: Giz CLI ${CLI_VERSION} is below minimum ${payload.minimumCliVersion}; update @gizai/cli.\n`)
    }
  }
  return payload
}

async function uploadMedia(baseUrl, localFile) {
  const filePath = path.resolve(String(localFile))
  // openAsBlob reports a missing or unreadable path only as "Unable to open file as blob".
  let isFile = false
  try { isFile = statSync(filePath).isFile() } catch {}
  if (!isFile) throw new CliError(`Cannot read the file to upload: ${filePath}`, 'Check the path; it is resolved from the current directory.')
  const body = new FormData()
  body.append('file', await openAsBlob(filePath), path.basename(filePath))
  const response = await authenticatedFetch(baseUrl, new URL('/api/storage/media', baseUrl), {
    method: 'POST', headers: { accept: 'application/json' }, body
  })
  const payload = await jsonResponse(response, baseUrl)
  const url = String(payload?.url || '').trim()
  const drivePath = String(payload?.path || '').trim()
  if (!url || !drivePath) throw new CliError('Giz upload returned an incomplete file reference.', 'Try the upload again.')
  return { ...payload, url: new URL(url, baseUrl).href }
}

async function login(baseUrl, options) {
  const metadata = await discovery(baseUrl)
  if (options.device === true) return await deviceLogin(baseUrl, metadata)
  const verifier = randomBytes(48).toString('base64url')
  const challenge = createHash('sha256').update(verifier).digest('base64url')
  const state = randomBytes(24).toString('base64url')
  const callback = await waitForCallback(state)
  const authorization = new URL(metadata.authorization_endpoint)
  for (const [name, value] of Object.entries({
    response_type: 'code',
    client_id: CLIENT_ID,
    redirect_uri: callback.url,
    scope: SCOPES.join(' '),
    resource: new URL('/api/mcp', baseUrl).href,
    code_challenge: challenge,
    code_challenge_method: 'S256',
    prompt: 'consent',
    state
  })) authorization.searchParams.set(name, value)
  authorization.searchParams.append('resource', GIZSTACK_RESOURCE)
  process.stderr.write(`Opening Giz sign-in:\n${authorization}\n`)
  if (options.open !== 'false' && options['no-open'] !== true) openBrowser(authorization.href)
  const code = await callback.code
  await updateConfig(() => exchangeToken(baseUrl, metadata, {
    grant_type: 'authorization_code', redirect_uri: callback.url, code, code_verifier: verifier
  }))
  return await api(baseUrl, '/api/external/me')
}

async function deviceLogin(baseUrl, metadata) {
  if (!metadata.device_authorization_endpoint) throw new CliError('OAuth device authorization is not supported.')
  const response = await fetch(metadata.device_authorization_endpoint, {
    method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams([
      ['client_id', CLIENT_ID], ['scope', SCOPES.join(' ')], ['resource', new URL('/api/mcp', baseUrl).href],
      ['resource', GIZSTACK_RESOURCE]
    ]),
    signal: AbortSignal.timeout(30_000)
  })
  const device = await response.json()
  if (!response.ok) throw new CliError(device.error_description || device.error || 'OAuth device authorization failed.')
  if (!device.device_code || !device.user_code || !device.verification_uri || !(Number(device.expires_in) > 0)) {
    throw new CliError('OAuth device authorization returned an incomplete response.')
  }
  process.stderr.write(`Giz sign-in: ${device.verification_uri_complete || device.verification_uri}\nCode: ${device.user_code}\n`)
  let interval = Number(device.interval ?? 5) * 1000
  if (!Number.isFinite(interval) || interval <= 0) throw new CliError('OAuth device authorization returned an invalid interval.')
  const deadline = Date.now() + Number(device.expires_in) * 1000
  while (Date.now() < deadline) {
    const remaining = deadline - Date.now()
    await new Promise((resolve) => setTimeout(resolve, Math.min(interval, remaining)))
    if (interval >= remaining || Date.now() >= deadline) break
    try {
      await updateConfig(() => exchangeToken(baseUrl, metadata, {
        grant_type: 'urn:ietf:params:oauth:grant-type:device_code', device_code: device.device_code
      }))
    } catch (error) {
      if (error.oauthError === 'slow_down') interval += 5000
      else if (error.name === 'TimeoutError') interval *= 2
      else if (error.oauthError !== 'authorization_pending') throw error
      continue
    }
    return await api(baseUrl, '/api/external/me')
  }
  throw new CliError('expired_token: Giz device code expired.', 'Run: giz auth login --device')
}

async function waitForCallback(expectedState) {
  const server = createServer()
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const callbackUrl = `http://127.0.0.1:${server.address().port}/callback`
  const code = new Promise((resolve, reject) => {
    const finish = (error, value) => {
      clearTimeout(timer)
      server.close()
      error ? reject(error) : resolve(value)
    }
    const timer = setTimeout(() => finish(new CliError('Giz sign-in timed out.', 'Run: giz auth login')), 5 * 60 * 1000)
    server.on('request', (request, response) => {
      const url = new URL(request.url || '/', callbackUrl)
      if (url.pathname !== '/callback') {
        response.writeHead(404).end('Not found')
        return
      }
      if (url.searchParams.get('state') !== expectedState) {
        response.writeHead(400).end('This sign-in link has expired. Use the link from your current giz auth login.')
        return
      }
      const code = url.searchParams.get('code')
      const error = url.searchParams.get('error') || !code
        ? new CliError(url.searchParams.get('error_description') || url.searchParams.get('error') || 'OAuth callback did not include a code.', 'Run: giz auth login')
        : undefined
      response.setHeader('content-type', 'text/html; charset=utf-8')
      response.setHeader('connection', 'close')
      response.end(error
        ? '<h1>Giz connection failed</h1><p>Return to the terminal for details.</p>'
        : '<h1>Giz connected</h1><p>You can close this window and return to the terminal.</p>')
      finish(error, code)
    })
    server.on('error', finish)
  })
  return { url: callbackUrl, code }
}

function openBrowser(url) {
  // Not `cmd /c start`: cmd splits the URL at its first `&`, so Windows sign-in lost client_id and every later parameter.
  const command = process.platform === 'darwin' ? 'open' : process.platform === 'win32' ? 'rundll32' : 'xdg-open'
  const args = process.platform === 'win32' ? ['url.dll,FileProtocolHandler', url] : [url]
  const child = spawn(command, args, { detached: true, stdio: 'ignore' })
  child.on('error', () => {})
  child.unref()
}

// --input @FILE and --input - (stdin) carry JSON too large for one process argument (Linux caps one at 128 KiB).
async function inputText(value) {
  if (value === '-') {
    let text = ''
    for await (const chunk of process.stdin) text += chunk
    return text
  }
  if (typeof value === 'string' && value.startsWith('@')) {
    try {
      return await readFile(value.slice(1), 'utf8')
    } catch {
      throw new CliError(`Could not read ${value.slice(1)}.`, 'Pass --input @PATH to an existing JSON file.')
    }
  }
  return value
}

function jsonInput(value) {
  if (value === undefined || value === true) return {}
  try {
    const parsed = JSON.parse(value)
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error()
    return parsed
  } catch {
    throw new CliError('--input must be one JSON object.', 'Example: --input \'{"prompt":"A quiet ocean"}\'')
  }
}

function required(value, name, example) {
  if (value) return value
  throw new CliError(`${name} is required.`, example)
}

async function applyUploads(baseUrl, input, values = []) {
  for (const value of values.filter((item) => item !== undefined)) {
    const separator = String(value).indexOf('=')
    if (separator < 1 || separator === String(value).length - 1) {
      throw new CliError(
        '--upload must be FIELD=LOCAL_PATH.',
        'Example: --upload image=./first-frame.png'
      )
    }
    const field = String(value).slice(0, separator).trim()
    const localFile = String(value).slice(separator + 1).trim()
    const stored = await uploadMedia(baseUrl, localFile)
    const current = input[field]
    input[field] = current === undefined ? stored.url : Array.isArray(current) ? [...current, stored.url] : [current, stored.url]
  }
  return input
}

// Mutations use the user's reviewed App revision; fetching it silently would bypass conflict protection.
function appRevision(options) {
  const raw = options['expected-revision']
  if (raw === undefined || raw === '') {
    throw new CliError('A revision is required.', 'Pass the revision from giz app list as --expected-revision.')
  }
  const revision = Number(raw)
  if (typeof raw !== 'string' || !/^\d+$/.test(raw) || !Number.isSafeInteger(revision) || revision < 1 || revision > 9_007_199_254_740_990) {
    throw new CliError('The revision must be a safe integer of 1 or more.', 'Check the current revision with giz app list.')
  }
  return revision
}

async function invoke(baseUrl, tool, input) {
  return await api(baseUrl, `/api/tools/${encodeURIComponent(tool)}`, input)
}

function mcpEndpoint(baseUrl, target = 'gizai') {
  if (target === 'gizstack') {
    return new URL('/v1/mcp', process.env.GIZSTACK_URL || GIZSTACK_RESOURCE).href
  }
  if (target !== 'gizai') {
    throw new CliError(`Unsupported MCP target "${target}".`, 'Supported targets: gizai, gizstack')
  }
  return new URL('/api/mcp', baseUrl).href
}

// MCP over Streamable HTTP (2025-06-18), relayed with fetch: a message is a POST; its answer is JSON, an event stream of
// messages, or 202 for a notification; the server names its session once (Mcp-Session-Id) and each later POST repeats it.
// The MCP SDK and its 90 dependencies did the same for this one relay.
function mcpRelay(baseUrl, target = 'gizai') {
  const endpoint = mcpEndpoint(baseUrl, target)
  let session = ''
  let version = ''
  return async (message, deliver) => {
    const headers = { 'content-type': 'application/json', accept: 'application/json, text/event-stream' }
    if (session) headers['mcp-session-id'] = session
    if (version) headers['mcp-protocol-version'] = version
    const response = await authenticatedFetch(baseUrl, endpoint, { method: 'POST', headers, body: JSON.stringify(message) })
    session = response.headers.get('mcp-session-id') || session
    if (response.status === 202) { await response.body?.cancel(); return }
    if (!response.ok) {
      await response.body?.cancel()
      throw new CliError(`Giz MCP answered HTTP ${response.status}.`, 'Run: giz auth status')
    }
    const answer = (one) => {
      if (one.result?.protocolVersion) version = one.result.protocolVersion
      deliver(one)
    }
    if (!(response.headers.get('content-type') || '').includes('text/event-stream')) {
      const body = await response.json()
      for (const one of Array.isArray(body) ? body : [body]) answer(one)
      return
    }
    // An event's data lines, joined, are one message; a blank line ends the event.
    let data = []
    let rest = ''
    const decoder = new TextDecoder()
    for await (const chunk of response.body) {
      rest += decoder.decode(chunk, { stream: true })
      let end
      while ((end = rest.indexOf('\n')) >= 0) {
        const line = rest.slice(0, end).replace(/\r$/, '')
        rest = rest.slice(end + 1)
        if (line.startsWith('data:')) data.push(line.slice(5).replace(/^ /, ''))
        else if (line === '' && data.length) { answer(JSON.parse(data.join('\n'))); data = [] }
      }
    }
    if (data.length) answer(JSON.parse(data.join('\n')))
  }
}

// `giz mcp serve`: each line of stdin is a message to the server, each message back a line of stdout. Requests run at
// once, side by side (a long tool call does not hold the next); a failed one answers its id with an error. The relay
// ends with stdin, even with a request still open.
async function serveMcp(baseUrl, target = 'gizai') {
  const post = mcpRelay(baseUrl, target)
  const write = (message) => process.stdout.write(`${JSON.stringify(message)}\n`)
  const lines = createInterface({ input: process.stdin, crlfDelay: Infinity })
  let ready = Promise.resolve()
  for await (const line of lines) {
    if (!line.trim()) continue
    const message = JSON.parse(line)
    // initialize names the session: the messages after it wait for its answer.
    const sent = ready.then(() => post(message, write)).catch((error) => {
      if (message.id !== undefined) write({ jsonrpc: '2.0', id: message.id, error: { code: -32000, message: error.message } })
      else process.stderr.write(`giz mcp: ${error.message}\n`)
    })
    if (message.method === 'initialize') ready = sent
  }
  process.exit(0)
}

// `giz mcp check`: the server's name and tools, by initialize and tools/list.
async function checkMcp(baseUrl, target = 'gizai') {
  const post = mcpRelay(baseUrl, target)
  const call = async (id, method, params) => {
    let got
    await post({ jsonrpc: '2.0', id, method, params }, (message) => { if (message.id === id) got = message })
    if (!got || got.error) throw new CliError(`Giz MCP ${method} failed: ${got?.error?.message || 'no answer'}.`)
    return got.result
  }
  const started = await call(1, 'initialize', {
    protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'giz-cli', version: CLI_VERSION }
  })
  await post({ jsonrpc: '2.0', method: 'notifications/initialized' }, () => {})
  const { tools } = await call(2, 'tools/list', {})
  if (!tools.length) throw new CliError('Giz MCP returned zero tools.', 'Check your Giz connection and scopes.')
  return { server: started.serverInfo, tools: tools.map((tool) => tool.name) }
}

async function runCommand(baseUrl, positionals, options) {
  const [command, subcommand, ...rest] = positionals
  if (command === '__update-check') {
    await checkForUpdate({ file: options.cache, url: options.registry })
    return undefined
  }
  if (command === 'uninstall') return { kind: 'message', value: options.help === true ? help('uninstall') : await uninstall(options) }
  // `giz --version` and `giz version` give one answer, and neither downloads: `giz version` installed the toolchain.
  if (options.version === true || command === 'version') {
    const revision = await managedRevision()
    const toolchain = toolchainVersion() ?? `not installed yet in ${toolchainRoot()}; the first command that needs it installs it`
    return { kind: 'message', value: `@gizai/cli ${CLI_VERSION}${revision ? ` (region ${revision.trim()})` : ''}\nGizlang toolchain: ${toolchain}` }
  }
  if (!command || command === 'help' || options.help === true) {
    // A script that asks for help on a command that does not exist must fail, not read the overview as success.
    if (command && !gizCommand(command)) {
      throw new CliError(`Unknown command "${command}".`, 'Run: giz --help')
    }
    return { kind: 'help', value: help(command) }
  }
  if (command === 'engine' && subcommand === 'run') {
    if (rest[0] !== 'claude') throw new CliError('Only Claude Code is an engine connection.')
    await api(baseUrl, '/api/external/engine/claude/authorization')
    const { runEngine } = await import('./engine.mjs')
    const result = await runEngine(rest[0], required(rest[1], 'INSTRUCTION', 'Run: giz engine run claude "instruction"'), options.dir,
      event => process.stdout.write(JSON.stringify(event) + '\n'))
    if (result.status !== 'completed') process.exitCode = 1
    return { kind: 'result', value: result }
  }
  if (command === 'auth' && subcommand === 'login') {
    return { kind: 'auth', value: await login(baseUrl, options) }
  }
  if (command === 'auth' && subcommand === 'status') {
    return { kind: 'auth', value: await api(baseUrl, '/api/external/me') }
  }
  if (command === 'auth' && subcommand === 'logout') {
    await updateConfig(async (config) => {
      if (config?.refresh_token) {
        const metadata = await discovery(config.baseUrl)
        const response = await fetch(metadata.revocation_endpoint, {
          method: 'POST', signal: AbortSignal.timeout(30_000),
          headers: { 'content-type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({ token: config.refresh_token, token_type_hint: 'refresh_token', client_id: CLIENT_ID })
        })
        if (!response.ok) throw new CliError(`Giz sign-out failed: HTTP ${response.status}.`, 'Run: giz auth logout')
      }
    })
    return { kind: 'message', value: 'Signed out of Giz on this device.' }
  }
  if (command === 'api-key' && subcommand === 'list') {
    return { kind: 'result', value: await api(baseUrl, '/api/external/api-keys') }
  }
  if (command === 'api-key' && subcommand === 'create') {
    const name = required(rest.join(' ') || options.name, 'NAME', 'Run: giz api-key create "My app"')
    const scopes = options.scopes
      ? String(options.scopes).split(',').map((scope) => scope.trim()).filter(Boolean)
      : undefined
    return {
      kind: 'result',
      value: await api(baseUrl, '/api/external/api-keys', {
        name,
        ...(scopes ? { scopes } : {}),
        ...(options.expires ? { expiresAt: options.expires } : {})
      })
    }
  }
  if (command === 'api-key' && subcommand === 'revoke') {
    const id = required(rest[0], 'KEY', 'Run: giz api-key revoke key_...')
    return {
      kind: 'result',
      value: await api(baseUrl, `/api/external/api-keys/${encodeURIComponent(id)}`, undefined, { method: 'DELETE' })
    }
  }

  if (command === 'credits') {
    // Batch scripts read the balance before paid work instead of learning it from a refusal (MCP-TOOL-SCHEMA-LIMITS).
    if (subcommand) throw new CliError(`Unknown command "credits ${subcommand}".`, 'Run: giz credits')
    return { kind: 'result', value: await invoke(baseUrl, 'account.credits', {}) }
  }
  if (command === 'model' && subcommand === 'list') {
    return {
      kind: 'models',
      value: await invoke(baseUrl, 'model.list', {
        ...(options.type ? { type: options.type } : {}),
        ...(options.search ? { search: options.search } : {})
      })
    }
  }
  if (command === 'model' && subcommand === 'get') {
    const model = required(rest[0] || options.model, 'MODEL', 'Run: giz model get MODEL')
    return { kind: 'model', value: await invoke(baseUrl, 'model.get', { model }) }
  }
  if (command === 'model' && subcommand === 'run') {
    const model = required(rest[0] || options.model, 'MODEL', 'Run: giz model run MODEL --input JSON')
    const input = await applyUploads(baseUrl, jsonInput(options.input), options.upload)
    return { kind: 'job', value: await invoke(baseUrl, 'model.run', { model, input }) }
  }
  if (command === 'models') {
    throw new CliError('Unknown command "models".', 'Did you mean: giz model list')
  }
  if (command === 'chat') {
    const model = required(options.model || subcommand, 'MODEL', 'Run: giz chat MODEL "your prompt"')
    const input = jsonInput(options.input)
    const prompt = rest.join(' ').trim()
    const messages = input.messages || (prompt ? [{ role: 'user', content: prompt }] : undefined)
    required(messages, 'MESSAGES', 'Pass a prompt or --input \'{"messages":[...]}\'')
    return {
      kind: 'result',
      value: await api(baseUrl, '/v1/chat/completions', {
        ...input,
        model,
        messages,
        stream: false
      })
    }
  }

  if (command === 'generate' && ['image', 'video', 'audio', 'music', 'talking-head'].includes(subcommand)) {
    const tool = {
      image: 'generateImage',
      video: 'generateVideo',
      audio: 'generateAudio',
      music: 'generateMusic',
      'talking-head': 'generateTalkingHead'
    }[subcommand]
    const uploads = [
      ...(Array.isArray(options.upload) ? options.upload : []),
      ...(options.image ? [`references=${options.image}`] : []),
      ...(options.audio ? [`audio=${options.audio}`] : [])
    ]
    const input = await applyUploads(baseUrl, {
      ...jsonInput(options.input),
      ...(rest.length ? { prompt: rest.join(' ') } : {}),
      ...(options.model ? { model: options.model } : {})
    }, uploads)
    return { kind: 'job', value: await invoke(baseUrl, tool, input) }
  }

  if (command === 'job' && subcommand === 'list') {
    return { kind: 'jobs', value: await invoke(baseUrl, 'job.list', options.limit ? { limit: Number(options.limit) } : {}) }
  }
  if (command === 'job' && subcommand === 'get') {
    const job = required(rest[0], 'JOB', 'Run: giz job get JOB')
    return { kind: 'job', value: await invoke(baseUrl, 'job.get', { job }) }
  }
  if (command === 'job' && subcommand === 'cancel') {
    const job = required(rest[0], 'JOB', 'Run: giz job cancel JOB')
    return { kind: 'job', value: await invoke(baseUrl, 'job.cancel', { job }) }
  }
  if (command === 'job' && subcommand === 'wait') {
    const id = required(rest[0], 'JOB', 'Run: giz job wait JOB')
    while (true) {
      const job = await invoke(baseUrl, 'job.get', { job: id })
      if (['completed', 'failed', 'cancelled'].includes(job.status)) return { kind: 'job', value: job, exitCode: job.status === 'completed' ? 0 : 1 }
      if (process.stderr.isTTY) process.stderr.write(`\r${job.id}  ${job.status}  ${job.message || ''}`.slice(0, 120))
      await new Promise((resolve) => setTimeout(resolve, 1000))
    }
  }

  if (command === 'drive') {
    const mappings = {
      list: () => ['drive.list', { path: rest[0] || '' }],
      search: () => ['drive.search', { query: required(rest.join(' '), 'QUERY', 'Run: giz drive search QUERY') }],
      read: () => ['drive.readFile', { path: required(rest[0], 'PATH', 'Run: giz drive read PATH') }],
      mkdir: () => ['drive.makeDirectory', { path: required(rest[0], 'PATH', 'Run: giz drive mkdir PATH') }],
      move: () => ['drive.movePath', {
        from: required(rest[0], 'FROM', 'Run: giz drive move FROM TO'),
        to: required(rest[1], 'TO', 'Run: giz drive move FROM TO')
      }],
      delete: () => ['drive.deletePath', { path: required(rest[0], 'PATH', 'Run: giz drive delete PATH') }]
    }
    if (subcommand === 'write') {
      const drivePath = required(rest[0], 'PATH', 'Run: giz drive write PATH --content TEXT')
      let content = options.content
      let encoding = 'utf8'
      if (options.file) {
        const buffer = await readFile(String(options.file))
        content = buffer.toString('base64')
        encoding = 'base64'
      }
      required(content, 'CONTENT', 'Use --content TEXT or --file LOCAL_PATH.')
      return {
        kind: 'result',
        value: await invoke(baseUrl, 'drive.writeFile', {
          path: drivePath,
          content: String(content),
          encoding,
          ...(options.computer ? { computer: options.computer } : {})
        })
      }
    }
    const mapping = mappings[subcommand === 'ls' ? 'list' : subcommand]
    if (!mapping) throw new CliError(`Unknown drive command "${subcommand || ''}".`, 'Run: giz drive --help')
    const [tool, input] = mapping()
    return {
      kind: 'result',
      value: await invoke(baseUrl, tool, { ...input, ...(options.computer ? { computer: options.computer } : {}) })
    }
  }

  if (command === 'table' && subcommand === 'list') {
    return { kind: 'result', value: await invoke(baseUrl, 'workspace.objects', {}) }
  }

  if (command === 'table' && subcommand === 'get') {
    const object = required(rest[0], 'TABLE', 'Run: giz table get task')
    return { kind: 'result', value: await invoke(baseUrl, 'workspace.objects', { object }) }
  }

  if (command === 'table' && subcommand === 'action') {
    const view = required(rest[0], 'TABLE', 'Run: giz table action TABLE ACTION [--id ID] --input JSON')
    const action = required(rest[1], 'ACTION', 'Run: giz table get TABLE to see its actions')
    // Namespaced table tools use their canonical external contract and table ownership checks.
    if (action.startsWith('table.')) {
      if (options.id !== undefined) throw new CliError('Table tools do not take --id.', 'Put row IDs in --input.')
      return { kind: 'result', value: await invoke(baseUrl, action, { ...jsonInput(options.input), table: view }) }
    }
    const id = options.id === undefined ? undefined : String(options.id).includes(',') ? String(options.id).split(',') : String(options.id)
    return {
      kind: 'result',
      value: await invoke(baseUrl, 'workspace.executeAction', { view, action, ...(id === undefined ? {} : { dataId: id }), data: jsonInput(options.input) })
    }
  }

  if (command === 'table' && ['read', 'write'].includes(subcommand)) {
    const table = required(rest[0], 'TABLE', `Run: giz table ${subcommand} TABLE_PATH --input JSON`)
    return {
      kind: 'result',
      value: await invoke(baseUrl, subcommand === 'read' ? 'table.readRows' : 'table.writeRows', {
        ...jsonInput(options.input),
        table,
        ...(options.computer ? { computer: options.computer } : {})
      })
    }
  }

  if (command === 'upload') {
    const localFile = required(subcommand, 'LOCAL_PATH', 'Run: giz upload ./reference.png')
    return { kind: 'result', value: await uploadMedia(baseUrl, localFile) }
  }

  if (command === 'computer') {
    if (subcommand === 'list') return { kind: 'computers', value: await invoke(baseUrl, 'computer.list', {}) }
    const computer = options.computer || (subcommand === 'exec' ? undefined : rest[0])
    if (subcommand === 'get') return { kind: 'result', value: await invoke(baseUrl, 'computer.get', computer ? { computer } : {}) }
    if (subcommand === 'start' || subcommand === 'stop') {
      return {
        kind: 'result',
        value: await invoke(baseUrl, `computer.${subcommand}`, computer ? { computer } : {})
      }
    }
    if (subcommand === 'exec') {
      if (!rest.length) throw new CliError('COMMAND is required.', 'Run: giz computer exec -- ls -la')
      const stdin = options['stdin-file'] ? await readFile(String(options['stdin-file']), 'utf8') : options.stdin
      const value = await invoke(baseUrl, 'computer.exec', {
        command: rest,
        ...(stdin !== undefined ? { stdin: String(stdin) } : {}),
        ...(options['deadline-ms'] !== undefined ? { deadlineMs: Number(options['deadline-ms']) } : {}),
        ...(options.cwd ? { cwd: options.cwd } : {}),
        ...(computer ? { computer } : {})
      })
      return { kind: 'result', value, exitCode: value.exitCode }
    }
    throw new CliError(`Unknown computer command "${subcommand || ''}".`, 'Run: giz computer --help')
  }

  if (command === 'app') {
    const computer = options.computer ? { computer: options.computer } : {}
    if (subcommand === 'list') {
      return { kind: 'result', value: await invoke(baseUrl, 'app.list', computer) }
    }
    if (subcommand === 'save' || subcommand === 'create') {
      const input = jsonInput(options.input)
      return { kind: 'result', value: await invoke(baseUrl, 'app.save', { ...input, ...computer }) }
    }
    if (subcommand === 'run') {
      const id = required(rest[0], 'APP_ID', 'Run: giz app run APP_ID --expected-revision REVISION')
      return { kind: 'result', value: await invoke(baseUrl, 'app.run', { ...computer, id, expectedRevision: appRevision(options) }) }
    }
    if (subcommand === 'publish') {
      const id = required(rest[0], 'APP_ID', 'Run: giz app publish APP_ID private|workspace|public')
      const visibility = required(rest[1] || options.visibility, 'VISIBILITY', 'Run: giz app publish APP_ID private|workspace|public')
      return { kind: 'result', value: await invoke(baseUrl, 'app.publish', { ...computer, id, visibility, expectedRevision: appRevision(options) }) }
    }
    if (subcommand === 'open') {
      const id = required(rest[0], 'APP_ID', 'Run: giz app open APP_ID')
      return { kind: 'result', value: await invoke(baseUrl, 'app.open', { ...computer, id }) }
    }
    if (subcommand === 'delete') {
      const id = required(rest[0], 'APP_ID', 'Run: giz app delete APP_ID')
      return { kind: 'result', value: await invoke(baseUrl, 'app.delete', { ...computer, id, expectedRevision: appRevision(options) }) }
    }
    throw new CliError(`Unknown app command "${subcommand || ''}".`, 'Run: giz app --help')
  }

  if (command === 'connection') {
    if (subcommand === 'list') {
      return {
        kind: 'result',
        value: await invoke(baseUrl, 'capability.status', {
          ...(options.computer ? { computer: options.computer } : {})
        })
      }
    }
    throw new CliError(`Unknown connection command "${subcommand || ''}".`, 'Run: giz connection --help')
  }

  if (command === 'plugin') {
    const computer = options.computer ? { computer: options.computer } : {}
    if (subcommand === 'list' || subcommand === 'search') {
      const query = subcommand === 'search'
        ? required(rest.join(' '), 'QUERY', 'Run: giz plugin search QUERY [--origin catalog|skill|mcp]')
        : undefined
      return {
        kind: 'result',
        value: await invoke(baseUrl, 'plugin.catalog', {
          ...(query ? { query } : { origin: 'installed' }),
          ...(query && options.origin ? { origin: options.origin } : {}),
          ...(options.limit ? { limit: Number(options.limit) } : {}),
          ...computer
        })
      }
    }
    if (subcommand === 'inspect') {
      const drivePath = required(rest[0], 'PATH', 'Run: giz plugin inspect DRIVE_PATH')
      return { kind: 'result', value: await invoke(baseUrl, 'plugin.catalog', { path: drivePath, ...computer }) }
    }
    if (subcommand === 'install') {
      const source = options.path
        ? { path: options.path }
        : { id: required(rest[0], 'ID', 'Run: giz plugin install ID --query QUERY, or giz plugin install --path DRIVE_PATH') }
      return {
        kind: 'result',
        value: await invoke(baseUrl, 'plugin.install', {
          ...source,
          ...(options.query ? { query: options.query } : {}),
          ...computer
        })
      }
    }
    if (['update', 'enable', 'disable', 'remove'].includes(subcommand)) {
      const name = required(rest[0], 'NAME', `Run: giz plugin ${subcommand} NAME`)
      return { kind: 'result', value: await invoke(baseUrl, 'plugin.manage', { operation: subcommand, name, ...computer }) }
    }
    if (subcommand === 'publish') {
      const drivePath = required(rest[0], 'PATH', 'Run: giz plugin publish DRIVE_PATH --visibility organization|public')
      const visibility = required(options.visibility, 'VISIBILITY', 'Add --visibility organization|public.')
      return {
        kind: 'result',
        value: await invoke(baseUrl, 'plugin.manage', {
          operation: 'publish',
          path: drivePath,
          visibility,
          ...(options.organization ? { organizationId: options.organization } : {}),
          ...computer
        })
      }
    }
    if (subcommand === 'unpublish') {
      const releaseId = required(rest[0], 'RELEASE', 'Run: giz plugin unpublish RELEASE')
      return { kind: 'result', value: await invoke(baseUrl, 'plugin.manage', { operation: 'unpublish', releaseId }) }
    }
    throw new CliError(`Unknown plugin command "${subcommand || ''}".`, 'Run: giz plugin --help')
  }

  if (command === 'agent') {
    if (subcommand === 'start') {
      return {
        kind: 'result',
        value: await invoke(baseUrl, 'agent.start', {
          ...jsonInput(options.input),
          ...(options.computer ? { computer: options.computer } : {})
        })
      }
    }
    if (subcommand === 'status' || subcommand === 'cancel') {
      const turnId = required(rest[0], 'TURN', `Run: giz agent ${subcommand} TURN`)
      return {
        kind: 'result',
        value: await invoke(baseUrl, `agent.${subcommand}`, {
          turnId,
          ...(subcommand === 'status' && options.wait ? { wait: true } : {})
        })
      }
    }
    throw new CliError(`Unknown agent command "${subcommand || ''}".`, 'Run: giz agent --help')
  }

  if (command === 'invoke') {
    const tool = required(subcommand, 'TOOL', 'Run: giz invoke TOOL --input JSON')
    return { kind: 'result', value: await invoke(baseUrl, tool, jsonInput(options.input)) }
  }

  if (command === 'mcp' && subcommand === 'url') {
    return { kind: 'message', value: mcpEndpoint(baseUrl, options.target || 'gizai') }
  }
  if (command === 'mcp' && subcommand === 'serve') {
    await serveMcp(baseUrl, options.target || 'gizai')
    return
  }
  if (command === 'mcp' && subcommand === 'check') {
    return { kind: 'result', value: await checkMcp(baseUrl, options.target || 'gizai') }
  }
  if (command === 'mcp' && subcommand === 'add') {
    const client = required(rest[0], 'CLIENT', 'Run: giz mcp add codex|claude')
    if (!['codex', 'claude'].includes(client)) throw new CliError(`Unsupported MCP client "${client}".`, 'Supported clients: codex, claude')
    const transport = options.transport || 'stdio'
    if (!['stdio', 'http'].includes(transport)) throw new CliError('MCP transport must be stdio or http.')
    const mcpTarget = options.target || 'gizai'
    const endpoint = mcpEndpoint(baseUrl, mcpTarget)
    const serverName = mcpTarget === 'gizstack' ? 'gizstack' : 'giz'
    const target = transport === 'stdio'
      ? ['--env', `GIZ_CONFIG=${configPath}`, '--', process.execPath, fileURLToPath(import.meta.url), 'mcp', 'serve', '--base-url', baseUrl, '--target', mcpTarget]
      : client === 'codex' ? ['--url', endpoint, '--oauth-resource', endpoint] : [endpoint]
    runExternal(client, ['mcp', 'add', ...(client === 'claude' ? ['--scope', 'user', '--transport', transport] : []), serverName, ...target],
      `Install ${client === 'codex' ? 'Codex: npm install -g @openai/codex' : 'Claude Code: npm install -g @anthropic-ai/claude-code'}`, transport === 'http')
    return { kind: 'message', value: `Giz was added to ${client} (${transport}). ${transport === 'stdio'
      ? 'Run giz auth login, then giz mcp check --json before starting a headless session.'
      : client === 'claude' ? 'Open Claude Code and run /mcp to sign in.' : 'Complete the browser approval opened by Codex.'}` }
  }

  if (command === 'skill' && subcommand === 'install') {
    const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'skills')
    if (options.yes !== true) {
      if (!process.stdin.isTTY) {
        throw new CliError('Installing skills via npx requires confirmation.', 'Run: giz skill install --yes')
      }
      const ask = createInterface({ input: process.stdin, output: process.stderr })
      const answer = await ask.question(`Run 'npx skills add ${root}' to install Giz skills? [y/N] `)
      ask.close()
      if (!/^y(es)?$/i.test(answer.trim())) return { kind: 'message', value: 'Skill installation cancelled.' }
    }
    runExternal('npx', ['skills', 'add', root, '--skill', '*', '--agent', 'universal', '--copy', '-y'], 'Install Node.js 20 or newer first.', true)
    return { kind: 'message', value: 'Giz Skill installed for available AI agents.' }
  }

  throw new CliError(`Unknown command "${[command, subcommand].filter(Boolean).join(' ')}".`, 'Run: giz --help')
}

function runExternal(command, args, hint, interactive = false) {
  const result = spawnSync(command, args, { encoding: 'utf8', stdio: interactive ? ['inherit', 2, 2] : ['inherit', 'pipe', 'pipe'] })
  if (result.error?.code === 'ENOENT') throw new CliError(`${command} is not installed.`, hint)
  if (result.error || result.status !== 0) throw new CliError(
    `${command} failed (${result.error?.code || result.signal || result.status}): ${(result.stderr || result.stdout || result.error?.message || '').trim()}`
  )
  if (result.stderr || result.stdout) process.stderr.write(result.stderr + result.stdout)
}

function print(kind, value, json, output = process.stdout) {
  if (json) {
    output.write(`${JSON.stringify(value, null, 2)}\n`)
    return
  }
  if (kind === 'help' || kind === 'message') {
    output.write(`${value}\n`)
    return
  }
  if (kind === 'auth' && value.identity?.type === 'computer') {
    output.write(`Signed in as a Computer identity (owner ${value.email || value.name})\n`)
    return
  }
  if (kind === 'models') {
    const rows = value.models || []
    for (const model of rows) output.write(`${model.id}\t${model.type}\t${model.provider || '-'}\t${model.label}\n`)
    output.write(`\n${rows.length} models\n`)
    return
  }
  if (kind === 'jobs') {
    for (const job of value.jobs || []) output.write(`${job.id}\t${job.status}\t${job.tool}\t${job.createdAt}\n`)
    return
  }
  if (kind === 'computers') {
    for (const computer of value.computers || []) {
      output.write(`${computer.id}\t${computer.status || '-'}\t${computer.isDefault ? 'default' : '-'}\t${computer.name}\n`)
    }
    return
  }
  if (kind === 'job') {
    output.write(`${value.id}  ${value.status}\n`)
    if (value.message) output.write(`${value.message}\n`)
    if (value.error) output.write(`Error: ${value.error}\n`)
    if (value.result) output.write(`${JSON.stringify(value.result, null, 2)}\n`)
    if (!['completed', 'failed', 'cancelled'].includes(value.status)) {
      output.write(`Run: giz job wait ${value.id}\n`)
    }
    return
  }
  output.write(`${JSON.stringify(value, null, 2)}\n`)
}

// giz.ai's commands, a synopsis each: the overview lists them, and gizCommand routes their names here, not to the
// toolchain. The one list of them.
const GIZ_LINES = [
  'giz auth login [--device]',
  'giz uninstall [--yes] [--credentials]',
  'giz api-key list|create|revoke',
  'giz chat MODEL "your prompt"',
  'giz model list [--type TYPE] [--search TEXT]',
  'giz model get MODEL',
  'giz model run MODEL --input JSON [--upload FIELD=LOCAL_PATH]',
  'giz generate image|video|music|talking-head "PROMPT" [--model MODEL]',
  'giz generate audio --input JSON [--model MODEL]',
  'giz job list|get|wait|cancel [JOB]',
  'giz credits',
  'giz drive ls|list|search|read|write|mkdir|move|delete',
  'giz table list|get|read|write|action',
  'giz upload LOCAL_PATH',
  'giz computer list|get|start|stop|exec',
  'giz app list|create|save|run|publish|open|delete',
  'giz plugin list|search|inspect|install|update|enable|disable|remove|publish|unpublish',
  'giz connection list',
  'giz agent start|status|cancel',
  'giz engine run claude "instruction" [--dir path]',
  'giz mcp url|serve|check|add',
  'giz skill install',
  'giz invoke TOOL --input JSON'
]

function help(command) {
  if (command === 'uninstall') return `Usage
  giz uninstall [--yes] [--credentials]

Removes the Gizlang toolchain (${toolchainRoot()}; GIZ_INSTALL names another folder) after a confirmation.
--yes skips the confirmation. --credentials also removes your giz.ai login (${configPath}).
It prints the command that removes @gizai/cli itself.`
  if (command === 'engine') return `Usage
  giz engine run claude "instruction" [--dir path]

Runs the official Claude Code in an isolated worktree. Connect Claude Code in Giz first.
Progress and the final diff, files and summary are returned. Interrupting stops the engine.`
  if (command === 'api-key') return `Usage
  giz api-key list
  giz api-key create "My app" [--scopes giz.inference,giz.read] [--expires ISO_TIMESTAMP]
  giz api-key revoke KEY_ID

The secret is shown only when the key is created.`
  if (command === 'credits') return `Usage
  giz credits

Prints your remaining credit (purchased and plan), when plan credit resets, and this month's spend and charges.
In a workspace it prints the workspace's monthly budget. Read it before paid batch work.`
  if (command === 'chat') return `Usage
  giz chat MODEL "your prompt"
  giz chat MODEL --input '{"messages":[{"role":"user","content":"Hello"}]}'`
  if (command === 'model') return `Usage
  giz model list [--type TYPE] [--search TEXT]
  giz model get MODEL
  giz model run MODEL --input JSON [--upload FIELD=LOCAL_PATH]

Run model get first. Its live input schema is the source of truth. Repeat --upload for multiple media inputs.
model run returns a job immediately. Retrieve the result with giz job wait JOB_ID, or poll with giz job get JOB_ID.
For speech-to-text, use model run with the audio field returned by model get. Callback/webhook delivery is not supported.`
  if (command === 'generate') return `Usage
  giz generate image|video|music|talking-head "PROMPT" [--model MODEL]
  giz generate audio --input '{"purpose":"speech","script":"Hello"}' [--model MODEL]
  giz generate audio --input '{"purpose":"sound","prompt":"Rain","duration":5}'

Options
  --image LOCAL_PATH       Upload a visual reference
  --audio LOCAL_PATH       Upload speech audio
  --upload FIELD=PATH      Upload into an exact tool field
  --input JSON             Input matching the tool schema (@FILE reads a file, - reads stdin)

For model-specific audio options, inspect giz model get MODEL and pass supported fields in settings (for example settings.speed), not at the top level.
Generation returns a job immediately; use giz job wait JOB_ID for its result.`
  if (command === 'drive') return `Usage
  giz drive ls [PATH]  (list alias)
  giz drive search QUERY
  giz drive read PATH
  giz drive write PATH --content TEXT
  giz drive write PATH --file LOCAL_PATH
  giz drive mkdir PATH
  giz drive move FROM TO
  giz drive delete PATH`
  if (command === 'table') return `Usage
  giz table list
  giz table get TABLE
  giz table read TABLE [--input JSON] [--computer COMPUTER]
  giz table write TABLE --input JSON [--computer COMPUTER]
  giz table action TABLE ACTION [--id ID[,ID...]] --input JSON

TABLE is a table's Drive path (for example Sales/Customers.view.ts) or a business object name from giz table list
(for example task, issue, requirement). giz table get shows its fields, the row changes it accepts (writes) and its
actions. Namespaced table actions (such as table.updateSchema) use the table tool contract; an object without a write changes only through its actions. Use --org to work in an organization.
read input:  {"select":["name"],"filters":[{"field":"status","operator":"eq","value":"open"}],"limit":50}
write input: {"create":[{"name":"Acme"}],"update":[{"id":"ROW_ID","status":"done"}],"remove":["ROW_ID"]}
One write is one change people can undo in the table. At most 200 rows per write.`
  if (command === 'computer') return `Usage
  giz computer list
  giz computer get|start|stop [COMPUTER]
  giz computer exec [--computer COMPUTER] [--cwd PATH] [--deadline-ms MS] [--stdin TEXT|--stdin-file PATH] -- COMMAND [ARGS...]`
  if (command === 'app') return `Usage
  giz app list [--computer COMPUTER]
  giz app create|save [--computer COMPUTER] --input JSON
  giz app run APP_ID --expected-revision REVISION [--computer COMPUTER]
  giz app publish APP_ID private|workspace|public --expected-revision REVISION [--computer COMPUTER]
  giz app open APP_ID [--computer COMPUTER]
  giz app delete APP_ID --expected-revision REVISION [--computer COMPUTER]`
  if (command === 'plugin') return `Usage
  giz plugin list [--computer COMPUTER]
  giz plugin search QUERY [--origin catalog|skill|mcp] [--limit N]
  giz plugin inspect DRIVE_PATH
  giz plugin install ID --query QUERY [--computer COMPUTER]
  giz plugin install --path DRIVE_PATH [--computer COMPUTER]
  giz plugin update|enable|disable|remove NAME [--computer COMPUTER]
  giz plugin publish DRIVE_PATH --visibility organization|public [--organization ORG]
  giz plugin unpublish RELEASE

A plugin (Agent Plugins 1.0) bundles skills, MCP servers and Agents; it is what you install, turn off and share.`
  if (command === 'connection') return `Usage
  giz connection list [--computer COMPUTER]`
  if (command === 'agent') return `Usage
  giz agent start [--computer COMPUTER] --input JSON
  giz agent status TURN [--wait]
  giz agent cancel TURN`
  if (command === 'mcp') return `Usage
  giz mcp url
  giz mcp serve
  giz mcp check --json
  giz mcp add codex|claude [--transport stdio|http]

stdio (default) shares giz auth login and refreshes tokens automatically.
http uses the client's own OAuth login. Install the chosen client first.`
  if (command === 'auth') return `Usage
  giz auth login [--device]
  giz auth status
  giz auth logout`
  return `Giz CLI — Local AI inference, Gizlang toolchain, and Giz Cloud

Local AI (binary-only runtime, zero login, zero telemetry — auto-downloaded & SHA-256 verified on first use)
  giz serve MODEL [--port 8000]          Serve a local model (OpenAI, Anthropic, MCP APIs)
  giz ai chat MODEL [PROMPT]             Chat with a local model in the terminal
  giz pull MODEL                         Download weights into local model cache
  giz monitor                            Live GPU VRAM, KV cache, and throughput dashboard

Giz Cloud
${GIZ_LINES.map((line) => `  ${line}`).join('\n')}

Use giz COMMAND --help for parameters and examples.

Gizlang (giz COMMAND; the toolchain is installed on first use, with its size shown)
${gizlangCommands()}
  Docs: https://gizstack.com/docs

Global options
  --json                 Machine-readable JSON output
  --base-url URL         Another Giz deployment
  --org ORGANIZATION     Organization id to work in (or GIZ_ORGANIZATION)
  --no-open              Print the login URL without opening a browser

Docs: https://gizstack.com/docs`
}

// The toolchain's public commands by group, as its own help shows them, from the generated table (toolchain.mjs GROUPS),
// so the list needs no download.
function gizlangCommands() {
  return GROUPS.map((group) => `  ${group.name}:\n` +
    group.commands.map((command) => `    ${command.name.padEnd(13)} ${command.summary}`).join('\n')).join('\n')
}

// Removes the toolchain's folder and nothing else: requires the dedicated .giz-install sentinel beside bin/gizlang.
async function uninstall(options) {
  const root = path.resolve(toolchainRoot())
  const after = `\nTo remove @gizai/cli itself, run: ${installSource().remove ?? 'npm uninstall -g @gizai/cli'}`
  const removed = []
  if (existsSync(root)) {
    const home = path.resolve(os.homedir())
    if (root === path.parse(root).root || root === home) {
      throw new CliError(`Refusing to remove ${root}: not a dedicated Gizlang install folder.`)
    }
    if (!existsSync(path.join(root, INSTALL_SENTINEL)) || !existsSync(installedProgram('gizlang'))) {
      throw new CliError(`${root} does not contain a Gizlang toolchain sentinel (${INSTALL_SENTINEL}) and bin/giz; nothing was removed.`)
    }
    if (options.yes !== true) {
      if (!process.stdin.isTTY) throw new CliError(`Removing ${root} needs a confirmation.`, 'Run: giz uninstall --yes')
      const ask = createInterface({ input: process.stdin, output: process.stderr })
      const login = options.credentials === true ? ` and your giz.ai login (${configPath})` : ''
      const answer = await ask.question(`Remove the Gizlang toolchain at ${root}${login}? [y/N] `)
      ask.close()
      if (!/^y(es)?$/i.test(answer.trim())) return `Nothing was removed.${after}`
    }
    rmSync(root, { recursive: true, force: true })
    removed.push(root)
  }
  if (options.credentials === true && existsSync(configPath)) {
    rmSync(configPath)
    removed.push(configPath)
  }
  return (removed.length ? `Removed ${removed.join(' and ')}.` : `The Gizlang toolchain is not installed (${root}).`) + after
}

// giz.ai's commands are GIZ_LINES' (and help, models and the update check); every other is the toolchain's.
function gizCommand(name) {
  return ['help', 'models', '__update-check'].includes(name) || GIZ_LINES.some((line) => line.split(' ')[1] === name)
}

async function main() {
  const { positionals, options } = parse(process.argv.slice(2))
  const [first, second] = positionals
  if (positionals.length === 0 && !options.help && !options.version) {
    const unknown = Object.keys(options).find((k) => !['help', 'h', 'version', 'v', 'json', 'base-url', 'org'].includes(k))
    if (unknown) {
      console.error(`giz: unknown flag --${unknown}\nRun \`giz help\` for usage.`)
      process.exitCode = 2
      return
    }
  }
  // One upgrade for all that npm installed: this package with the manager that owns it, then the toolchain's own
  // `upgrade`. `giz update` was this package's alone, beside the toolchain's `giz upgrade`.
  // With a flag (--check, --version X) it is the toolchain's alone. It fails when either part fails.
  if (first === 'upgrade' && positionals.length === 1 && Object.keys(options).length === 0) {
    const source = installSource()
    let failed = false
    if (source.type !== 'source') {
      try { console.log((await explicitUpdate({ version: CLI_VERSION, source })).message) } catch (error) {
        console.error(`giz: ${error.message}`)
        failed = true
      }
    }
    if (existsSync(installedProgram('gizlang'))) await runToolchain('gizlang', process.argv.slice(2))
    if (failed) process.exitCode = 1
    return
  }
  const asked = first === 'help' ? second : first
  if (asked && !gizCommand(asked) && toolchainCommand(asked)) {
    // Print built-in command synopsis for `--help` / `help CMD` without triggering a 48 MB toolchain download.
    if ((first === 'help' || options.help === true) && !existsSync(installedProgram('gizlang'))) {
      for (const group of GROUPS) {
        const entry = group.commands.find((c) => c.name === asked)
        if (entry) {
          console.log(`usage: giz ${entry.synopsis}\n\n${entry.summary}\n\nDocs: https://gizstack.com/docs`)
          return
        }
      }
    }
    await runToolchain('gizlang', process.argv.slice(2))
    return
  }
  if (positionals[0] === '__update-check') {
    await runCommand('', positionals, options)
    return
  }
  const source = installSource()
  const saved = await readConfig()
  const updateMode = ['notify', 'off'].includes(saved?.updates?.mode) ? saved.updates.mode : 'notify'
  void maybeNotify({ version: CLI_VERSION, source, mode: updateMode, env: { ...process.env, GIZ_JSON: options.json === true ? '1' : process.env.GIZ_JSON } }).catch(() => {})
  const requiresAuth = positionals.length && !options.help && !options.version &&
    !(positionals[0] === 'auth' && ['login', 'logout'].includes(positionals[1])) &&
    !['help', 'uninstall', '__update-check'].includes(positionals[0])
  const computer = requiresAuth && !process.env.GIZ_TOKEN && !saved?.access_token ? await computerIdentity() : undefined
  const baseUrl = String(options['base-url'] || process.env.GIZ_URL || saved?.baseUrl || computer?.baseUrl || DEFAULT_URL).replace(/\/+$/, '')
  if (typeof options.org === 'string') process.env.GIZ_ORGANIZATION = options.org
  options.input = await inputText(options.input)
  const output = await runCommand(baseUrl, positionals, options)
  if (output) {
    print(output.kind, output.value, options.json === true)
    process.exitCode = output.exitCode ?? (output.value?.isError ? 1 : 0)
  }
}

main().catch((error) => {
  const { options } = parse(process.argv.slice(2))
  const json = options.json === true
  // fetch rejects with a TypeError when the network or the server cannot be reached.
  const unreachable = error instanceof TypeError && error.message === 'fetch failed'
  const failure = unreachable
    ? { message: `Could not reach the Giz server (${error.cause?.code || error.cause?.message || 'network error'}).`,
        hint: 'Check your network connection, then run the same command again.' }
    : { message: String(error?.message || error), hint: error?.hint, status: error?.status }
  print('message', json ? { error: failure } : `Error: ${failure.message}${failure.hint ? `\nHint: ${failure.hint}` : ''}`, json, process.stderr)
  process.exitCode = 1
})
