# Governance

Giz Inc. stewards Gizlang. This page says who decides, how a larger change is proposed, how releases are made and
where the roadmap is. [CONTRIBUTING.md](CONTRIBUTING.md) says how to send a change; [SECURITY.md](SECURITY.md) how to
report a vulnerability; [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md) how we treat each other.

## Maintainers

Giz Inc. maintains Gizlang. One maintainer currently reviews contributions through GitHub pull requests.
The maintainer triages issues, reviews contributions and publishes releases. The project can add reviewers as contributors take responsibility for specific areas.

## Decisions

- Pull requests require maintainer review and the [CI checks](.github/workflows/ci.yml), including the license check, repository history scan, build, tests and DCO sign-off.
- A larger change (a language feature, a new SDK module, a change of a public API or of a file format) starts as a
  [proposal](https://github.com/gizai/gizlang/issues/new?template=proposal.yml): the problem, the design, what it
  replaces and what it costs. It is discussed in the issue; the maintainers accept or decline it there and say why.
  An accepted design is written into the guide or reference page that owns its subject, not kept in a separate
  document.
- When the maintainers do not agree, the lead maintainer of Giz Inc. decides.

## Releases

- A release is made from `main`. Its version is SemVer (`0.1.2`); it never changes after it is published.
- Each release lists its files in the [release catalog](https://gizstack.com/api/releases), each with its SHA-256 in
  an envelope signed with Ed25519, and carries the third-party notices in `share/licenses/`. The npm package
  `@gizai/cli` installs and upgrades it ([quickstart](docs/quickstart.md#keep-the-toolchain-current)).
- The [changelog](https://platform.gizstack.com/changelog) gives the release notes of each version. Before 1.0,
  a release may change a language or library API; the changelog entry then says how to migrate.
- Security fixes go into the next release; older versions are not patched.

## Roadmap

See the [public roadmap](https://platform.gizstack.com/roadmap) for capabilities and milestones.
Track individual proposals and implementation work in [GitHub issues](https://github.com/gizai/gizlang/issues).
