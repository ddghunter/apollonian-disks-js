# Agent instructions

`CLAUDE.md` is a symlink to this file. Edit this file only.

## Purpose and authority

This is the TypeScript library `apollonian-disks`: exact Kocik disks,
Apollonian packing generation, whole-packing transforms, saving and
restoring, and the worker job protocol. It is the compatibility reference
for the Python port,
[apollonian-disks-py](https://github.com/ddghunter/apollonian-disks-py),
which generates the same packings in the same order and reads the same JSON.

The governing documents:

- [docs/guide.md](docs/guide.md): the behavior contract, including the
  contract for inversion.
- [README.md](README.md): scope, and what is
  [stable and experimental](README.md#stable--experimental).
- [CONTRIBUTING.md](CONTRIBUTING.md): setup, the repository map and the rules
  for a change.
- [CHANGELOG.md](CHANGELOG.md): what users have been told.

Design notes and plans, where a checkout has them, explain how the code got
here. They do not override these documents, and their commands are history,
not instructions.

## Correctness invariants

- Stored values are exact rationals. No floating-point approximation enters
  a stored value.
- The order of disks, edges and faces is deterministic and is part of the
  saved format. A change to it changes the JSON and breaks the Python port.
- Finite disks are stable. Points and half-planes are experimental: an
  operation handles them correctly or throws, and never returns a guess.
- A transform, a refused input or a refused worker result throws and leaves
  the packing exactly as it was.
- Generation that stops at the disk ceiling keeps the disks it added, leaves
  the rest pending, and leaves a packing that is valid, can be saved and
  loaded, and can resume.

## Evidence and compatibility

Agreement between this library and the port proves compatibility, not
mathematical correctness. Both can be wrong in the same way.

- A geometry change needs expected values worked out independently of the
  code under test, or a mathematical invariant such as involution or
  preserved tangency. [data/](data/README.md) holds packings from another
  program.
- A change to generation order, the JSON format or disk semantics also
  changes the contract with the port. Say so, and compare the two libraries
  on the same inputs when both are available.
- When the mathematics, the documents and the code disagree, report the
  conflict. Do not edit a test only to make it agree with the
  implementation.

## Workflow

Setup is in [CONTRIBUTING.md](CONTRIBUTING.md#setup). CI runs these, in this
order:

```sh
npm run lint
npm run typecheck
npm test
npm run build
npm run test:package
npm run test:pack
```

`npm run lint` is also the formatting check; `npm run format` applies the
fixes. `test:package` and `test:pack` need the build. Write the test first,
use American spelling ("center"), and add a line to `CHANGELOG.md` for
anything a user would notice.

## Scope

- Keep to what the task asks. A review-only task changes no files.
- Leave unrelated changes in the working tree alone.
- Reading the Python port does not authorize editing it. Report a defect
  found there; fix it only when asked.
- Commit and push only when asked.
