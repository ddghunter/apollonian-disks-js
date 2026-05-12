# Apollonian Disks JS

Experimental TypeScript tools for working with Kocik-style disk coordinates,
exact disk relations, and Apollonian packing graphs.

This project is still a research/workbench project. The code is not meant to
pretend that every mathematical case is solved yet. The goal right now is to
provide a clear skeleton that collaborators can read, test, question, and build
on.

## Why This Exists

The project explores Apollonian disk packings using the coordinate system
introduced by Jerzy Kocik. Instead of treating a disk only as a Euclidean center
and radius, the code represents disks using algebraic coordinates:

```txt
xDot = x / r
yDot = y / r
beta = 1 / r
gamma = (xDot^2 + yDot^2 - 1) / beta
```

That turns geometric questions like "are these disks tangent?" into exact
algebraic checks using rational arithmetic.

The longer-term hope is to make this a useful playground for:

- generating and inspecting Apollonian packings
- experimenting with Kocik disk coordinates
- building graph-based tools around disk tangency
- visualizing the structure of packings
- testing mathematical ideas in code without immediately losing exactness to
  floating-point error

## Origin And Intent

This project began as a response to Jerzy Kocik's request for an interactive
disk dashboard: a place to play with disks, transformations, and packing
structure. The code in this repository grew from that dashboard idea into a
small TypeScript library/workbench for the underlying disk and graph logic.

It is shared openly to support mathematical exploration, collaboration, and
further development by interested students and researchers. The project is not
intended as a private claim over the ideas; it is meant to make the work easier
to inspect, test, discuss, and extend.

## Project Status

This is a good collaboration skeleton, not a polished public library.

Working pieces include:

- `KocikDisk`, a disk model with exact rational coordinates
- Euclidean-to-Kocik and Kocik-to-Euclidean conversion helpers
- exact inner product, tangency, perpendicularity, and Descartes checks
- an `ApollonianPacking` graph object for generating disks from triangular faces
- stores for disks, tangent edges, pending faces, and processed faces
- a worker-style API shape for splitting face computation from graph merging
- tests for geometry, disk behavior, validation, and packing generation

Known unfinished areas include:

- Descartes generation currently supports finite disks only
- some half-plane cases are intentionally not implemented yet
- the graph generation order is still simple and may later use a priority queue
- resumable/interrupted generation is planned but not built
- visualization is not part of this package yet
- the README and contribution workflow are just beginning

If you are joining the project, you do not need to understand all of the
architecture on day one. Start by running tests, reading one folder at a time,
and trying small experiments.

## Quick Start

Install dependencies:

```sh
npm install
```

Run the test suite:

```sh
npm test
```

Build the package:

```sh
npm run build
```

The package entry point is:

```ts
import { ApollonianPacking, KocikDisk } from 'apollonian-disks';
```

When working inside this repository, tests import directly from `src`.

## A First Example

This example starts with four mutually tangent disks and generates the first
layer of an Apollonian packing.

```ts
import { ApollonianPacking } from './src';

const seed = [
  { xDot: 0, yDot: 0, beta: -1 },
  { xDot: -1, yDot: 0, beta: 2 },
  { xDot: 1, yDot: 0, beta: 2 },
  { xDot: 0, yDot: 2, beta: 3 },
];

const packing = new ApollonianPacking(seed, { maxDepth: 1 });

packing.generate();

console.log(packing.numDisks);
console.log(packing.disks);
console.log(packing.edges);
```

The seed above is also used in the tests. It is a good place to start because
it is small enough to inspect by hand.

## Mental Model

The most important idea is that there are two related layers:

1. `KocikDisk` is the mathematical disk object.
2. `ApollonianPacking` is the graph/generation object.

`KocikDisk` stores exact `Fraction` values and knows how to answer geometry
questions:

```ts
import { KocikDisk } from './src';

const a = new KocikDisk({ xDot: -1, yDot: 0, beta: 2 });
const b = new KocikDisk({ xDot: 1, yDot: 0, beta: 2 });

console.log(a.isTangentTo(b));
console.log(a.pointOfTangencyWith(b));
```

`ApollonianPacking` stores compact numeric records so larger generated packings
are lighter to hold in memory:

