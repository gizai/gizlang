---
description: "Gizlang packages: the manifest, pins, dependencies, publication to the GizStack registry, offline validation and npm packages."
aliases: /packages /docs/packages
---
# Packages

A Gizlang package is a folder with a `package.json` manifest. `giz init` writes one. A source imports another
file of the folder by its relative path (`import {area} from "./shapes.giz";`), with no entry in the manifest. A pin
(the SHA-256 of a source) is optional: with pins, a build reads exactly the bytes that you reviewed.

:::status{of="packages"}
:::

## Complete a local package workflow

Create `app/vendor/geo`. The library is inside the consumer's dependency tree. Write these files; the `.giz`
snippets are files of this package layout, not independent programs:

`app/vendor/geo/shapes.giz`:

```ts
export function area(side: i64): i64 { return side * side; }
```

`app/vendor/geo/package.json`:

```json
{"name":"geo","version":"1.0.0","gizlang":{"modules":{"shapes":{"path":"shapes.giz"}}}}
```

`app/main.giz`:

```ts
import {area} from "geo:shapes";
function main(): void { print(string(area(3))); }
```

`app/package.json`:

```json
{"name":"app","version":"1.0.0","gizlang":{"entry":{"path":"main.giz"},"modules":{},"dependencies":{"geo":{"path":"vendor/geo"}}}}
```

From the folder containing `app`, pin the tree, validate it offline and run the consumer:

```sh
giz pin app
giz get --frozen app
giz app/package.json
```

The program prints `9`. Change `area(3)` to `area(4)`, run `giz pin app` again and verify `16`.
Pins deliberately detect edited bytes; refresh them when you intend to accept a source change.
The [manifest contract](command-line.md#the-project-manifest) describes all fields. Publish the library only
after checking its public API and tests, using the publication steps below.

Local source use needs no account. Registry publication requires credentials for the registry you choose.

## The manifest

```json
{
  "name": "geo",
  "version": "1.0.0",
  "gizlang": {
    "entry": { "path": "main.giz" },
    "modules": { "shapes": { "path": "shapes.giz" } }
  }
}
```

| Field | Meaning |
| --- | --- |
| `gizlang.version` | The toolchain version that builds the package |
| `gizlang.entry` | The executable main source, with an optional pin; omit it for a module-only library |
| `gizlang.modules` | Optional: the sources that other packages import by name (`"shapes"`), each with an optional pin |

`giz pin DIR` writes the pins, and refreshes them after you edit a pinned source.
A package must declare an entry or at least one public module.

## Use a package

```sh
giz get . geo@1.0.0
```

`giz get` records the dependency with its exact version and pins, and fetches it from the
GizStack registry.

## Publish a package

Your [terminal token](https://gizstack.com/token) page prints the three settings publication needs. Paste them, then:

```sh
giz publish .
```

- A version is immutable. A yank hides it from new resolutions only.
- Public or private, source or compiled: you choose each one.
- You keep your code and choose its license. The [Gizlang license](https://gizstack.com/license) covers the
  toolchain, not your packages.

## Validate offline

`giz get --frozen DIR` checks a package and its dependencies against their exact pins. It
changes no file, selects no version and uses no network. A missing or edited source fails.

## npm packages

`giz get DIR npm:NAME@SPEC` adds an npm package with its exact version. Installation scripts
never run. [TypeScript and npm](javascript-python.md) shows how a program uses it.

## Playground projects

The [Playground](https://gizstack.com/play) exports an ordinary project: `main.giz` and its pinned `package.json`.
Save both in one folder and run `giz package.json`.
