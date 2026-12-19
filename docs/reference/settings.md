---
description: Every environment variable that Vok, its libraries and its tools read, with its effect.
---
# Settings

A program, a library or the `vok` command reads the settings below from the environment. A setting has one name, its
environment variable; a flag is for what one command line does. `vok env` prints each setting with its value,
`vok env NAME` one in full, and `vok help COMMAND` those that change a command. A project's own settings are in its
`vok.json` or `package.json` ([the manifest](../guides/packages.md#declare-a-package-vokjson)).

The tables are written from the table of the command line (`tools/cli/settings.vok`). The docs suite (`tests/docs`)
fails when the code reads a variable that the table does not have.

<!-- structure:settings -->

## Install and toolchain

| Variable | Effect | Read by |
| --- | --- | --- |
| `VOK_ACCESS_TOKEN` | Access token of the gizstack.com private preview, for the installer, vok upgrade and package reads; unset, it comes from ~/.config/vokcloud/access-token. | upgrade |
| `VOK_NO_UPDATE_CHECK` | 1 turns off the update notice: once a day, in a terminal, vok reads the public release catalog (one GET, no identifier, no data about the machine) and says when a newer release is out. CI turns it off too. | upgrade |
| `VOK_INSTALL` | The folder that the install script and the npm package install the toolchain into. The default is ~/.giz. | upgrade |
| `VOK_TOOLCHAIN` | Read by @gizai/cli: the vok program that its vok runs in the place of the installed toolchain. vok uninstall refuses while it is set. | uninstall |
| `VOK_TARGET` | Override the target triple (for example x86_64-unknown-linux-gnu or aarch64-apple-darwin) used when resolving or publishing binary package artifacts. | get, component, publish |
| `VOK_VERSION` | The toolchain version that runs this command. It takes precedence over vok.version of package.json. |  |
| `VOK_AUTO_INSTALL` | Set to 1 to allow the launcher to download and install a toolchain version pinned by a project's package.json without an interactive prompt. |  |

## Build, cache and store

| Variable | Effect | Read by |
| --- | --- | --- |
| `VOK_ASSETS` | Folder of the asset store, objects named by their sha256, which keeps the files a tool made; unset, it is /assets on a host that has it, else none. | assets, run, test |
| `VOK_ASSETS_FROM` | Address of the central asset store, for a host with no store of its own: an object is read from this address followed by its sha256 and kept in the cache; unset, the host has no central store. | assets, run, program |
| `VOK_ASSETS_KEEP` | Most bytes the cache folder may hold of the objects that the central store (VOK_ASSETS_FROM) brought, past which the ones used longest ago go; unset or 0, no cap. | assets, run, program |
| `VOK_BUILD` | Build folder of the checkout; unset, it is build/ in the checkout root. | build, check, run, test, live |
| `VOK_BUILD_LEVEL` | Optimization level of builds: -O0, -O1, -O2, -Os, or -Oz; unset, build uses -O2, run uses -O0, and --fast uses -O0. | build, run, test |
| `VOK_LTO` | Link-time optimization mode for size builds (`thin` enables -flto=thin). | build |
| `VOK_TRUSTED_KEYS` | Comma-separated 64-hex Ed25519 public keys appended to the pinned official root keys when verifying @vok/* packages and signed profiles. | packages |
| `VOK_MACOS_ARM64_RUNTIME` | Path to the prebuilt macOS arm64 runtime archive used when cross-linking an Apple Silicon executable on a Mac. | build |
| `VOK_MACOS_X64_RUNTIME` | Path to the prebuilt macOS x86_64 runtime archive used when linking a standalone Intel macOS executable on a Mac. | build |
| `VOK_NO_SEED` | 1 skips automatic execution of project `seed.vok` during `vok live` and `vok verify`. | live, verify |
| `VOK_CHECK_URL` | Stateless multi-file remote check endpoint used when local native toolchain is unavailable (default: `https://gizstack.com/v1/check`). | check |
| `VOK_JOBS` | Maximum parallel compilation jobs for native payload builds. | build |
| `VOK_CACHE` | Store of compiled units, test passes and executables. Defaults to %LOCALAPPDATA%/vok/cache on Windows and $XDG_CACHE_HOME/vok or ~/.cache/vok elsewhere. An hourly pass prunes files unused for seven days. | build, check, run, test, live |
| `VOK_CACHE_GB` | Size in GiB past which the hourly pass removes least recently used cache files; unset, it is 150, and never more than half the disk. | build, check, run, test, live |
| `VOK_TEXT_CACHE_GB` | Independent size in GiB for the compiler text artifact cache; unset, it is 16. Least recently used files are removed to 80 percent of this cap. | build, check, run, test, live |
| `VOK_CLANG` | The clang that compiles LLVM IR; unset, an installed release uses its own toolchain clang, and a checkout uses clang on the PATH. | build, check, run, test, live |
| `VOK_COMPILER_SDK` | "current" builds the compiler from sdk/ as it is, and unset, it is built from the SDK that compiler/sdk.pin names. | build, check, run, test, live |
| `VOK_JIT_LIBRARY` | Path of the LLVM shared library that the live JIT loads, by default the libLLVM.so of the toolchain's clang. | live |
| `VOK_LIBUV_ARCHIVE` | Local libuv source archive used instead of a download, which must match the pinned hash; by default the cache copy is fetched when missing. | build, check, run, test, live |
| `VOK_NODE_LIB` | The folder of Node's lib/ for the VM, instead of the copy in the cache. | program |
| `VOK_NOTICES` | Set to off to hide the tool's progress lines, such as waits and SDK builds; by default the lines are shown. | build, test |
| `VOK_SHARED_CACHE` | Folder of units and executables that other machines built, used when their signature is trusted; unset, there is no shared store. | build, check, run, test, live |
| `VOK_SIGNING_KEY` | File with a 32-byte Ed25519 seed; the machine signs what it builds for a shared store, and deploy signs with it. | build, check, run, test, live |
| `VOK_STORE` | Build store that machines share, as ssh://HOST/PATH or a folder; off means none. Unset: no store. A machine saves it with vok env -w. | build, check, run, test, live |
| `VOK_STORE_GB` | Size of the build store in GB, past which the least recently used entries go; by default 150. | build, check, run, test, live |
| `VOK_STORE_WAIT` | Set to 1 to wait until a compiler is sent to the build store before the command goes on; by default the send runs in the background. | build, check, run, test, live |
| `VOK_TAILWIND` | Path of a Tailwind executable to run instead of the pinned compiler that the cache fetches. | program |
| `VOK_TRUSTED_KEYS` | Comma-separated hex Ed25519 public keys whose signatures a shared cache file must carry. Unset: no shared file is used. | build, check, run, test, live |
| `VOK_WINDOWS_RUNTIME` | For a Windows build: the x86_64-pc-windows-gnu folder of the payload (tools/native/payload.vok build) with the runtime and libraries. Both Windows variables are needed, or the build fails with exit 2. | build |
| `VOK_WINDOWS_TOOLS` | For a Windows build: the work folder of tools/native/payload.vok that holds llvm-mingw. Both Windows variables are needed, or the build fails with exit 2. | build |
| `VOK_WINDOWS_SUBSYSTEM` | Windows executable subsystem (`windows` links with `-Wl,--subsystem,windows` for console-free GUI applications; unset uses `console`). | build |
| `VOK_WINDOWS_RESOURCE` | Path to a compiled Windows COFF resource object (`.res`) to link into the executable (icons and version metadata). | build |
| `VOK_WINDOWS_WEBVIEW2` | Path to the extracted WebView2 SDK for native app windows. | build |
| `VOK_LINUX_DESKTOP` | Link native Linux desktop builds from source with the system C library for GTK. | build |

## Tests

| Variable | Effect | Read by |
| --- | --- | --- |
| `VOK_BROWSER` | Chromium that browser tests drive; unset, it is the newest headless shell in ~/.cache/ms-playwright. | test |
| `VOK_CI` | Folder of the CI runner, where results and locks are kept; unset, it is ~/.cache/gizlang-ci. | ci |
| `VOK_LIVE_TESTS` | Set to 1 to run the test files of each live edit in --fast mode, which otherwise skips them. | live |
| `VOK_STACK` | Path of a second checkout whose tests and ci rules run with this toolchain; by default, none. | test, ci, structure |
| `VOK_TESTDATA_PUBLIC` | Public base URL of the test data that tests/data.lock names; by default the vok-testdata repository on GitHub. | data, test |
| `VOK_TESTDATA_STORE` | Folder or https base URL that holds test data objects missing from the cache; by default ~/vok-testdata if it exists, else the public store. | data, test |
| `VOK_SUITE_MEMORY_MAX` | The memory limit of each suite's scope, such as 16G; a suite over it is stopped alone. The default is 16G. | test |

## Build slots and hosts

| Variable | Effect | Read by |
| --- | --- | --- |
| `VOK_CPUS` | CPU list that every vok command runs on; unset, bin/vok uses the cpus= of the local slot in the slots file, else all CPUs. | build, test |
| `VOK_LOCAL` | Set to 1 to run a test or build -o on this machine's local slots, at most two at once, instead of a fleet build host. | build, test |
| `VOK_MEMORY_MAX` | Memory limit per scope, with no swap. Build slots share the host's build memory by configured slot count. Other command scopes default to 8G. | build, test |
| `VOK_NEEDS` | Hosts a command needs, as KIND N (bench, wan, load or gpu); it gets them all at once or waits, and by default it needs none. | build, test |
| `VOK_REMOTE_MAX_SEC` | Longest time in seconds that a remote shell command may run before its scope stops it; by default 14400, or 4 hours. | build, test |
| `VOK_RUN_ROOT` | Tree that a slot runs with its own toolchain, under this checkout's slot admission; by default, this checkout. | build, test |
| `VOK_SLOTS` | Number of local build slots, used when the slots file has no local line; by default 2. | build, test |
| `VOK_LOCAL_SLOTS` | Number of local build slots as bin/vok reads them from the slots file; the CLI's run slots count the same. | build, test |
| `VOK_SLOTS_REMOTE` | Use only the remote build hosts with at least this many slots, and one local slot for a capability that none of them has. | build, test |
| `VOK_SLOTS_CONFIG` | File of build hosts and their slot counts, one line each; by default ~/.config/vok/slots. | build, test |
| `VOK_SLOTS_DIR` | Folder that holds the slot lock files of this machine; by default /tmp/vok-slots. | build, test |
| `VOK_SLOT_CLASS` | Set to queue to give a process the queue's own local slot, so it does not wait behind team builds. | build, test |
| `VOK_WORKTREES` | Directory of paired workspace worktrees (ROOT/NAME/vok). Unset: none. | build, test |

## Programs at run time

| Variable | Effect | Read by |
| --- | --- | --- |
| `VOK_KV_SPILL_GB` | Maximum host RAM / disk spill budget in GiB for KV cache entries. | serve |
| `VOK_CLUSTER_NEXT` | Next peer address (`host:port`) in a multi-node pipeline-parallel inference ring. | serve |
| `VOK_TIER_DISK` | Directory path for tiered weight and KV cache disk offloading. | serve |
| `VOK_DESKTOP_ADAPTER` | Desktop automation adapter selector for remote computer sessions. | remote, program |
| `VOK_BROWSE_CHROME` | Path to an external Chromium/Chrome binary for workspace browser automation. | desk, program |
| `VOK_DOCUMENT_OCR` | Optional OCR engine command or path used for extracting text from scanned documents. | desk, program |
| `VOK_RELAY_URL` | Relay server URL for `vok remote` outbound tunnel sessions. | remote, program |
| `VOK_RELAY_NODE` | Node identifier advertised by `vok remote` when connecting to a relay (default: host name). | remote, program |
| `VOK_RELAY_TOKEN` | Bearer token authenticating a `vok remote` node to its relay server. | remote, program |
| `VOK_REMOTE_PIN` | Optional PIN protecting remote access to a running VokCloud workspace instance. | desk, program |
| `VOK_PROGRESS` | Set to plain to show work in progress (a build, a download, a conversion) as one line when it begins, one each 10 s while it advances, and one when it ends; unset, a terminal shows it as one line that redraws, and a log gets the lines. |  |
| `VOK_CPU` | x86-64, v3 or v4: the x86-64 level that vector code runs at. The default is the highest that the CPU has. | program |
| `VOK_DEVICE` | cpu, cuda, hip or metal: the device of tensors and kernels. | program |
| `VOK_REFUSE_CALLS` | NAME[:ERRNO],...: the kernel refuses each named system call of the program and its children with ERRNO (12 when not given), so a test walks a refusal that otherwise comes only under load (io_uring_setup:24). Names: io_uring_setup, clone3, clone, openat, socket, connect, accept4, mmap, epoll_create1, eventfd2, pipe2, memfd_create, fsync, fdatasync, ftruncate, fallocate, or a call's number. Linux on x86-64 and AArch64; elsewhere, and for an unknown name, the program ends with status 71. | program |
| `VOK_GPU_SOURCES` | The folder that receives the source of each GPU kernel as it compiles; with VOK_GPU_ALLOW_EDITED=1 an edited copy there runs in its place. In a profiled run, the default is kernels beside the recording. | program |
| `VOK_GPU_ALLOW_EDITED` | 1 lets an edited kernel source in VOK_GPU_SOURCES run in place of the compiled one. | program |
| `VOK_GPU_RECORD` | 0 records no GPU work (Gpu.record): each replay launches the work again, kernel by kernel, to tell a recording's fault from the work's. | program |
| `VOK_FAULT_STOP` | 1 stops the program in the frame where a fault starts, before anything unwinds, by a trap: a debugger stops there with the stack as it was (`gdb --args PROGRAM`, `run`, `bt`); without one the system ends the program and can write a core. | program |
| `VOK_TILE_CHECK` | A bound such as 1e-4 (1 means 1e-4): each Tile kernel that runs on a GPU also runs on the CPU, and the first output whose relative error passes the bound stops the program with the kernel, its sizes, the worst element and the IR with each node's layout. Unset, nothing is checked. Kernels launched by address (`runAt`) are not checked. | program |
| `VOK_MEMORY_LIMIT` | The bytes that one World may own, and the resident memory of the whole process, such as 7GB or 0.5GiB. The default is 80% of the memory of the machine or of its cgroup; past it, the program faults with R011. | program |
| `VOK_PROFILE` | File that records the profile of each program and compiler process, with %p as the process ID; unset, nothing is recorded. | program, profile |
| `VOK_PROFILE_COUNTERS` | 0 leaves the CPU counters off in a profile. | program, profile |
| `VOK_HELD_MS` | Milliseconds a task may hold its worker thread without a wait before the runtime reports it (default 100; 0 reports none). | program |
| `VOK_PROFILE_DIR` | Folder that holds the profile sessions of vok profile, one private folder each; by default it is the profile folder in the cache. | profile |
| `VOK_PROFILE_FILES` | The folder, relative to the profile's, that keeps the files a process runs code from. The default is files. | program, profile |
| `VOK_PROFILE_GPU` | kernels: a GPU runs the kernels of its recorded graphs one by one, so each is timed (slower). | program, profile |
| `VOK_PROFILE_HZ` | Samples per second of each thread's CPU time, at most 10000; by default 997. | program, profile |
| `VOK_PROFILE_LIMIT` | The bytes at which a profile file stops. The default is 1 GiB. | program, profile |
| `VOK_PROFILE_RUNNER` | Path to a custom Vok profiler entry point (for example one that registers domain plugins) run by vok profile. | profile |
| `VOK_PROFILE_START` | paused starts the recording paused; write record, pause or end into the file named control in the profile file's folder. | program, profile |
| `VOK_TASK_STACK` | Bytes of stack for each task; values under 64 KiB are ignored, and by default each task gets 8 MiB. | program |
| `VOK_THREADS` | The number of threads of parallel loops and tasks; it only lowers the CPU count. Unset: one per CPU of the affinity and quota. | program |
| `VOK_WORKERS` | N or auto: run main in N processes that share the listening sockets; auto means one per CPU. Unset or below 2: no workers. | program |
| `FRAMERS` | Origins, separated by spaces, that may show the pages of a vokapp server in a frame (`Serving.framers`). Unset: only its own origin. | program |
| `VOK_ADMIN` | The user who manages the thread of the comments example. | program |
| `VOK_WEBRTC_LIBRARY` | The libdatachannel shared library that vok/webrtc opens. Unset: libdatachannel.so.0.24. | program |
| `VOK_CONFINE_STRICT` | 1: a confined child fails to start when the kernel has no Landlock, in place of running with only its system-call filter. | program |

## Storage and database

| Variable | Effect | Read by |
| --- | --- | --- |
| `VOK_STORAGE_BUCKET_ACCESS` | The access key of the S3 bucket behind a node's --disks URL; needed with the secret key. | storage |
| `VOK_STORAGE_BUCKET_REGION` | The region of the bucket. Unset: us-east-1. | storage |
| `VOK_STORAGE_BUCKET_SECRET` | The secret key of that bucket. Required with VOK_STORAGE_BUCKET_ACCESS; it never goes on a command line. | storage |
| `VOK_STORAGE_BUCKET_VIRTUAL` | 1 uses virtual-host bucket addresses. Unset, or any other value: path-style addresses. | storage |
| `VOK_STORAGE_CACHE_BYTES` | The size in bytes of a node's cache of blobs it does not own. Unset: a tenth of free disk space, at most 64 GiB. | storage |
| `VOK_STORAGE_CREDENTIAL` | The issued credential of a client: one base64 line with the tenant, UID, GID and key. Required by client commands. | storage |
| `VOK_STORAGE_EC_AFTER_MS` | The age in milliseconds after which unchanged files become erasure-coded stripes; negative turns stripes off. Unset: one day. | storage |
| `VOK_STORAGE_GC_EXCLUSIVE` | 1 declares that every root of the shared storage is counted, so garbage collection may run; unset, collection is off. | storage |
| `VOK_STORAGE_HISTORY` | The name of the range, 1 to 128 bytes, the same on every node. Required by node start. | storage |
| `VOK_STORAGE_KEY` | The master key of the range, at least 32 bytes; only node hosts have it. Required by node start and node issue. | storage |
| `VOK_STORAGE_NETWORK_MEMORY_BYTES` | The memory budget of a node in bytes, from 1 MiB to 8 GiB. Unset: a quarter of the host memory, at most 8 GiB. | storage |
| `VOK_STORAGE_NODES` | The nodes of the range, as ID,HOST,PORT,PROVIDER,SITE,INCARNATION entries separated by semicolons. Required by client commands. | storage |
| `VOK_STORAGE_RESTORE_KEY` | The source key of the backup bundle RESTORE in the node's folder; node start restores from it. Unset: no restore. | storage |
| `VOK_STORAGE_SCRUB_BYTES_PER_SECOND` | The most bytes per second that the automatic scrub repairs, from 64 KiB to 64 MiB. Unset: 8 MiB. | storage |
| `VOK_STORAGE_SCRUB_INTERVAL_MS` | The time in milliseconds between automatic scrubs of a node's data, from 1000 to 3600000. Unset: 30000 (30 s). | storage |
| `VOK_STORAGE_SITE` | The site of this client. Its reads go first to nodes of that site. Unset: no site. | storage |
| `VOK_STORAGE_TLS_CHAIN` | The PEM certificate chain of a node; with VOK_STORAGE_TLS_KEY it gives TLS between nodes and clients. Unset: no TLS. | storage |
| `VOK_STORAGE_TLS_KEY` | The PEM private key of a node, used with VOK_STORAGE_TLS_CHAIN. Unset: no TLS. | storage |
| `VOK_STORAGE_VOTERS` | The IDs of the nodes that vote, comma separated. Unset: a joining node votes with the other nodes it was given. | storage |

## Vok and VokCloud accounts

| Variable | Effect | Read by |
| --- | --- | --- |
| `VOK_TELEGRAM_BOT_TOKEN` | Optional Telegram bot token for forwarding workspace approval notifications. | desk, program |
| `VOK_TELEGRAM_CHAT_ID` | Optional Telegram chat ID receiving workspace approval prompts. | desk, program |
| `VOK_ASSETS_API` | Base URL of the unified asset database API (default: `https://gizstack.com/api/assets`). | assets, program |
| `VOK_ASSETS_FILES` | Base URL serving store asset thumbnails (default: https://studio.gizstack.com/files/). | assets, program |
| `VOKCLOUD_TOKEN` | A VokCloud token for CI, used instead of a sign-in. It is read before VOK_TOKEN. Unset: VOK_TOKEN, then the sign-in. | ai, api, deploy, ssh-proxy |
| `VOKCLOUD_URL` | The VokCloud address for deploy, api, ssh-proxy and the AI gateway. Unset: https://gizstack.com. | ai, api, deploy, ssh-proxy |
| `VOK_CONFIG` | File that keeps the sign-in; unset, it is ~/.config/vok/credentials.json. | auth |
| `VOK_ORG` | The team, by id or slug, of the Vok Computer that ssh-proxy reaches. Unset: your personal team. | ssh-proxy |
| `VOK_ORGANIZATION` | The organization to work in. | auth |
| `VOK_TOKEN` | A token to use instead of a sign-in, for CI. VOKCLOUD_TOKEN is read first. Unset: the saved sign-in is used. | ai, api, deploy, ssh-proxy |
| `VOK_URL` | The Vok deployment to work in. | auth |

## Packages and releases

| Variable | Effect | Read by |
| --- | --- | --- |
| `VOK_HOME` | Root directory of the modular Vok installation and global CAS store (default: ~/.giz). | component, get, publish |
| `VOK_PACKAGE_STORE` | Global content-addressed package store directory (default: $VOK_HOME/store). | component, get |
| `VOK_INSTALL_PROFILE` | Default component install profile: minimal, dev, or full (default: minimal). | component |
| `VOK_YES` | 1 approves on-demand component downloads without interactive [y/N] prompting (for CI/scripts). | component |
| `VOK_OFFLINE` | 1 refuses all outbound network downloads and requires local cached artifacts. | component, get |
| `VOK_LICENSE_PATH` | Path to a local signed license file overriding the default license discovery path. | program |
| `VOK_TRIAL_HOURS` | Trial duration in hours for offline evaluation licenses. | program |
| `VOK_LICENSE_PUBKEY` | Override Ed25519 public key (hex) used to verify offline license signatures in tests. | program |
| `VOK_LICENSE_TODAY` | Override reference date (YYYY-MM-DD) for deterministic license validity tests. | program |
| `VOK_SIGNING_KEY` | 64-hex Ed25519 seed (or path to seed file) used by `vok publish` to sign packages. | publish |
| `VOK_HOST_LLVM` | Folder of host LLVM tools (clang, ld64.lld) for a macOS release built on Linux; unset, the release's own LLVM folder is used, and Linux targets ignore it. | build |
| `VOK_REGISTRY` | Package registry, as a folder or an HTTP or HTTPS URL; by default it is https://gizstack.com/packages. | get, publish |
| `VOK_REGISTRY_ORG` | Organization that a publish to an HTTPS registry is made for; publish requires it. | publish |
| `VOK_REGISTRY_TOKEN` | Explicit token for the configured HTTPS registry. VokCloud uses your account sign-in when unset. Other registries require their own token for authenticated requests. | get, publish |
| `VOK_REGISTRY_VISIBILITY` | Visibility of a published package on an HTTPS registry, public or private; publish requires it. | publish |

## Benchmarks

| Variable | Effect | Read by |
| --- | --- | --- |
| `VOK_BENCH_MACHINE` | Machine name that a benchmark row records, for runs made on another machine; unset, a row names this machine. | bench |
| `VOK_BENCH_REPORTED` | Lines file that a benchmark host wrote on another machine, which bench record merges instead of measuring here; unset, record measures here. | bench |

## Set by the toolchain for its own processes

| Variable | Effect | Read by |
| --- | --- | --- |
| `VOK_OUTPUT_LOCK` | Set by bin/vok while it holds the lock of one build output, so the build it starts does not wait for that lock again. | build |
| `VOK_BENCH_BUILD` | Commit of the build that a benchmark run measures, set by vok bench for its suite programs. | bench |
| `VOK_BENCH_LINES` | File where a benchmark measure writes its lines for bench record to merge, set by vok bench for a local record. | bench |
| `VOK_BENCH_RECORD` | Folder where bench record writes published results, set by vok bench for a record only; empty means record refuses to run. | bench |
| `VOK_BENCH_RESULTS` | Folder of the published benchmark results, set by vok bench; unset, it is bench/results in the checkout. | bench |
| `VOK_BENCH_SUITES` | Folder that holds the benchmark suites, set by vok bench; unset, it is bench in the checkout. | bench |
| `VOK_BENCH_TREE` | State of the measured tree, clean or changed-HASH for uncommitted edits, set by vok bench for its suite programs. | bench |
| `VOK_CAPS` | Capabilities of the test host from its slots file, set by bin/vok for a placed test; unset, no test needs are checked. | test |
| `VOK_CGROUP` | Cgroup path that a child started with resource limits enters before its code runs; the runtime sets it, not a person. | program |
| `VOK_CHECKED` | Set by bin/vok on the calls it makes itself, so the inner call skips checks that the outer call already did. |  |
| `VOK_CLI` | The vok command that a program runs to compile its kernel units; bin/vok sets it, and unset, the vok beside the program is used. | program |
| `VOK_CLI_PROGRAM` | Binary of the vok command that bin/vok built; its name keys the cache entries that its rules make, set by bin/vok for its children. | build, run, test |
| `VOK_COLLECT` | Folder where a build --warmup run writes the kernel sources it meets, set by vok for the program it runs. | build |
| `VOK_COMPILER` | Compiler binary that bin/vok built, which the CLI and test suites run; set by bin/vok, and a suite run without it fails. |  |
| `VOK_COMPILER_ID` | Identity of the compiler and runtime that bin/vok built, used in cache keys and test pass names; set by bin/vok for its children. |  |
| `VOK_COMPILER_KEY` | Key of the compiler's cache entries: what its output depends on; set by bin/vok for its children. |  |
| `VOK_CONFINE_LOW` | 1 on Windows: this child is the confined program started again at Low integrity; the runtime sets it, not a person. | program |
| `VOK_CONFINE_NETWORK` | 0, set by System.spawn from SpawnOptions.confined: the child reaches no network (no IPv4 or IPv6 socket on Linux; no IP connection on macOS). | program |
| `VOK_CONFINE_READ` | Set by System.spawn from SpawnOptions.confined: the paths, separated by colons (semicolons on Windows), that the child may read on Linux; on Windows the folders whose Low labels it takes away. | program |
| `VOK_CONFINE_WRITE` | Set by System.spawn from SpawnOptions.confined: the paths, separated by colons (semicolons on Windows), that the child may write. | program |
| `VOK_DESKTOP` | Set to 1 by bin/vok on a desktop host, so its commands run at low priority under a CPU quota; unset, no desktop limit applies. |  |
| `VOK_DYLD_PLUGIN` | The macOS plugin for which the host has already restarted with the component library paths. |  |
| `VOK_EXECUTION_SLICE` | Systemd slice that each test or suite scope joins, set by bin/vok and ci for their children; unset, no slice is used. | ci, test |
| `VOK_GC_STRESS` | Any value but 0 collects at each Ref allocation to find a missing root; vok test sets it to 1, and unset means off. | test |
| `VOK_HANDED` | Number of descriptors handed to this process, counted from descriptor 3 up; the spawner sets it, not a person. | program |
| `VOK_HOSTS` | Build hosts that bin/vok reserved for this command, and cleaned up after it; set by bin/vok, so the command is not placed again. | build, test |
| `VOK_INPUTS` | File where a test records the inputs that its process and programs observe, for replay; the test runner sets it, and unset records nothing. | test |
| `VOK_IPC` | Set by the VM for a Node child process: framed IPC on its channel. | program |
| `VOK_ISOLATE` | Set to 1 by a spawner for a child that must confine itself; the child clears it once it is confined. | program |
| `VOK_ISOLATE_CODE` | Folder under the working directory where the spawner wrote the child's loadable units; the child clears it once it is confined. | program |
| `VOK_LIVE_JIT` | The engine that vok run, vok live and vok test chose (--engine), for the processes they start: 1 for jit, each generation loaded into the live host's memory by LLVM with no link; 0 for native. | run, live, test |
| `VOK_LIVE_UNITS` | Set by vok live: the units that a live host already has. | live |
| `VOK_COMPILER_SECONDS` | The longest time of one compiler request in seconds, 1800 when unset; past it the compiler answers the request as failed and ends. | build |
| `VOK_NEEDS_GROUP` | Set by a split test run to the needs sets that its part runs, separated by semicolons; unset, every test runs. | test |
| `VOK_PROFILE_PARENT` | The span of the process that started this one, which a profiled process sets for its children so their records join its span. | program |
| `VOK_PRINT_BUILT` | Set by the test runner while it asks build --store for the immutable program path; unset, build --store is silent. | build |
| `VOK_RECORD` | Set by vok run --record LOG, so that the program writes each I/O result and task wake-up, in order, to that file. | run |
| `VOK_REPLAY` | Set by vok run --replay LOG, so that the program runs with no I/O and gets each logged result back, in order. | run |
| `VOK_ROOT` | The checkout that the running toolchain and its tools read; bin/vok sets it for each command it starts. |  |
| `VOK_RUNTIME_ABI` | The cache key of the runtime headers, C flags and libuv pin; bin/vok sets it for its commands, and computes it when unset. |  |
| `VOK_RUNTIME_ID` | Build id of the runtime C sources; bin/vok sets it for its commands, and computes it when unset. |  |
| `VOK_SCOPED` | Set to 1 once a vok command runs in a memory scope, so that a nested command does not start another. |  |
| `VOK_SCRIPT` | Set by the VM for a Node child process: the script that a fork runs. | program |
| `VOK_SLOT` | The build slot this run holds, such as local-0; the toolchain sets it for its child commands, so they take no second slot. |  |
| `VOK_SOURCE` | Source file that vok run or vok test built the program from, so a fault names its lines; the program removes it at start. | run, test |
| `VOK_TESTDATA_RESTORED` | Set to the tree's path once its test data is restored, so that nested test runs do not restore it again. | test |
| `VOK_TEST_JOBS` | The job tokens of a test run, as FOLDER:N: a test of a test file and an item of a suite each hold one while it runs; the test runner sets it. | test |
| `VOK_TEST_ALONE` | 1 runs each test of a file in a process of its own, so one test's GPU context does not stay for the next; the test runner sets it for a GPU test file. | test |
| `VOK_WORKER` | Set to 1 by the runtime in each worker process, so a worker starts no workers and shares the listening port. | program |
| `VOKPYTHONLIB` | The CPython standard library folder that a Python program loads; the CLI sets it for an installed release. Unset: the path set at build time. | program |
| `VOK_INSTALLER` | Set by the install script: the path of the signed installer, which vok upgrade runs. | upgrade |
| `VOK_COMMAND` | Set by @gizai/cli when its vok runs the toolchain: the command that help and messages name. Unset: vok. |  |
| `VOK_SKILLS` | Set by @gizai/cli when its vok runs the toolchain: the folder of the Vok skills that giz skill install copies. | skill, install |
| `VOK_SETTINGS_READ` | Set to 1 once a command has read the saved settings, so a command that it starts does not read them again. |  |

<!-- /structure:settings -->
