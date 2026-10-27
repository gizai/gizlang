// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

import { lstat, readFile } from 'node:fs/promises'
import { request } from 'node:http'

export const IDENTITY_SOCKET = '/opt/giz/identity/identity.sock'

// One-release bridge: the managed CLI overlay can arrive before the Region gateway migration.
export async function resolveIdentitySocket() {
  try {
    await lstat(IDENTITY_SOCKET)
    return IDENTITY_SOCKET
  } catch (error) {
    if (error.code !== 'ENOENT') throw error
    return '/run/giz/identity.sock'
  }
}
let cached
let pending

// The release overlay owns this stamp; outside npm installations do not have it.
export async function managedRevision() {
  return readFile(new URL('../REVISION', import.meta.url), 'utf8').catch(error => {
    if (error.code !== 'ENOENT') throw error
  })
}

// The CLI never accepts a socket path from options, environment, or request data.
export async function computerIdentity(rejectedToken) {
  if (cached?.access_token !== rejectedToken && cached?.expires_at > Date.now() + 60_000) return cached
  pending ??= resolveIdentitySocket().then(socketPath => new Promise((resolve, reject) => {
    const req = request({ socketPath, path: '/token', method: 'POST',
      headers: { 'content-length': '0' } }, res => {
      let body = ''
      res.setEncoding('utf8')
      res.on('data', chunk => {
        body += chunk
        if (body.length > 16_384) req.destroy(new Error('The Computer identity response is too large.'))
      })
      res.on('error', reject)
      res.on('end', () => {
        try {
          const value = JSON.parse(body)
          if (res.statusCode !== 200) throw new Error(value.error_description || value.message || 'The Computer identity is unavailable.')
          const url = new URL(value.baseUrl)
          if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password ||
              url.pathname !== '/' || url.search || url.hash || !value.access_token ||
              value.token_type !== 'Bearer' || Number(value.expires_in) <= 0 || Number(value.expires_in) > 900) {
            throw new Error('The Computer identity response is invalid.')
          }
          cached = { access_token: value.access_token, baseUrl: url.origin,
            expires_at: Date.now() + Number(value.expires_in) * 1000 }
          resolve(cached)
        } catch (error) { reject(error) }
      })
    })
    req.on('error', async error => {
      if (error.code !== 'ENOENT') return reject(error)
      try {
        await lstat(socketPath)
        reject(new Error('Cannot reach the Computer identity service. Try again shortly.'))
      } catch (lookupError) {
        if (lookupError.code !== 'ENOENT') return reject(lookupError)
        try {
          if (await managedRevision() !== undefined) {
            reject(new Error('Cannot verify the Computer identity. Try again shortly or contact the owner.'))
          } else resolve(undefined)
        } catch (error) { reject(error) }
      }
    })
    req.setTimeout(10_000, () => req.destroy(new Error('The Computer identity response timed out.')))
    req.end()
  })).catch(error => {
    error.hint = 'Check that the Computer is running and try again; if it is blocked, contact the owner or an organization admin.'
    throw error
  }).finally(() => { pending = undefined })
  return pending
}
