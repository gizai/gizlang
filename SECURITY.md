# Security Policy

## Reporting a Vulnerability

Report security vulnerabilities in Gizlang, GizWeb, GizDB, GizFS, GizAI, GizDesk, the installer, or `gizstack.com` privately via [GitHub Security Advisories](https://github.com/gizai/gizlang/security/advisories/new) ("Report a vulnerability"). **Never open a public GitHub issue for a security vulnerability.**

Please include:

1. The toolchain version (`giz version` or commit hash) and target platform (`uname -a`).
2. A minimal reproduction program, request trace, or configuration.
3. The observed impact and affected package (`runtime/`, `db/`, `web/`, `desk/`, etc.).

### Response SLA

1. **Acknowledgment:** within 3 business days of receipt.
2. **Triage & Reproduction:** within 7 business days, confirming severity and scope.
3. **Remediation & Coordinated Disclosure:** we develop and verify the fix, publish a signed release and security advisory, and credit the reporter (unless anonymity is requested). Please allow up to 90 days or until the patch release is published before public disclosure.

## Scope

- **In scope:** this repository (`compiler`, `runtime`, `sdk`, `db`, `fs`, `web`, `browser`, `vm`, `ai`, `hw`, `desk`, `tools`), released toolchains and `gizdb` binaries, the `@gizai/cli` npm package, `gizstack.com/install`, `gizstack.com`, and `*.giz.sh`.
- **Out of scope:** volumetric denial-of-service against hosted services, social engineering, and automated scanner output without a demonstrable exploit path.

## Security Architecture and Isolation Model

- **Process Trust Boundary:** The compiler, LLVM backend, and native C runtime execute with the privileges of the host OS process. Do not run untrusted source code in the same OS process as sensitive credentials or multi-tenant data without OS-level isolation.
- **Tenant Isolation (`GIZLANG_ISOLATE=1`):** `runtime/isolate.c` confines isolated processes on Linux using unprivileged user, mount, PID, network, IPC, UTS, and cgroup namespaces (`CLONE_NEW*`), `pivot_root` with `MS_NOEXEC`/`MS_NOSUID`/`MS_NODEV` mounts, capability dropping (`capset`), and strict `seccomp-BPF` syscall filters.
- **Filesystem Confinement (`GIZLANG_CONFINE_READ` / `GIZLANG_CONFINE_WRITE`):** Untrusted content renderers (such as `gizbrowser`) enforce Linux Landlock rulesets (`ABI v1–v5`) combined with `PR_SET_NO_NEW_PRIVS` and `seccomp-BPF`.
- **Resource Accounting (`SpawnOptions.limits`):** Multi-tenant child processes are placed into dedicated `cgroup v2` leaves enforcing `memory.max`, `memory.swap.max=0`, `cpu.max`, and `pids.max` before user code executes.
