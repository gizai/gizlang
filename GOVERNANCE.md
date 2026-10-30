# Governance

Giz Inc. stewards Gizlang. This page says who decides, how a larger change is proposed, how releases are made and
where the roadmap is. [CONTRIBUTING.md](CONTRIBUTING.md) says how to send a change; [SECURITY.md](SECURITY.md) how to
report a vulnerability; [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md) how we treat each other.

## Maintainers

The maintainers are the members of [@gizai/maintainers](https://github.com/orgs/gizai/teams/maintainers). They
review and merge pull requests ([CODEOWNERS](.github/CODEOWNERS)), triage issues and make releases. A contributor
whose changes have been steady and careful over several months may be invited; a maintainer who has been inactive for
six months steps down and may come back at any time.

## Decisions

- A change is merged when a maintainer approves it and the checks pass: license, secret scan, bootstrap, structure,
  documents, the tests and the DCO sign-off ([CI](.github/workflows/ci.yml)).
- A larger change (a language feature, a new SDK module, a change of a public API or of a file format) starts as a
  [proposal](https://github.com/gizai/gizlang/issues/new?template=proposal.yml): the problem, the design, what it
  replaces and what it costs. It is discussed in the issue; the maintainers accept or decline it there and say why.
  An accepted design is written into the guide or reference page that owns its subject, not kept in a separate
  document.
- When the maintainers do not agree, the lead maintainer of Giz Inc. decides.

## Releases

- A release is made from `main`. Its version is `0.1.0-preview.YYYYMMDD.N`; it never changes after it is published.
- Each release lists its files in the [release catalog](https://gizstack.com/api/releases), each with its SHA-256 in
  an envelope signed with Ed25519, and carries the third-party notices in `share/licenses/`. The npm package
  `@gizai/cli` installs and upgrades it ([quickstart](docs/quickstart.md#keep-the-toolchain-current)).
- The [changelog](docs/operations/changelog.md) lists the changes that affect users. While the version is a preview,
  a release may change a language or library API; the changelog entry then says how to migrate.
- Security fixes go into the next release; older previews are not patched.

## Roadmap

The roadmap is the open issues labeled
[`roadmap`](https://github.com/gizai/gizlang/issues?q=is%3Aopen+label%3Aroadmap), each with what it delivers and
what is left. Proposals accepted for later get the label too.
