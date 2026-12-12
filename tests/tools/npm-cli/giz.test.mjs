// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

// @gizai/cli installs the Gizlang toolchain and runs it. The commands are the toolchain's: tests/tools/gizai.test.giz
// has giz.ai's.
import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { existsSync } from 'node:fs'
import { chmod, mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { test } from 'node:test'
import { promisify } from 'node:util'
import { fileURLToPath } from 'node:url'

const cli = fileURLToPath(new URL('../../../tools/cli/npm/cli/giz.mjs', import.meta.url))
// Outside this checkout: inside one, giz runs the checkout's toolchain (checkoutToolchain), not the one under test.
process.chdir(os.tmpdir())
delete process.env.GIZ_TOOLCHAIN
const exec = promisify(execFile)
const skip = process.platform === 'win32'

/** A home whose toolchain is the shell SCRIPT, and the environment that names it. */
async function installed(script) {
  const home = await mkdtemp(path.join(os.tmpdir(), 'giz-cli-toolchain-'))
  await mkdir(path.join(home, '.giz', 'bin'), { recursive: true })
  await writeFile(path.join(home, '.giz', 'bin', 'giz'), `#!/bin/sh\n${script}\n`)
  await chmod(path.join(home, '.giz', 'bin', 'giz'), 0o755)
  return { home, env: { ...process.env, HOME: home, GIZ_INSTALL: path.join(home, '.giz') } }
}

test('every command runs the installed toolchain as giz, with its exit status and the skills of this package', { skip }, async () => {
  const { env } = await installed('echo "$GIZ_COMMAND" "$@"\n[ "$1" = skills ] && echo "$GIZ_SKILLS"\nexit 3')
  for (const args of [['run', 'main.giz', '--json'], ['help', 'deploy'], ['auth', 'status'], ['balance', '--help'], ['--version'], []]) {
    await assert.rejects(exec(process.execPath, [cli, ...args], { env }), (error) => error.code === 3 && error.stdout === `${['giz', ...args].join(' ')}\n`)
  }
  await assert.rejects(exec(process.execPath, [cli, 'skills'], { env }), (error) =>
    existsSync(path.join(error.stdout.split('\n')[1], 'giz', 'SKILL.md')))
})

test('GIZ_TOOLCHAIN runs a checkout\'s gizlang as giz and installs nothing, even when that program is missing', { skip }, async () => {
  const home = await mkdtemp(path.join(os.tmpdir(), 'giz-cli-checkout-'))
  const program = path.join(home, 'gizlang')
  await writeFile(program, '#!/bin/sh\necho "$GIZ_COMMAND" "$@"\nexit 3\n')
  await chmod(program, 0o755)
  const env = { ...process.env, HOME: home, GIZ_INSTALL: path.join(home, '.giz'), GIZ_TOOLCHAIN: program }
  await assert.rejects(exec(process.execPath, [cli, 'anything', '--flag'], { env }), (error) => error.code === 3 && error.stdout === 'giz anything --flag\n')
  await assert.rejects(exec(process.execPath, [cli, 'run', 'main.giz'], { env: { ...env, GIZ_TOOLCHAIN: path.join(home, 'none') } }),
    (error) => error.code === 1 && /The Gizlang toolchain is not installed, so giz run cannot run here/.test(error.stderr))
  assert.equal(existsSync(path.join(home, '.giz')), false)
})

test('uninstall installs nothing to remove it, and names the removal of this package after the toolchain is gone', { skip }, async () => {
  const home = await mkdtemp(path.join(os.tmpdir(), 'giz-cli-uninstall-'))
  const none = await exec(process.execPath, [cli, 'uninstall', '--yes'], { env: { ...process.env, HOME: home, GIZ_INSTALL: path.join(home, '.giz') } })
  assert.match(none.stdout, /^The Gizlang toolchain is not installed \(.*\.giz\)\.\nTo remove @gizai\/cli itself, run: npm uninstall -g @gizai\/cli\n$/)
  assert.equal(existsSync(path.join(home, '.giz')), false)
  // The toolchain removes its own folder; a refusal (its folder stays) gets no word of this package.
  const { env } = await installed('[ "$2" = --yes ] || { echo "Run: giz uninstall --yes" >&2; exit 1; }\nrm -r "$GIZ_INSTALL"\necho "Removed $GIZ_INSTALL."')
  await assert.rejects(exec(process.execPath, [cli, 'uninstall'], { env }), (error) => error.code === 1 && error.stdout === '')
  const { stdout } = await exec(process.execPath, [cli, 'uninstall', '--yes'], { env })
  assert.match(stdout, /^Removed .*\.giz\.\nTo remove @gizai\/cli itself, run: npm uninstall -g @gizai\/cli\n$/)
})

test('inside a Gizlang checkout, giz runs its toolchain', { skip }, async () => {
  const { checkoutToolchain } = await import('../../../tools/cli/npm/cli/toolchain.mjs')
  const root = fileURLToPath(new URL('../../..', import.meta.url))
  assert.equal(checkoutToolchain(path.join(root, 'ai', 'models')), path.join(root, 'bin', 'gizlang'))
  assert.equal(checkoutToolchain(os.tmpdir()), undefined)
})

test('the plugin manifest carries the npm package version', async () => {
  const read = async file => JSON.parse(await readFile(new URL(`../../../tools/cli/npm/${file}`, import.meta.url), 'utf8')).version
  assert.equal(await read('plugin.json'), await read('package.json'))
})
