#!/usr/bin/env node
// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

// The `giz` command: the Node.js version check, then the program (main.mjs), loaded only after the check passed.
import './node.mjs'

await import('./main.mjs')
