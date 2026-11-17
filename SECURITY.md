# Security Policy

## Reporting a Vulnerability

Report security vulnerabilities in Gizlang, GizApp, GizDB, GizFS, GizAI, GizDesk, the installer, or `gizstack.com` privately via [GitHub Security Advisories](https://github.com/gizai/gizlang/security/advisories/new) ("Report a vulnerability"). **Never open a public GitHub issue for a security vulnerability.**

Please include:

1. The toolchain version (`giz version` or commit hash) and target platform (`uname -a`).
2. A minimal reproduction program, request trace, or configuration.
3. The observed impact and affected package (`runtime/`, `db/`, `app/`, `desk/`, etc.).

### Response SLA

1. **Acknowledgment:** within 3 business days of receipt.
2. **Triage & Reproduction:** within 7 business days, confirming severity and scope.
3. **Remediation & Coordinated Disclosure:** we develop and verify the fix, publish a signed release and security advisory, and credit the reporter (unless anonymity is requested). Please allow up to 90 days or until the patch release is published before public disclosure.

## Scope

- **In scope:** this repository (`compiler`, `runtime`, `sdk`, `db`, `fs`, `app`, `browser`, `vm`, `ai`, `hw`, `desk`, `tools`), released toolchains and `gizdb` binaries, the `@gizai/cli` npm package, `gizstack.com/install`, `gizstack.com`, and `*.giz.sh`.
- **Out of scope:** volumetric denial-of-service against hosted services, social engineering, and automated scanner output without a demonstrable exploit path.

## Isolation model

The compiler, the LLVM backend and the native runtime run with the rights of their OS process. Do not run untrusted
code in a process that holds credentials or the data of several tenants. The isolation that Gizlang gives is per
process, and each part has one description:

- [Isolation](docs/internals/system.md#isolation): a tenant's process on Linux, in namespaces of its own, its folder as
  its root, with no capabilities and a seccomp filter.
- [Confinement](docs/internals/system.md#confinement): a process that runs untrusted content (a browser's renderer, an
  agent's command), kept to some files and, if asked, off the network, on Linux, macOS and Windows.
- [Resource limits](docs/internals/system.md#resource-limits): a child's memory, CPU and processes in a cgroup v2.
- [Agent isolation](docs/internals/agent-isolation.md): what keeps a GizDesk agent to the folders that a person gave
  it, and what does not.
