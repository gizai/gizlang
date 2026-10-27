// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

import { spawn, execFileSync } from 'node:child_process'
import { mkdir } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import path from 'node:path'

/** Local Computer execution: official binary, existing permissions, isolated reviewable worktree. */
export async function runEngine(engine, instruction, directory = process.cwd(), progress = () => {}) {
  if (engine !== 'claude' || typeof instruction !== 'string' || !instruction.trim()) throw new Error('Run: giz engine run claude "instruction" [--dir path]')
  const git = (args, cwd = directory) => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 8 * 1024 * 1024 })
  const env = { ...process.env }
  for (const key of ['ANTHROPIC_API_KEY', 'ANTHROPIC_AUTH_TOKEN', 'ANTHROPIC_BASE_URL', 'CLAUDE_CODE_USE_BEDROCK', 'CLAUDE_CODE_USE_VERTEX', 'CLAUDE_CODE_USE_FOUNDRY']) delete env[key]
  const status = spawn('claude', ['auth', 'status'], { env, stdio: ['ignore', 'pipe', 'ignore'] })
  let login = ''
  status.stdout.on('data', chunk => { login += chunk })
  await new Promise((resolve, reject) => { status.once('error', reject); status.once('close', code => code === 0 ? resolve() : reject(new Error('Log in to Claude Code in Connections.'))) })
  const account = JSON.parse(login)
  if (!account.loggedIn || account.authMethod !== 'claude.ai') throw new Error('A Claude subscription login is required.')
  const root = git(['rev-parse', '--show-toplevel']).trim()
  const common = path.resolve(root, git(['rev-parse', '--git-common-dir']).trim())
  const worktree = path.join(common, 'giz-engine-worktrees', randomUUID())
  await mkdir(path.dirname(worktree), { recursive: true })
  git(['worktree', 'add', '--detach', worktree, 'HEAD'])
  progress({ status: 'running', engine, worktree })
  const child = spawn('claude', ['-p', instruction, '--output-format', 'stream-json', '--verbose', '--permission-mode', 'acceptEdits'],
    { cwd: worktree, env, detached: true, stdio: ['ignore', 'pipe', 'pipe'] })
  let output = '', summary = '', stopped = false
  const stop = () => { stopped = true; try { process.kill(-child.pid, 'SIGTERM') } catch {} }
  process.once('SIGTERM', stop); process.once('SIGINT', stop)
  child.stdout.on('data', chunk => {
    output += chunk
    let newline
    while ((newline = output.indexOf('\n')) >= 0) {
      const line = output.slice(0, newline); output = output.slice(newline + 1)
      try {
        const event = JSON.parse(line)
        if (event.type === 'result') summary = String(event.result || '')
        // Do not pass raw tool inputs, prompts or authorization data into the task card.
        progress({ status: 'running', event: event.type, engine, worktree })
      } catch {}
    }
  })
  child.stderr.resume()
  let exitCode
  try {
    exitCode = await new Promise((resolve, reject) => { child.once('error', reject); child.once('close', code => resolve(code)) })
  } finally { process.removeListener('SIGTERM', stop); process.removeListener('SIGINT', stop) }
  const tracked = git(['diff', '--name-only', 'HEAD'], worktree).trim().split('\n').filter(Boolean)
  const created = git(['ls-files', '--others', '--exclude-standard'], worktree).trim().split('\n').filter(Boolean)
  let diff = git(['diff', '--binary', 'HEAD'], worktree)
  for (const file of created) {
    try { diff += git(['diff', '--no-index', '--binary', '--', '/dev/null', file], worktree) }
    catch (error) {
      if (error.status !== 1) throw error
      diff += String(error.stdout)
    }
  }
  return { status: stopped ? 'canceled' : exitCode === 0 ? 'completed' : 'failed', engine, exitCode, worktree, files: [...new Set([...tracked, ...created])], diff, summary }
}
