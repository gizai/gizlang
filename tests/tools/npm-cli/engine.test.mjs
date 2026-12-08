// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { mkdtemp, writeFile, readFile, rm, mkdir } from 'node:fs/promises'
import { execFileSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { runEngine } from '../../../tools/cli/npm/cli/engine.mjs'

test('Claude engine edits an isolated worktree and returns tracked and new files plus summary', async t => {
  const directory = await mkdtemp(path.join(tmpdir(), 'giz-engine-test-'))
  t.after(() => rm(directory, { recursive: true, force: true }))
  const repo = path.join(directory, 'repo'), bin = path.join(directory, 'bin')
  await mkdir(repo); await mkdir(bin)
  const git = args => execFileSync('git', args, { cwd: repo, stdio: 'pipe' })
  git(['init']); await writeFile(path.join(repo, 'existing.txt'), 'original\n'); git(['add', '.']); git(['-c', 'user.name=Test', '-c', 'user.email=test@example.test', 'commit', '-m', 'fixture'])
  await writeFile(path.join(bin, 'claude'), `#!/usr/bin/env node
    const fs=require('node:fs');
    if(process.argv[2]==='auth') console.log(JSON.stringify({loggedIn:true,authMethod:'claude.ai'}));
    else {fs.writeFileSync('existing.txt','changed\\n');fs.writeFileSync('new.txt','new file\\n');console.log(JSON.stringify({type:'result',result:'Done'}));}
  `, { mode: 0o700 })
  const previous = process.env.PATH; process.env.PATH = bin + path.delimiter + previous
  t.after(() => { process.env.PATH = previous })
  const progress = []
  const result = await runEngine('claude', 'Edit files', repo, event => progress.push(event))
  assert.equal(result.status, 'completed'); assert.equal(result.summary, 'Done')
  assert.deepEqual(result.files.sort(), ['existing.txt', 'new.txt']); assert.match(result.diff, /\+changed/); assert.match(result.diff, /\+new file/)
  assert.equal(await readFile(path.join(repo, 'existing.txt'), 'utf8'), 'original\n')
  assert(progress.some(event => event.status === 'running'))
})
