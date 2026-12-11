---
description: Every environment variable that Gizlang, its libraries and its tools read, with its effect.
---
# Settings

A program, a library or the `giz` command reads the settings below from the environment. A setting has one name, its
environment variable; a flag is for what one command line does. `giz env` prints each setting with its value,
`giz env NAME` one in full, and `giz help COMMAND` those that change a command. A project's own settings are in its
`giz.json` or `package.json` ([the manifest](../guides/packages.md#declare-a-package-gizjson)).

The tables are written from the table of the command line (`tools/cli/settings.giz`). The docs suite (`tests/docs`)
fails when the code reads a variable that the table does not have.

<!-- structure:settings -->

## Install and toolchain

| Variable | Effect | Read by |
| --- | --- | --- |
| `GIZ_ACCESS_TOKEN` | Access token of the gizstack.com private preview, for the installer, giz upgrade and package reads; unset, it comes from ~/.config/gizstack/access-token. | upgrade |
| `GIZ_INSTALL` | The folder that the install script and the npm package install the toolchain into. The default is ~/.giz. | upgrade |
| `GIZ_TARGET` | Override the target triple (for example x86_64-unknown-linux-gnu or aarch64-apple-darwin) used when resolving or publishing binary package artifacts. | get, component, publish |
| `GIZ_VERSION` | The toolchain version that runs this command. It takes precedence over gizlang.version of package.json. |  |
| `GIZLANG_AUTO_INSTALL` | Set to 1 to allow the launcher to download and install a toolchain version pinned by a project's package.json without an interactive prompt. |  |

## Build, cache and store

| Variable | Effect | Read by |
| --- | --- | --- |
| `GIZLANG_ASSETS` | Folder of the asset store, objects named by their sha256, which keeps the files a tool made; unset, it is /assets on a host that has it, else none. | assets, run, test |
| `GIZLANG_ASSETS_FROM` | Address of the central asset store, for a host with no store of its own: an object is read from this address followed by its sha256 and kept in the cache; unset, the host has no central store. | assets, run, program |
| `GIZLANG_ASSETS_KEEP` | Most bytes the cache folder may hold of the objects that the central store (GIZLANG_ASSETS_FROM) brought, past which the ones used longest ago go; unset or 0, no cap. | assets, run, program |
| `GIZLANG_BUILD` | Build folder of the checkout; unset, it is build/ in the checkout root. | build, check, run, test, live |
| `GIZLANG_BUILD_LEVEL` | Optimization level of builds: -O0, -O1, -O2, -Os, or -Oz; unset, build uses -O2, run uses -O0, and --fast uses -O0. | build, run, test |
| `GIZLANG_LTO` | Link-time optimization mode for size builds (`thin` enables -flto=thin). | build |
| `GIZLANG_TRUSTED_KEYS` | Comma-separated 64-hex Ed25519 public keys appended to the pinned official root keys when verifying @giz/* packages and signed profiles. | packages |
| `GIZLANG_MACOS_ARM64_RUNTIME` | Path to the prebuilt macOS arm64 runtime archive used when cross-linking an Apple Silicon executable on a Mac. | build |
| `GIZLANG_CACHE` | Store of compiled units, test passes and executables; unset, it is $XDG_CACHE_HOME/gizlang or ~/.cache/gizlang, and an hourly pass prunes files unused for seven days. | build, check, run, test, live |
| `GIZLANG_CACHE_GB` | Size in GiB past which the hourly pass removes least recently used cache files; unset, it is 150, and never more than half the disk. | build, check, run, test, live |
| `GIZLANG_CLANG` | The clang that compiles LLVM IR; unset, an installed release uses its own toolchain clang, and a checkout uses clang on the PATH. | build, check, run, test, live |
| `GIZLANG_COMPILER_SDK` | "current" builds the compiler from sdk/ as it is, and unset, it is built from the SDK that compiler/sdk.pin names. | build, check, run, test, live |
| `GIZLANG_JIT_LIBRARY` | Path of the LLVM shared library that the live JIT loads, by default the libLLVM.so of the toolchain's clang. | live |
| `GIZLANG_LIBUV_ARCHIVE` | Local libuv source archive used instead of a download, which must match the pinned hash; by default the cache copy is fetched when missing. | build, check, run, test, live |
| `GIZLANG_NODE_LIB` | The folder of Node's lib/ for the VM, instead of the copy in the cache. | program |
| `GIZLANG_NOTICES` | Set to off to hide the tool's progress lines, such as waits and SDK builds; by default the lines are shown. | build, test |
| `GIZLANG_SHARED_CACHE` | Folder of units and executables that other machines built, used when their signature is trusted; unset, there is no shared store. | build, check, run, test, live |
| `GIZLANG_SIGNING_KEY` | File with a 32-byte Ed25519 seed; the machine signs what it builds for a shared store, and deploy signs with it. | build, check, run, test, live |
| `GIZLANG_STORE` | Build store that machines share, as ssh://HOST/PATH or a folder; off means none. Unset: no store. A machine saves it with giz env -w. | build, check, run, test, live |
| `GIZLANG_STORE_GB` | Size of the build store in GB, past which the least recently used entries go; by default 150. | build, check, run, test, live |
| `GIZLANG_STORE_WAIT` | Set to 1 to wait until a compiler is sent to the build store before the command goes on; by default the send runs in the background. | build, check, run, test, live |
| `GIZLANG_TAILWIND` | Path of a Tailwind executable to run instead of the pinned compiler that the cache fetches. | program |
| `GIZLANG_TRUSTED_KEYS` | Comma-separated hex Ed25519 public keys whose signatures a shared cache file must carry. Unset: no shared file is used. | build, check, run, test, live |
| `GIZLANG_WINDOWS_RUNTIME` | For a Windows build: the x86_64-pc-windows-gnu folder of the payload (tools/native/payload.giz build) with the runtime and libraries. Both Windows variables are needed, or the build fails with exit 2. | build |
| `GIZLANG_WINDOWS_TOOLS` | For a Windows build: the work folder of tools/native/payload.giz that holds llvm-mingw. Both Windows variables are needed, or the build fails with exit 2. | build |

## Tests

| Variable | Effect | Read by |
| --- | --- | --- |
| `GIZLANG_BROWSER` | Chromium that browser tests drive; unset, it is the newest headless shell in ~/.cache/ms-playwright. | test |
| `GIZLANG_CI` | Folder of the CI runner, where results and locks are kept; unset, it is ~/.cache/gizlang-ci. | ci |
| `GIZLANG_LIVE_TESTS` | Set to 1 to run the test files of each live edit in --fast mode, which otherwise skips them. | live |
| `GIZLANG_STACK` | Path of a second checkout whose tests and ci rules run with this toolchain; by default, none. | test, ci, structure |
| `GIZLANG_TESTDATA_PUBLIC` | Public base URL of the test data that tests/data.lock names; by default the gizlang-testdata repository on GitHub. | data, test |
| `GIZLANG_TESTDATA_STORE` | Folder or https base URL that holds test data objects missing from the cache; by default ~/gizlang-testdata if it exists, else the public store. | data, test |
| `GIZLANG_SUITE_MEMORY_MAX` | The memory limit of each suite's scope, such as 16G; a suite over it is stopped alone. The default is 16G. | test |

## Build slots and hosts

| Variable | Effect | Read by |
| --- | --- | --- |
| `GIZLANG_CPUS` | CPU list that every giz command runs on; unset, bin/gizlang uses the cpus= of the local slot in the slots file, else all CPUs. | build, test |
| `GIZLANG_LOCAL` | Set to 1 to run a test or build -o on this machine's local slots, at most two at once, instead of a fleet build host. | build, test |
| `GIZLANG_MEMORY_MAX` | Memory limit per scope, with no swap. Build slots share the host's build memory by configured slot count. Other command scopes default to 8G. | build, test |
| `GIZLANG_NEEDS` | Hosts a command needs, as KIND N (bench, wan, load or gpu); it gets them all at once or waits, and by default it needs none. | build, test |
| `GIZLANG_REMOTE_MAX_SEC` | Longest time in seconds that a remote shell command may run before its scope stops it; by default 14400, or 4 hours. | build, test |
| `GIZLANG_RUN_ROOT` | Tree that a slot runs with its own toolchain, under this checkout's slot admission; by default, this checkout. | build, test |
| `GIZLANG_SLOTS` | Number of local build slots, used when the slots file has no local line; by default 2. | build, test |
| `GIZLANG_LOCAL_SLOTS` | Number of local build slots as bin/gizlang reads them from the slots file; the CLI's run slots count the same. | build, test |
| `GIZLANG_SLOTS_REMOTE` | Use only the remote build hosts with at least this many slots, and one local slot for a capability that none of them has. | build, test |
| `GIZLANG_SLOTS_CONFIG` | File of build hosts and their slot counts, one line each; by default ~/.config/gizlang/slots. | build, test |
| `GIZLANG_SLOTS_DIR` | Folder that holds the slot lock files of this machine; by default /tmp/gizlang-slots. | build, test |
| `GIZLANG_SLOT_CLASS` | Set to queue to give a process the queue's own local slot, so it does not wait behind team builds. | build, test |
| `GIZLANG_WORKTREES` | Directory of paired workspace worktrees (ROOT/NAME/gizlang). Unset: none. | build, test |
| `GIZLANG_REPO` | The shared gizlang checkout that the GizStack fleet tools use; unset, ~/workspace/gizlang. | fleet |
| `GIZLANG_QUEUE` | The spool folder of the work queue; unset, ~/.cache/gizlang-queue. | queue |
| `GIZLANG_QUEUE_REPO` | The gizlang checkout the work queue runs in; unset, the checkout that holds the current folder. | queue |
| `GIZW_CONF` | The host configuration file of the watchdog; unset, /etc/gizlang-work/host.conf. | watchdog |

## Programs at run time

| Variable | Effect | Read by |
| --- | --- | --- |
| `GIZ_RELAY_URL` | Relay server URL for `giz remote` outbound tunnel sessions. | remote, program |
| `GIZ_RELAY_NODE` | Node identifier advertised by `giz remote` when connecting to a relay (default: host name). | remote, program |
| `GIZ_RELAY_TOKEN` | Bearer token authenticating a `giz remote` node to its relay server. | remote, program |
| `GIZ_REMOTE_PIN` | Optional PIN protecting remote access to a running GizDesk instance. | desk, program |
| `GIZLANG_MODELS` | Folder of model files (gizlang/hub); unset, it is models in the user's data folder ($XDG_DATA_HOME/gizlang or ~/.local/share/gizlang). Model files are data, so the cache's prune and size budget never count them. | run |
| `GIZLANG_PROGRESS` | Set to plain to show work in progress (a build, a download, a conversion) as one line when it begins, one each 10 s while it advances, and one when it ends; unset, a terminal shows it as one line that redraws, and a log gets the lines. |  |
| `GIZLANG_CPU` | x86-64, v3 or v4: the x86-64 level that vector code runs at. The default is the highest that the CPU has. | program |
| `GIZLANG_DEVICE` | cpu, cuda, hip or metal: the device of tensors and kernels. | program |
| `GIZLANG_REFUSE_CALLS` | NAME[:ERRNO],...: the kernel refuses each named system call of the program and its children with ERRNO (12 when not given), so a test walks a refusal that otherwise comes only under load (io_uring_setup:24). Names: io_uring_setup, clone3, clone, openat, socket, connect, accept4, mmap, epoll_create1, eventfd2, pipe2, memfd_create, fsync, fdatasync, ftruncate, fallocate, or a call's number. Linux on x86-64 and AArch64; elsewhere, and for an unknown name, the program ends with status 71. | program |
| `GIZLANG_GPU_SOURCES` | The folder that receives the source of each GPU kernel as it compiles; with GIZLANG_GPU_ALLOW_EDITED=1 an edited copy there runs in its place. In a profiled run, the default is kernels beside the recording. | program |
| `GIZLANG_GPU_ALLOW_EDITED` | 1 lets an edited kernel source in GIZLANG_GPU_SOURCES run in place of the compiled one. | program |
| `GIZLANG_GPU_RECORD` | 0 records no GPU work (Gpu.record): each replay launches the work again, kernel by kernel, to tell a recording's fault from the work's. | program |
| `GIZLANG_FAULT_STOP` | 1 stops the program in the frame where a fault starts, before anything unwinds, by a trap: a debugger stops there with the stack as it was (`gdb --args PROGRAM`, `run`, `bt`); without one the system ends the program and can write a core. | program |
| `GIZLANG_TILE_CHECK` | A bound such as 1e-4 (1 means 1e-4): each Tile kernel that runs on a GPU also runs on the CPU, and the first output whose relative error passes the bound stops the program with the kernel, its sizes, the worst element and the IR with each node's layout. Unset, nothing is checked. Kernels launched by address (`runAt`) are not checked. | program |
| `GIZLANG_MEMORY_LIMIT` | The bytes that one World may own, and the resident memory of the whole process, such as 7GB or 0.5GiB. The default is 80% of the memory of the machine or of its cgroup; past it, the program faults with R011. | program |
| `GIZLANG_PROFILE` | File that records the profile of each program and compiler process, with %p as the process ID; unset, nothing is recorded. | program, profile |
| `GIZLANG_PROFILE_COUNTERS` | 0 leaves the CPU counters off in a profile. | program, profile |
| `GIZLANG_HELD_MS` | Milliseconds a task may hold its worker thread without a wait before the runtime reports it (default 100; 0 reports none). | program |
| `GIZLANG_PROFILE_DIR` | Folder that holds the profile sessions of giz profile, one private folder each; by default it is the profile folder in the cache. | profile |
| `GIZLANG_PROFILE_FILES` | The folder, relative to the profile's, that keeps the files a process runs code from. The default is files. | program, profile |
| `GIZLANG_PROFILE_GPU` | kernels: a GPU runs the kernels of its recorded graphs one by one, so each is timed (slower). | program, profile |
| `GIZLANG_PROFILE_HZ` | Samples per second of each thread's CPU time, at most 10000; by default 997. | program, profile |
| `GIZLANG_PROFILE_LIMIT` | The bytes at which a profile file stops. The default is 1 GiB. | program, profile |
| `GIZLANG_PROFILE_RUNNER` | Path to a custom Gizlang profiler entry point (for example one that registers domain plugins) run by giz profile. | profile |
| `GIZLANG_PROFILE_START` | paused starts the recording paused; write record, pause or end into the file named control in the profile file's folder. | program, profile |
| `GIZLANG_TASK_STACK` | Bytes of stack for each task; values under 64 KiB are ignored, and by default each task gets 8 MiB. | program |
| `GIZLANG_THREADS` | The number of threads of parallel loops and tasks; it only lowers the CPU count. Unset: one per CPU of the affinity and quota. | program |
| `GIZLANG_WORKERS` | N or auto: run main in N processes that share the listening sockets; auto means one per CPU. Unset or below 2: no workers. | program |
| `FRAMERS` | Origins, separated by spaces, that may show the pages of a gizapp server in a frame (`Serving.framers`). Unset: only its own origin. | program |
| `GIZ_ADMIN` | The user who manages the thread of the comments example. | program |
| `GIZ_WEBRTC_LIBRARY` | The libdatachannel shared library that gizlang/webrtc opens. Unset: libdatachannel.so.0.24. | program |
| `GIZLANG_CONFINE_STRICT` | 1: a confined child fails to start when the kernel has no Landlock, in place of running with only its system-call filter. | program |

## Storage and database

| Variable | Effect | Read by |
| --- | --- | --- |
| `GIZDB_PASSWORD` | Superuser password of the GizDB server, used when --password is not given; unset, the server starts only on 127.0.0.1 unless --trust-all yes is given. | program |
| `GIZDB_STATE_SOCKET` | Socket of the typed state service that gizdb state uses, when --socket is not given; unset, gizdb state fails with an error. | program |
| `GIZ_S3_ACCESS` | The S3 access key ID, used with GIZ_S3_SECRET by the gateway and by presign. | storage |
| `GIZ_S3_CAPABILITY_KEY` | Hex key of 32 bytes or more that signs capabilities. Unset: the gateway refuses capability reads. | storage |
| `GIZ_S3_ENDPOINT` | The gateway address, scheme and host, such as https://s3.example.com. Required by presign. | storage |
| `GIZ_S3_ENDPOINT_HOST` | The exact lowercase Host name, with its port if any, that the S3 gateway accepts for path-style and virtual-host requests. | storage |
| `GIZ_S3_MEASURE` | 1 logs the bytes, peak memory and resident memory of each S3 operation. Unset: nothing is logged. | storage |
| `GIZ_S3_NATIVE_CREDENTIAL` | The issued storage credential, of the same tenant, that the S3 gateway uses on the range. Required by storage gateway. | storage |
| `GIZ_S3_REGION` | The region of the S3 gateway, such as us-east-1, used to sign presigned URLs. Required by presign. | storage |
| `GIZ_S3_SECRET` | The S3 secret key for GIZ_S3_ACCESS: 16 to 256 bytes for the gateway. Required by the gateway and by presign. | storage |
| `GIZ_S3_TLS_CHAIN` | The PEM certificate chain of the S3 gateway. Set it with GIZ_S3_TLS_KEY, or set neither. Unset: no TLS. | storage |
| `GIZ_S3_TLS_KEY` | The PEM private key of the S3 gateway. Set it with GIZ_S3_TLS_CHAIN, or set neither. Unset: no TLS. | storage |
| `GIZ_STORAGE_BUCKET_ACCESS` | The access key of the S3 bucket behind a node's --disks URL; needed with the secret key. | storage |
| `GIZ_STORAGE_BUCKET_REGION` | The region of the bucket. Unset: us-east-1. | storage |
| `GIZ_STORAGE_BUCKET_SECRET` | The secret key of that bucket. Required with GIZ_STORAGE_BUCKET_ACCESS; it never goes on a command line. | storage |
| `GIZ_STORAGE_BUCKET_VIRTUAL` | 1 uses virtual-host bucket addresses. Unset, or any other value: path-style addresses. | storage |
| `GIZ_STORAGE_CACHE_BYTES` | The size in bytes of a node's cache of blobs it does not own. Unset: a tenth of free disk space, at most 64 GiB. | storage |
| `GIZ_STORAGE_CREDENTIAL` | The issued credential of a client: one base64 line with the tenant, UID, GID and key. Required by client commands. | storage |
| `GIZ_STORAGE_EC_AFTER_MS` | The age in milliseconds after which unchanged files become erasure-coded stripes; negative turns stripes off. Unset: one day. | storage |
| `GIZ_STORAGE_GC_EXCLUSIVE` | 1 declares that every root of the shared storage is counted, so garbage collection may run; unset, collection is off. | storage |
| `GIZ_STORAGE_HISTORY` | The name of the range, 1 to 128 bytes, the same on every node. Required by node start. | storage |
| `GIZ_STORAGE_KEY` | The master key of the range, at least 32 bytes; only node hosts have it. Required by node start and node issue. | storage |
| `GIZ_STORAGE_NETWORK_MEMORY_BYTES` | The memory budget of a node in bytes, from 1 MiB to 8 GiB. Unset: a quarter of the host memory, at most 8 GiB. | storage |
| `GIZ_STORAGE_NODES` | The nodes of the range, as ID,HOST,PORT,PROVIDER,SITE,INCARNATION entries separated by semicolons. Required by client commands. | storage |
| `GIZ_STORAGE_RESTORE_KEY` | The source key of the backup bundle RESTORE in the node's folder; node start restores from it. Unset: no restore. | storage |
| `GIZ_STORAGE_SCRUB_BYTES_PER_SECOND` | The most bytes per second that the automatic scrub repairs, from 64 KiB to 64 MiB. Unset: 8 MiB. | storage |
| `GIZ_STORAGE_SCRUB_INTERVAL_MS` | The time in milliseconds between automatic scrubs of a node's data, from 1000 to 3600000. Unset: 30000 (30 s). | storage |
| `GIZ_STORAGE_SITE` | The site of this client. Its reads go first to nodes of that site. Unset: no site. | storage |
| `GIZ_STORAGE_TLS_CHAIN` | The PEM certificate chain of a node; with GIZ_STORAGE_TLS_KEY it gives TLS between nodes and clients. Unset: no TLS. | storage |
| `GIZ_STORAGE_TLS_KEY` | The PEM private key of a node, used with GIZ_STORAGE_TLS_CHAIN. Unset: no TLS. | storage |
| `GIZ_STORAGE_VOTERS` | The IDs of the nodes that vote, comma separated. Unset: a joining node votes with the other nodes it was given. | storage |

## Models

| Variable | Effect | Read by |
| --- | --- | --- |
| `GIZLANG_AI_GB` | Size in GiB that the files the models keep in the cache (staged weights, KV pages, text answers, compiled GPU code) may hold together, past which the least valuable go; by default 64. | ai |
| `GIZDB_MODELS` | Folder of the models for SQL ML functions; none turns models off, and unset or empty uses the huggingface folder in the cache. | program |
| `GIZDB_MODELS_ALLOW` | Comma list of model repositories (owner/name or owner/) that the server may download; unset, any model may be downloaded. | program |
| `GIZDB_MODELS_LIMIT` | Largest size in bytes of one model file that the server may download; unset, it is 4 GiB, and 0 means any size. | program |
| `GIZLANG_LLM_PROBE` | Any value, even an empty one, makes the LLM engine print step rows, timing and token counts while it runs. | program |
| `GIZ_CONVERT_RESUME` | 1 makes an LLM conversion keep the model.safetensors that an earlier run wrote, in place of writing the weights again. | program |
| `GIZ_NO_HALF_ACC` | 1 makes the LLM engine sum NV4 matrix products in F32 on GPUs that sum them in F16 (GeForce Ampere and Ada), for a comparison. | program |
| `GIZ_NO_FP8_PACK` | 1 makes the LLM engine run NV4 matrix products on F16 matrix cores where it runs them on FP8 ones (Ada), for a comparison. | program |
| `GIZ_NO_WGMMA` | 1 makes the LLM engine leave the warpgroup matrix products of FP4 weights on Hopper, for a comparison. | program |
| `GIZ_AI_API_KEY` | API key that giz ai serve asks each request for, unless --api-key is given, and that a worker gives its shared text encoder (--encoder); unset, requests need no key. | ai |
| `GIZ_AI_MIND` | The chat model a game's minds think with on this computer, before the realm's own, as Agent.chat names it: gizai:NAME, gizstack:NAME, or NAME@URL of an OpenAI-compatible server such as giz ai serve (URL ends in /v1). Unset: the realm's, else AI_URL's model when AI_URL is set, else the game library's default. | program |
| `GIZ_AI_VOICE` | The voice model a game's minds speak with on this computer, before the realm's own, as Agent.make names it: giz.ai's NAME, or NAME@URL straight on a worker. Unset: the realm's, else none: the minds speak in text. | program |
| `GIZ_AI_FACE` | The model that gives a game's voices the face that says each piece on this computer, before the realm's own, as Agent.make names it: giz.ai's NAME, or NAME@URL straight on a worker. Unset: the realm's, else the game library's default (none). | program |
| `GIZ_AI_EARS` | The model that hears what a player of a game says aloud on this computer, before the realm's own, as Agent.make names it: giz.ai's NAME, or NAME@URL straight on a worker. Unset: the realm's, else the game library's default. | program |
| `GIZ_AI_PICTURE` | The model that draws a game director's new things on this computer, before the realm's own, as Agent.make names it: giz.ai's NAME, or NAME@URL straight on a worker. Unset: the realm's, else the game library's default. | program |
| `GIZ_AI_CUT` | The model that cuts a game director's new thing out of its picture on this computer, before the realm's own, as Agent.make names it: giz.ai's NAME, or NAME@URL straight on a worker. Unset: the realm's, else the game library's default. | program |
| `GIZ_AI_OBJECT` | The model that makes a game director's new things in 3D on this computer, before the realm's own, as Agent.make names it: giz.ai's NAME, or NAME@URL straight on a worker. Unset: the realm's, else the game library's default. | program |
| `GIZ_AI_MODEL` | The chat model that giz ai chat, giz ai serve and Giz Desk run when no model is named. Unset: the catalog's default for this computer's GPU memory, which giz ai models shows. | ai |
| `AI_EFFORT` | The reasoning effort of giz ai chat and of an agent when none is given: low, medium, high or xhigh. Unset: no thinking in giz ai chat without --think, and the model's own in an agent. | ai |
| `AI_URL` | The base URL of the model API that an agent and giz ai chat call when a model names no server. Unset: https://openrouter.ai/api/v1, which needs AI_API_KEY. | ai |
| `AI_API_KEY` | The key this computer gives a model server: the API of AI_URL, a NAME@URL server, or an inference worker. Unset: no key, which a local server may accept. | ai |
| `AI_MODEL` | The model that the API of AI_URL runs when a call names none. | ai |
| `AI_API` | The wire of the API of AI_URL: chat, responses, anthropic or gemini. Unset, or another word: chat. | ai |
| `GIZ_WORKER_AUTHORIZATION` | The key an AI worker requires in the Authorization header of each /v1/ request; gate sends the same key. Unset: no check. | ai |
| `GIZ_WORKER_RELEASE_AFTER` | The seconds with no job after which an AI worker gives its device memory back; the next job loads the model again. Unset: it keeps the memory until POST /v1/models/unload. | ai |
| `GIZ_WORKER_SLOT_ONLY` | Set to 1 to restrict an AI worker to one active job slot at a time and reject extra concurrent requests. | ai |

## Giz and GizStack accounts

| Variable | Effect | Read by |
| --- | --- | --- |
| `GIZ_ASSETS_API` | Base URL of the unified asset database API (default: https://gizstack.com/api/assets). | assets, program |
| `GIZ_ASSETS_FILES` | Base URL serving store asset thumbnails (default: https://studio.gizstack.com/files/). | assets, program |
| `GIZSTACK_TOKEN` | A GizStack token for CI, used instead of a sign-in. It is read before GIZ_TOKEN. Unset: GIZ_TOKEN, then the sign-in. | ai, api, deploy, ssh-proxy |
| `GIZSTACK_URL` | The GizStack address for deploy, api, ssh-proxy and the AI gateway. Unset: https://gizstack.com. | ai, api, deploy, ssh-proxy |
| `GIZ_CONFIG` | File that keeps the sign-in; unset, it is ~/.config/giz/credentials.json. | auth |
| `GIZ_ORG` | The team, by id or slug, of the Giz Computer that ssh-proxy reaches. Unset: your personal team. | ssh-proxy |
| `GIZ_ORGANIZATION` | The organization to work in. | auth |
| `GIZ_TOKEN` | A token to use instead of a sign-in, for CI. GIZSTACK_TOKEN is read first. Unset: the saved sign-in is used. | ai, api, deploy, ssh-proxy |
| `GIZ_URL` | The Giz deployment to work in. | auth |

## Packages and releases

| Variable | Effect | Read by |
| --- | --- | --- |
| `GIZ_HOME` | Root directory of the modular Gizlang installation and global CAS store (default: ~/.giz). | component, get, publish |
| `GIZ_STORE` | Global content-addressed package store directory (default: $GIZ_HOME/store). | component, get |
| `GIZ_PROFILE` | Default component install profile: minimal, ai, dev, full (default: minimal). | component |
| `GIZ_YES` | 1 approves on-demand component downloads without interactive [y/N] prompting (for CI/scripts). | component |
| `GIZ_OFFLINE` | 1 refuses all outbound network downloads and requires local cached artifacts. | component, get |
| `GIZLANG_SIGNING_KEY` | 64-hex Ed25519 seed (or path to seed file) used by `giz publish` to sign packages. | publish |
| `GIZLANG_HOST_LLVM` | Folder of host LLVM tools (clang, ld64.lld) for a macOS release built on Linux; unset, the release's own LLVM folder is used, and Linux targets ignore it. | build |
| `GIZLANG_REGISTRY` | Package registry, as a folder or an HTTP or HTTPS URL; by default it is https://gizstack.com/packages. | get, publish |
| `GIZLANG_REGISTRY_ORG` | Organization that a publish to an HTTPS registry is made for; publish requires it. | publish |
| `GIZLANG_REGISTRY_TOKEN` | Bearer token for an HTTPS registry, used for publish and package reads; a token with plain HTTP stops the command. | get, publish |
| `GIZLANG_REGISTRY_VISIBILITY` | Visibility of a published package on an HTTPS registry, public or private; publish requires it. | publish |

## Benchmarks

| Variable | Effect | Read by |
| --- | --- | --- |
| `GIZLANG_BENCH_MACHINE` | Machine name that a benchmark row records, for runs made on another machine; unset, a row names this machine. | bench |
| `GIZLANG_BENCH_REPORTED` | Lines file that a benchmark host wrote on another machine, which bench record merges instead of measuring here; unset, record measures here. | bench |

## Set by the toolchain for its own processes

| Variable | Effect | Read by |
| --- | --- | --- |
| `GIZLANG_OUTPUT_LOCK` | Set by bin/gizlang while it holds the lock of one build output, so the build it starts does not wait for that lock again. | build |
| `GIZLANG_BENCH_BUILD` | Commit of the build that a benchmark run measures, set by giz bench for its suite programs. | bench |
| `GIZLANG_BENCH_LINES` | File where a benchmark measure writes its lines for bench record to merge, set by giz bench for a local record. | bench |
| `GIZLANG_BENCH_RECORD` | Folder where bench record writes published results, set by giz bench for a record only; empty means record refuses to run. | bench |
| `GIZLANG_BENCH_RESULTS` | Folder of the published benchmark results, set by giz bench; unset, it is bench/results in the checkout. | bench |
| `GIZLANG_BENCH_SUITES` | Folder that holds the benchmark suites, set by giz bench; unset, it is bench in the checkout. | bench |
| `GIZLANG_BENCH_TREE` | State of the measured tree, clean or changed-HASH for uncommitted edits, set by giz bench for its suite programs. | bench |
| `GIZLANG_CAPS` | Capabilities of the test host from its slots file, set by bin/gizlang for a placed test; unset, no test needs are checked. | test |
| `GIZLANG_CGROUP` | Cgroup path that a child started with resource limits enters before its code runs; the runtime sets it, not a person. | program |
| `GIZLANG_CHECKED` | Set by bin/gizlang on the calls it makes itself, so the inner call skips checks that the outer call already did. |  |
| `GIZLANG_CLI` | The giz command that a program runs to compile its kernel units; bin/gizlang sets it, and unset, the giz beside the program is used. | program |
| `GIZLANG_CLI_PROGRAM` | Binary of the giz command that bin/gizlang built; its name keys the cache entries that its rules make, set by bin/gizlang for its children. | build, run, test |
| `GIZLANG_COLLECT` | Folder where a build --warmup run writes the kernel sources it meets, set by giz for the program it runs. | build |
| `GIZLANG_COMPILER` | Compiler binary that bin/gizlang built, which the CLI and test suites run; set by bin/gizlang, and a suite run without it fails. |  |
| `GIZLANG_COMPILER_ID` | Identity of the compiler and runtime that bin/gizlang built, used in cache keys and test pass names; set by bin/gizlang for its children. |  |
| `GIZLANG_COMPILER_KEY` | Key of the compiler's cache entries: what its output depends on; set by bin/gizlang for its children. |  |
| `GIZLANG_CONFINE_LOW` | 1 on Windows: this child is the confined program started again at Low integrity; the runtime sets it, not a person. | program |
| `GIZLANG_CONFINE_NETWORK` | 0, set by System.spawn from SpawnOptions.confined: the child reaches no network (no IPv4 or IPv6 socket on Linux; no IP connection on macOS). | program |
| `GIZLANG_CONFINE_READ` | Set by System.spawn from SpawnOptions.confined: the paths, separated by colons (semicolons on Windows), that the child may read on Linux; on Windows the folders whose Low labels it takes away. | program |
| `GIZLANG_CONFINE_WRITE` | Set by System.spawn from SpawnOptions.confined: the paths, separated by colons (semicolons on Windows), that the child may write. | program |
| `GIZLANG_DESKTOP` | Set to 1 by bin/gizlang on a desktop host, so its commands run at low priority under a CPU quota; unset, no desktop limit applies. |  |
| `GIZLANG_EXECUTION_SLICE` | Systemd slice that each test or suite scope joins, set by bin/gizlang and ci for their children; unset, no slice is used. | ci, test |
| `GIZLANG_GC_STRESS` | Any value but 0 collects at each Ref allocation to find a missing root; giz test sets it to 1, and unset means off. | test |
| `GIZLANG_HANDED` | Number of descriptors handed to this process, counted from descriptor 3 up; the spawner sets it, not a person. | program |
| `GIZLANG_HOSTS` | Build hosts that bin/gizlang reserved for this command, and cleaned up after it; set by bin/gizlang, so the command is not placed again. | build, test |
| `GIZLANG_INPUTS` | File where a test records the inputs that its process and programs observe, for replay; the test runner sets it, and unset records nothing. | test |
| `GIZLANG_IPC` | Set by the VM for a Node child process: framed IPC on its channel. | program |
| `GIZLANG_ISOLATE` | Set to 1 by a spawner for a child that must confine itself; the child clears it once it is confined. | program |
| `GIZLANG_ISOLATE_CODE` | Folder under the working directory where the spawner wrote the child's loadable units; the child clears it once it is confined. | program |
| `GIZLANG_LIVE_JIT` | The engine that giz run, giz live and giz test chose (--engine), for the processes they start: 1 for jit, each generation loaded into the live host's memory by LLVM with no link; 0 for native. | run, live, test |
| `GIZLANG_LIVE_UNITS` | Set by giz live: the units that a live host already has. | live |
| `GIZLANG_COMPILER_SECONDS` | The longest time of one compiler request in seconds, 1800 when unset; past it the compiler answers the request as failed and ends. | build |
| `GIZLANG_NEEDS_GROUP` | Set by a split test run to the needs sets that its part runs, separated by semicolons; unset, every test runs. | test |
| `GIZLANG_PROFILE_PARENT` | The span of the process that started this one, which a profiled process sets for its children so their records join its span. | program |
| `GIZLANG_PRINT_BUILT` | Set by the test runner while it asks build --store for the immutable program path; unset, build --store is silent. | build |
| `GIZLANG_RECORD` | Set by giz run --record LOG, so that the program writes each I/O result and task wake-up, in order, to that file. | run |
| `GIZLANG_REPLAY` | Set by giz run --replay LOG, so that the program runs with no I/O and gets each logged result back, in order. | run |
| `GIZLANG_ROOT` | The checkout that the running toolchain and its tools read; bin/gizlang sets it for each command it starts. |  |
| `GIZLANG_RUNTIME_ABI` | The cache key of the runtime headers, C flags and libuv pin; bin/gizlang sets it for its commands, and computes it when unset. |  |
| `GIZLANG_RUNTIME_ID` | Build id of the runtime C sources; bin/gizlang sets it for its commands, and computes it when unset. |  |
| `GIZLANG_SCOPED` | Set to 1 once a giz command runs in a memory scope, so that a nested command does not start another. |  |
| `GIZLANG_SCRIPT` | Set by the VM for a Node child process: the script that a fork runs. | program |
| `GIZLANG_SLOT` | The build slot this run holds, such as local-0; the toolchain sets it for its child commands, so they take no second slot. |  |
| `GIZLANG_SOURCE` | Source file that giz run or giz test built the program from, so a fault names its lines; the program removes it at start. | run, test |
| `GIZLANG_TESTDATA_RESTORED` | Set to the tree's path once its test data is restored, so that nested test runs do not restore it again. | test |
| `GIZLANG_TEST_JOBS` | The job tokens of a test run, as FOLDER:N: a test of a test file and an item of a suite each hold one while it runs; the test runner sets it. | test |
| `GIZLANG_TEST_ALONE` | 1 runs each test of a file in a process of its own, so one test's GPU context does not stay for the next; the test runner sets it for a GPU test file. | test |
| `GIZLANG_WORKER` | Set to 1 by the runtime in each worker process, so a worker starts no workers and shares the listening port. | program |
| `GIZPYTHONLIB` | The CPython standard library folder that a Python program loads; the CLI sets it for an installed release. Unset: the path set at build time. | program |
| `GIZ_INSTALLER` | Set by the install script: the path of the signed installer, which giz upgrade runs. | upgrade |
| `GIZ_COMMAND` | Set by @gizai/cli when its giz runs the toolchain: the command that help and messages name. Unset: gizlang. |  |
| `GIZLANG_ENV` | Set to 1 once a command has read the saved settings, so a command that it starts does not read them again. |  |

<!-- /structure:settings -->