```ts
const packing = new ApollonianPacking(seed, { maxDepth: 2 });

const stats = packing.generateBatch({ faceLimit: 10 });

console.log(stats);
console.log(packing.pendingFaces);
```

In other words:

- use `KocikDisk` when you are thinking about one disk or a small group of disks
- use `ApollonianPacking` when you are thinking about generation and graph shape

## Repository Map

```txt
src/
  disks/
    kocik-disk.ts      Core disk representation and disk operations

  math/
    geometry.ts        Descartes generation and geometry predicates
    complex.ts         Exact-ish complex helpers built from Fractions
    fraction.ts        Fraction utilities

  packing/
    graph.ts           ApollonianPacking graph and generation workflow
    store.ts           Disk, edge, pending-face, and processed-face stores
    worker.ts          Face-processing API boundary

  utils/
    validation.ts      Runtime checks for scalars, beta values, etc.

test/
  data.ts              Small known disk configurations
  disks.test.ts        KocikDisk behavior
  geometry.test.ts     Descartes/tangency checks
  packing.test.ts      Graph generation behavior
```

## Terms Used In The Code

`beta`
: Signed curvature. For ordinary disks, `beta = 1 / r`. A negative value
usually represents the outer disk around a packing.

`xDot`, `yDot`
: Scaled center coordinates. For ordinary disks, `xDot = x / r` and
`yDot = y / r`.

`KocikDisk`
: The exact mathematical disk object used for geometry operations.

`PackingDisk`
: A compact plain object used inside generated packing graphs.

`face`
: A triple of disk indexes. In this project, a pending face is a triangle of
mutually tangent disks that may generate a new Descartes disk.

`edge`
: A pair of disk indexes representing tangency in the packing graph.

`depth`
: A generation counter. Seed disks are depth 0 by default; generated disks have
larger depths.

## How Generation Works

At a high level:

1. Start with at least three initial disks.
2. The packing discovers tangent edges between seed disks.
3. The packing discovers triangular faces made from mutually tangent disks.
4. Each pending face is passed to Descartes generation.
5. New candidate disks are checked for duplicates and generation limits.
6. Accepted disks are added to the disk store.
7. New edges and pending faces are created around each accepted disk.

The main class is `ApollonianPacking` in `src/packing/graph.ts`.

Useful methods:

- `generate()` processes until there are no more pending faces under the limits
- `generateBatch({ faceLimit })` processes a bounded number of faces
- `takeWorkerJob(faceLimit)` creates a portable face-computation job
- `mergeWorkerResult(result)` merges computed candidates back into the graph
- `proposeDisksForFace(face)` returns candidates without changing the graph

## Good First Contributions

If you are new to the codebase, these are good places to help:

- add small examples under an `examples/` folder
- improve README explanations or diagrams
- add tests for edge cases that are already supported
- document Kocik coordinate formulas with references
- build a simple visualization that consumes `packing.disks` and `packing.edges`
- add comments where a mathematical step is hard to follow
- turn known TODOs into small GitHub issues
- experiment with different generation limits and record what happens

More advanced contributions:

- improve half-plane handling
- make generation resumable
- explore priority-based face processing
- harden the worker API for browser or server execution
- design graph queries over the generated packing

## Collaboration Notes

This project sits between mathematics, geometry, graph algorithms, and software
design. It is okay if you only feel comfortable in one of those areas.

Helpful ways to participate:

- ask questions directly in issues or discussions
- write down confusing parts as you encounter them
- add tests before changing behavior
- keep changes small and focused
- include the mathematical reason for a change when you know it
- include the computational reason for a change when the math is still uncertain

When something is mathematically uncertain, mark it clearly. It is better for
the code to say "this is experimental" than to hide uncertainty behind a clean
API.

## Current Package Scripts

```sh
npm test          # run tests with Vitest
npm run build    # build ESM, CommonJS, and type declarations with tsup
npm run cov      # run coverage
```

If a fresh checkout reports missing native Rollup/Rolldown optional
dependencies, reinstall dependencies from the lockfile:

```sh
npm ci
```

## License

This project is licensed under the MIT License. See `LICENSE` for details.
