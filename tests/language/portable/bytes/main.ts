// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

// A Uint8Array element is a number on every host: it reads into a number and takes one (a fraction dropped). A value
// past 255 is kept to its low 8 bits on Node and faults here.
const b = new Uint8Array(8);
b[1] = 200;
const n: number = b[1] + 100;
b[2] = n - 256;
const half: number = b[1] / 16;
b[3] = b[1] + 0.5;
console.log(b[1], n, b[2], half, b[3], b.length);
