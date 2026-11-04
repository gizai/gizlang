// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

// `#host` is the file the package.json "imports" names for the host: giz takes "gizlang", Node, Bun and Deno "default".
import { twice } from "#host";
console.log(`${twice(21)}`);
