# Agent instructions

`CLAUDE.md` is a symlink to this file. Edit this file only.

## Purpose and authority

This is the TypeScript library `apollonian-disks`: exact Kocik disks,
Apollonian packing generation, whole-packing transforms, saving and
restoring, and the worker job protocol.

The governing documents:

- [docs/guide.md](docs/guide.md): the behavior contract, including the
  contract for inversion.
- [docs/design.md](docs/design.md): the exact behavior of each part, in more
  detail. The guide wins where they differ.
- [README.md](README.md): scope, and what is
  [stable and experimental](README.md#stable--experimental).
- [CONTRIBUTING.md](CONTRIBUTING.md): setup, the repository map and the rules
  for a change.
- [CHANGELOG.md](CHANGELOG.md): what users have been told.

A checkout may also have working notes under `docs/internal/` and
`docs/superpowers/`, which are not tracked in git. They explain how the code
got here. They do not override these documents, and the commands in them,
commits included, are history, not instructions.

[apollonian-disks-py](https://github.com/ddghunter/apollonian-disks-py) is a
sister library, not a port that has to follow this one. Each has its own API,
behavior and version. They share the [JSON format](docs/design.md#json-format).

## Correctness invariants

- Stored values are exact rationals. No floating-point approximation enters
  a stored value.
- Generation is deterministic: the same seeds, limit and calls give the same
  disks, edges and faces in the same order.
- Finite disks are stable. Points and half-planes are experimental: an
  operation handles them correctly or throws, and never returns a guess.
- A transform, a refused input or a refused worker result throws and leaves
  the packing exactly as it was.
- Generation that stops at the disk ceiling keeps the disks it added, leaves
  the rest pending, and leaves a packing that is valid, can be saved and
  loaded, and can resume.

## Evidence and compatibility

Agreement with another program is not proof that the mathematics is right.

- A geometry change needs expected values worked out independently of the
  code under test, or a mathematical invariant such as involution or
  preserved tangency. [data/](data/README.md) holds packings from another
  program.
- A change to the JSON format affects the Python library too. Say so, and
  check that each library still loads what the other saves.
- When the mathematics, the documents and the code disagree, report the
  conflict. Do not edit a test only to make it agree with the
  implementation.

## Skills

Use the Superpowers and Ponytail skills for every task, if they are available:
Superpowers for how to work (planning, test first, debugging, checking before
claiming success) and Ponytail for keeping each change as small as it can be.
Where a skill and this file disagree, follow this file. In particular, a skill
does not authorize a commit or a push, and its plans and specs stay in
`docs/superpowers/`. If they are not available, carry on without them.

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
- Work here does not authorize editing the Python library. Report a defect
  found there; fix it only when asked.
- Commit and push only when asked.
