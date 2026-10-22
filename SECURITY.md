# Security

Report a vulnerability in Gizlang, GizWeb, GizDB, the installer or gizstack.com privately through
[GitHub](https://github.com/gizai/gizlang/security/advisories/new) ("Report a vulnerability"). Do not open a public issue.

Include the version (`giz version`), the steps to reproduce and what you observed. Do not access data that is not
yours.

1. We confirm that we received the report within 3 working days.
2. We reproduce it and tell you whether it is a vulnerability.
3. We fix it, publish the fix and an advisory, and credit you there if you want.

Please give us 90 days, or until the fix is released, before you publish.

**In scope:** this repository, the released toolchain and GizDB server, the installer at gizstack.com/install, the npm
package `@gizai/cli`, gizstack.com and `*.giz.sh`. **Out of scope:** denial of service against the hosted service,
social engineering, and scanner output without a demonstrated impact.

The compiler, LLVM and the C runtime are trusted code: a program can do anything its process can. Running a program
you do not trust is not a vulnerability of Gizlang; isolate it in its own process or machine.
