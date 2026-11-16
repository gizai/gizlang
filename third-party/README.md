# Program component notices

The CLI reads this table. Match the link flag or the base name of a link input.
The runtime archive contains the pinned libuv objects. The driver adds the C and
GCC runtime inputs. Do not list a component when none of its inputs occurs.
Read system versions on the machine that links the program. Read the libuv pin
from `bin/gizlang`. A signed toolchain must carry this folder and a `NAME.version`
file for each bundled component. Record the version from the bundled source or
package. Do not use packages on the user's machine for an installed toolchain.

| Link flags or objects | Component | Version source | SPDX | License files | Upstream text sources |
| --- | --- | --- | --- | --- | --- |
| libgizlang_runtime.a libgizlang_runtime.so libgizlang_runtime.dylib -luv libuv.a | libuv | vendored:libuv | MIT AND BSD-2-Clause AND ISC | libuv.txt libuv-extra.txt libuv-tree.txt libuv-inet.txt | https://github.com/libuv/libuv/tree/eb497c582f5c0887add4d4658c7801e4ef412e10 |
| -lssl -lcrypto libssl.a libcrypto.a | OpenSSL | giz payload (OpenSSL.version) | Apache-2.0 | OpenSSL.txt | https://github.com/openssl/openssl/blob/openssl-3.5.4/LICENSE.txt |
| -lsqlite3 libsqlite3.a | SQLite | package:libsqlite3-dev | blessing | SQLite.txt | https://github.com/sqlite/sqlite/blob/version-3.45.1/LICENSE.md |
| -lzstd libzstd.a | zstd | package:libzstd-dev | BSD-3-Clause | zstd.txt | https://github.com/facebook/zstd/blob/v1.5.5/LICENSE |
| -ldeflate libdeflate.a | libdeflate | package:libdeflate-dev | MIT | libdeflate.txt | https://github.com/ebiggers/libdeflate/blob/v1.19/COPYING |
| -lpq libpq.a | libpq | package:libpq-dev | PostgreSQL | libpq.txt | https://github.com/postgres/postgres/blob/REL_16_14/COPYRIGHT |
| -lz libz.a | zlib | package:zlib1g-dev | Zlib | zlib.txt | https://github.com/madler/zlib/blob/v1.3/LICENSE |
| -lncurses -lncursesw -ltinfo libncurses.a libncursesw.a libtinfo.a | ncurses | package:libncurses-dev | X11-distribute-modifications-variant | ncurses.txt | https://github.com/ThomasDickey/ncurses-snapshots/blob/v6_4_20240113/COPYING |
| -lm -lpthread -ldl -lc libc.a libm.a libc_nonshared.a crt1.o Scrt1.o crti.o crtn.o | glibc | package:libc6-dev | LGPL-2.1-or-later AND LicenseRef-glibc-notices | glibc.txt glibc-notices.txt | https://github.com/bminor/glibc/tree/glibc-2.39 |
| -lgcc -lgcc_eh -lgcc_s -lstdc++ libgcc.a libgcc_s.so libstdc++.a libstdc++.so crtbegin.o crtbeginS.o crtend.o crtendS.o | GCC-runtime | package-file:crtbegin | GPL-3.0-or-later WITH GCC-exception-3.1 | GCC-runtime.txt GCC-runtime-exception.txt | https://github.com/gcc-mirror/gcc/tree/releases/gcc-13.2.0 |
| win32 libgizlang_runtime.a | libuv | vendored:libuv | MIT AND BSD-2-Clause AND ISC | libuv.txt libuv-extra.txt libuv-tree.txt libuv-inet.txt | https://github.com/libuv/libuv/tree/eb497c582f5c0887add4d4658c7801e4ef412e10 |
| win32 -lmingw32 -lmingwex -lmoldname -lm crt2.o crtbegin.o crtend.o | mingw-w64 | header:include/_mingw_mac.h:__MINGW64_VERSION_MAJOR.__MINGW64_VERSION_MINOR | LicenseRef-MinGW-w64-runtime-notices | MinGW-w64-runtime.txt | https://www.mingw-w64.org/ (llvm-mingw 20261006 share/mingw32/COPYING.MinGW-w64-runtime.txt) |
| win32 libwinpthread.a -lpthread | winpthreads | header:include/_mingw_mac.h:__MINGW64_VERSION_MAJOR.__MINGW64_VERSION_MINOR | MIT | winpthreads.txt | https://www.mingw-w64.org/ (llvm-mingw 20261006 share/mingw32/COPYING.winpthreads.txt) |
| win32 libsqlite3.a | SQLite | giz payload (SQLite.version) | blessing | SQLite.txt | https://github.com/sqlite/sqlite/blob/version-3.45.1/LICENSE.md |

The `.txt` files contain upstream text without edits. The libuv tree and inet
files contain the complete license comment from their upstream source files.
The SPDX list identifies SQLite's statement as [blessing](https://spdx.org/licenses/blessing.html)
and the ncurses text as [X11-distribute-modifications-variant](https://spdx.org/licenses/X11-distribute-modifications-variant.html).
A missing input mapping, version or text is an error.
`LicenseRef-glibc-notices` identifies the full copying notices in
`glibc-notices.txt`. The system package version reader supports Debian and
Ubuntu. Other source-build platforms need their own package version source.
A row whose first selector is `win32` describes the Windows target only, and the
other rows never match a Windows link. A `header:PATH:MACRO` source reads the
`#define` values of a toolchain header; PATH is relative to the toolchain folder
two levels above the input it names. `LicenseRef-MinGW-w64-runtime-notices` identifies
the full notices in `MinGW-w64-runtime.txt`. The mingw-w64 version also names the
winpthreads library, which ships in the same release.
When a dependency changes, check its upstream text before signing a release.
