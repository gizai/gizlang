// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

// An object literal where a Record is expected fills it, with quoted keys too; a method signature in an object type;
// Uint8Array; and the Web platform's globals (Request, Response, URL, performance, Date) with no import.
const ESCAPE: Record<string, string> = { "&": "&amp;", "<": "&lt;", plain: "x" };
console.log(`${ESCAPE["<"] ?? ""} ${ESCAPE["plain"] ?? ""} ${Object.keys(ESCAPE).length}`);
type Greeter = { greet(name: string): string; times: number };
const g: Greeter = { greet: (name: string) => `hi ${name}`, times: 2 };
console.log(g.greet("ada"));
const data: Uint8Array = new TextEncoder().encode("abc");
console.log(`${data.length}`);
function answer(request: Request): Response { return new Response(`path ${new URL(request.url).pathname}`, { status: 201 }); }
const reply = answer(new Request("http://x/a/b"));
console.log(`${reply.status}`);
console.log(`${Number.isFinite(performance.now())} ${performance.now() >= 0} ${Date.now() > 0}`);
let malformed = "";
try { decodeURIComponent("100%"); } catch (error) { malformed = error.name; }
console.log(`${decodeURIComponent("a%20b%C3%A9")} ${malformed}`);
