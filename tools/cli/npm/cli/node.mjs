// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

// The Node.js version this package needs (package.json "engines"), checked before any other module loads: an older
// Node.js fails on a newer import with a syntax error that says nothing about the cause. This file must itself load
// on any Node.js that knows modules.
const [major, minor] = process.versions.node.split('.').map(Number)
if (major < 20 || (major === 20 && minor < 12)) {
  process.stderr.write(
    `giz needs Node.js 20.12 or later; this is Node.js ${process.versions.node}.\n` +
    'Install a newer one (https://nodejs.org, or `nvm install --lts`), then run the command again.\n'
  )
  process.exit(1)
}
