# Contributing

Thanks for helping with `apollonian-disks`. The project sits between
mathematics, geometry, graph algorithms and software design, so useful
contributions can be mathematical, computational, explanatory or visual. It is
fine to be comfortable in only one of those areas.

You do not need to understand the whole codebase first. Small, clear
improvements are welcome.

## Setup

You need Node 20 or newer. If you have never used Node, see
[Getting Started](docs/getting-started.md). If you use conda,
`conda env create -f environment.yml` gives you an environment with the
version of Node the project is tested on.

```sh
npm install            # install dependencies
npm test               # run the tests with Vitest
npm run typecheck      # type-check sources and tests
npm run build          # build ESM, CommonJS and type declarations with tsup
npm run test:package   # load the built package as CommonJS, ESM and TypeScript
npm run test:pack      # pack it, install the tarball elsewhere, and load that
npm run lint           # check formatting and lint rules with Biome
npm run format         # fix formatting and the lint findings that are safe to fix
npm run cov            # run the tests with coverage
```

`npm run test:package` and `npm run test:pack` need a build first. Both import
`apollonian-disks` by name, so they check the `exports` map and built files,
not the sources. `test:pack` goes further and installs the packed tarball in
an empty folder, which catches a file left out of the package.

Run `npm run format` before you commit. CI runs `npm run lint` and fails on
anything it would change.

If a fresh checkout reports missing native Rollup or Rolldown optional
dependencies, reinstall from the lockfile with `npm ci`.

## Repository Map

```txt
src/
  index.ts             Everything the package exports
  fraction.ts          The exact rational type, rational strings and the size limit
  types.ts             Shared types

  disks/
    kocik-disk.ts      One exact disk and its operations

  math/
    geometry.ts        Descartes completion and geometry predicates
    complex.ts         Complex helpers built from Fractions
    fraction.ts        Fraction utilities, including exact square roots

  packing/
    graph.ts           ApollonianPacking: generation, transforms, save and restore
    store.ts           Disk, edge and face stores
    worker.ts          The arithmetic for a job, with no access to the packing

  utils/
    validation.ts      Runtime checks for input values

test/
  data.ts              Small known disk configurations
  disks.test.ts        KocikDisk behavior, including inversion
  geometry.test.ts     Descartes and tangency checks
  packing.test.ts      Basic generation
  completion.test.ts   Batch termination and changing limits
  limits.test.ts       The value size limit and the disk ceiling
  boundaries.test.ts   Rejected input, exact square roots, no hand editing
  inputs.test.ts       Which input values are accepted
  validation.test.ts   The runtime checks
  exactness.test.ts    Exact storage, identity and worker transport
  stores.test.ts       Read-only records and processed faces
  serialization.test.ts  JSON round trips and rejected input
  worker.test.ts       Jobs, in-flight accounting and recovery
  transform.test.ts    Resize, dilation, translation and packing inversion
  reference.test.ts    Generation against packings from another program

data/                  Packings from another program, used as reference data
test-package/          Checks that load the built package by name
examples/              Runnable scripts
docs/                  The guide, the design and the beginner instructions
```

Tests import from `src` directly. Examples and `test-package/` import the
built package by name.

## Good Ways To Start

- read the [guide](docs/guide.md) and run the tests
- look at the small disk configurations in `test/data.ts`
- add a small test for behavior you want to understand
- improve an explanation that confused you
- add a small example under `examples/`
- document a Kocik coordinate formula with a reference
- add a comment where a mathematical step is hard to follow

Larger pieces of work:

- half-plane and point handling, including inversions and dilations whose
  result is a half-plane
- processing faces in order of curvature instead of queue order
- a visualization that reads `packing.disks` and `packing.edges`
- queries over the generated graph

## How To Make A Change

Keep a pull request to one thing: one test, one fix, one idea documented, one
example or one small feature.

- **Write the test first.** If you find a bug, a failing test that captures it
  is a complete and welcome contribution on its own.
- **Mathematical changes** need at least one test that shows the expected
  geometry, with the expected values worked out independently of the code
  under test.
- **Generation changes** need a test that checks counts, pending faces, edges
  or generated disks. Small deterministic examples are better than large
  generated snapshots.
- **Keep it exact.** Use rational operations. Do not introduce floating-point
  approximations into stored values.
- **Fail safely.** A transform (`translate`, `dilate`, `invert`), a refused
  input or a refused worker result throws and leaves the packing exactly as
  it was. Generation is different on purpose: when it stops at the disk
  ceiling it keeps the disks it has added and leaves the rest of the work
  pending. In both cases the packing must still be valid afterward.
- **Use American spelling** in code and documentation: "center", not "centre".
- Avoid broad refactors unless the change needs them, and keep public names
  plain.
- Comment only where a mathematical or structural step is not obvious from
  the code.
- Add a line to `CHANGELOG.md` for anything a user of the library would
  notice.

## Issues And Pull Requests

For an issue, include what you expected, what happened instead, a small code
example if you can, and any mathematical notes or references.

For a pull request, include a short summary, why the change is useful, which
tests you ran, and anything uncertain that later contributors should know. A
draft pull request for early feedback is fine.

## Uncertainty

Some parts of the project are unfinished on purpose; the
[README](README.md#stable--experimental) lists what is stable and what is
experimental. When something is mathematically uncertain, say so plainly in
the code and in the pull request. A clear "not sure yet" is more useful than
hiding uncertainty behind a clean API.

Questions, corrections and partial discoveries are welcome. Be generous with
context, especially when connecting code to geometry.
