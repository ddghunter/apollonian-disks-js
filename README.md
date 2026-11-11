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

## Origin & Intent

This project began as a response to Jerzy Kocik's request for an interactive
disk dashboard: a place to play with disks, transformations, and packing
structure. The code in this repository grew from that dashboard idea into a
small TypeScript library/workbench for the underlying disk and graph logic.

It is shared openly to support mathematical exploration, collaboration, and
further development by interested students and researchers. The project is not
intended as a private claim over the ideas; it is meant to make the work easier
to inspect, test, discuss, and extend.

## Project Status

The library covers finite disks with exact rational coordinates. Working pieces:

- `KocikDisk`: exact disks, Euclidean conversion, tangency and Descartes
  checks, inversion of a finite disk in a circle, and `resize`, `dilate` and
  `translate`
- `ApollonianPacking`: generation under a depth or curvature limit, batched
  generation, a worker job API, in-place `dilate`, `translate` and `invert` of
  a whole packing, and JSON save and restore
- exact input rules: safe integers, rational strings and `Fraction`; inexact
  numbers are rejected rather than approximated
- two limits on growth: a size limit on each exact value and a ceiling on the
  number of disks
- tests for geometry, disk behavior, validation, exact storage, completion,
  worker accounting, serialization and transformations, plus a check that the
  built package loads as CommonJS, ESM and TypeScript

Known unfinished areas:

- half-plane and point handling is incomplete, including inversions and
  dilations whose result is a half-plane
- faces are processed in simple queue order; a priority queue may come later
- there is no time limit or cancellation inside `generate()`; use
  `generateBatch` when the caller needs to stop early (see Time And Memory)
- visualization is not part of this package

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

A runnable version that imports the built package lives in `examples/`:

```sh
npm run build
node examples/apollonian-window.mjs
```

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

`ApollonianPacking` stores a plain record for each disk instead of a
`KocikDisk`. Its coordinates are exact rational strings, written as an integer
or as numerator/denominator:

```ts
packing.disks[0];                  // { xDot: '0', yDot: '0', beta: '-1' }
new KocikDisk(packing.disks[0]);   // back to an exact disk
```

Strings are used because they are exact at any size and pass through
`JSON.stringify` and `postMessage` unchanged, which numbers and `Fraction`
objects do not. `parseRational` and `formatRational` convert between these
strings and `Fraction`. The same strings are accepted wherever a coordinate is
expected, so `new KocikDisk({ xDot: '1/3', yDot: '0', beta: '2' })` is exact.

## Exact Inputs

Every coordinate, radius, offset, factor and curvature limit can be given in
three ways:

```ts
import { Fraction, KocikDisk } from 'apollonian-disks';

new KocikDisk({ xDot: 3, yDot: '1/10', beta: new Fraction(7, 2) });
```

- an integer `number`, as long as it is a safe integer (below 2^53 in size)
- a rational string: an integer or numerator/denominator, such as `"-7/3"`
- a `Fraction`

Any other number is rejected with an error. `0.1` is a binary approximation
rather than one tenth, and an integer beyond 2^53 may already have been
rounded, so the library asks for the exact value instead of guessing it. Write
`'1/10'`, not `0.1`.

`Infinity` keeps its two special meanings: as `beta` it marks a point, and as a
Euclidean radius it marks a half-plane.

### The Size Limit On One Value

No exact value may be longer than `MAX_RATIONAL_LENGTH` (1024) characters when
written as a rational string, counting the sign, the slash and the
denominator. A longer value is refused with an error, both when it is given as
input (a seed, a saved packing, a worker result) and when the library would
store it.

Generation stays far below the limit: new disks keep the denominators of the
seed, and numerators gain about one digit every two levels. Transforms are
what reach it. Each `translate`, `dilate` or `invert` by a non-integer value
makes every stored value longer, so a loop that applies a small transform on
every frame grows without end. Keep the original packing and apply the
accumulated transform to it instead.

A `translate`, `dilate` or `invert` that would pass the limit throws and
changes nothing.

## Saving And Restoring

Disks and packings both go through `JSON.stringify` and come back exactly:

```ts
const text = JSON.stringify(disk);          // {"xDot":"1/3","yDot":"0","beta":"2"}
const again = KocikDisk.fromJSON(JSON.parse(text));

const saved = JSON.stringify(packing);
const restored = ApollonianPacking.fromJSON(JSON.parse(saved));
restored.generateBatch({ faceLimit: 100 }); // carries on where it stopped
```

A saved packing holds its disks, edges, pending, deferred and processed faces
and limit, under `version: 1`. `fromJSON` checks the structure (field types, exact
coordinate strings, index ranges, duplicates) and throws on anything
malformed. By default it does not re-verify the geometry: edges and faces are
restored as written. For data from a source you do not control, pass
`{ verify: true }`:

```ts
ApollonianPacking.fromJSON(JSON.parse(saved), { verify: true });
```

This checks that every edge and every face is a tangency and that every
generated disk touches the face it came from, and throws otherwise. It does
not prove the packing is complete or that no two disks overlap. It took about
0.4 s for 13,124 disks, against 0.08 s without it. Coordinates must be rational strings; numbers are rejected because a
number that has been through JSON may already be rounded.

Generation can be run in bounded batches:

```ts
const packing = new ApollonianPacking(seed, { maxDepth: 2 });

const stats = packing.generateBatch({ faceLimit: 10 });

console.log(stats);
console.log(packing.pendingFaces);
```

In other words:

- use `KocikDisk` when you are thinking about one disk or a small group of disks
- use `ApollonianPacking` when you are thinking about generation and graph shape

The records a packing hands out (`disks`, `edges`, `pendingFaces`,
`processedFaces`) are frozen. Each is filed under a key derived from its
contents, so writing to one throws a `TypeError` instead of quietly breaking
duplicate detection. The arrays themselves are copies and can be sorted or
filtered freely.

## Resizing And Scaling

These are different operations with different names.

`disk.resize(factor)` changes one disk in place. Its center stays put and its
curvature is multiplied by the factor, so `resize(2)` halves the radius. It
does not preserve tangency with other disks.

`disk.dilate(factor, center?)` is where a disk lands when the whole plane is
scaled about `center` (the origin by default): its center moves along the ray
from `center`, and its radius is multiplied by the factor.

`packing.dilate(factor, center?)` scales a whole packing by dilating every
disk. Tangency is preserved, so edges, faces, depths and indexes stay as they
were.

```ts
const disk = KocikDisk.fromEuclidean({ x: 3, y: 4, r: 2 });

disk.resize(2);   // center (3, 4), radius 1
disk.dilate(2);   // center (6, 8), radius 4

packing.dilate(2);                          // about the origin
packing.dilate('5/2', { x: 1, y: '-1/3' }); // about another point
packing.translate('1/7', 2);                // moves every disk
packing.invert(circle);                     // inverts every disk in a circle
```

Things to know about `packing.dilate`:

- It changes the packing in place, replacing records one at a time, so it
  does not build a second copy.
- The order does not matter: scaling the seed first, part-way through
  generation, or at the end gives the same packing.
- A `maxCurvature` limit is not rescaled. After scaling up, disks that were
  beyond the limit may now be within it, and the next `generate` call adds
  them.
- It throws while a worker job is in flight, because that job's result would
  be in the old coordinates.
- A negative factor is a scaling combined with a half-turn about the center:
  `dilate(-1)` rotates everything by 180 degrees. Zero throws.
- Half-planes are not supported.

`resize` still takes positive factors only.

## Inversion

`disk.invert(circle)` inverts a finite disk in a circle, following Chapter 8 of
Kocik's text. With `d` the distance from the circle's center to the disk's
center, `r` the disk's radius and `R` the circle's radius, the image has

```
d' = d * R^2 / (d^2 - r^2)        r' = r * R^2 / (d^2 - r^2)
```

measured along the same ray from the circle's center.

```ts
const unit = new KocikDisk({ xDot: 0, yDot: 0, beta: 1 });
const disk = new KocikDisk({ xDot: 2, yDot: 0, beta: 1 }); // center (2, 0), r = 1

const image = disk.invert(unit);                           // center (2/3, 0), r = 1/3
image.invert(unit);                                        // the original disk
```

The contract:

- **It is an involution.** Inverting twice in the same circle returns the
  original disk, orientation included.
- **Tangency is preserved.** Tangent disks have tangent images.
- **Orientation follows the sign of `d^2 - r^2`.** A disk that does not contain
  the circle's center keeps its orientation. A disk that does contain it comes
  back with the opposite sign of curvature: the disk of radius 3 centered at
  (1, 0) inverts in the unit circle to curvature -8/3.
- **A disk inverted in itself flips orientation.** The circle is unchanged but
  inside and outside swap, so curvature 1 becomes curvature -1.
- **Only the circle's position and radius matter.** Its orientation is ignored.
- **A disk whose boundary passes through the circle's center is rejected.** Its
  image is a half-plane, and half-plane orientation is not implemented, so
  `invert` throws instead of guessing.
- **A point inverts to a point.**
- **The circle must be a finite disk.** A half-plane or a point throws.

`packing.invert(circle)` inverts a whole packing in place. Edges, faces,
depths and indexes stay as they were, because inversion preserves tangency.
Inverting twice in the same circle restores the original records. As with
`dilate`, the order does not matter for a depth limit, a `maxCurvature` limit
is re-applied to the new curvatures on the next `generate` call, and it throws
while a worker job is in flight. If any disk of the packing passes through the
circle's center, it throws and changes nothing.

## Repository Map

```txt
src/
  fraction.ts          The exact rational type, re-exported from fraction.js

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
  boundaries.test.ts   Rejected input and exact square roots
  stores.test.ts       Read-only records and processed faces
  exactness.test.ts    Exact storage, identity and worker transport
  serialization.test.ts  JSON round trips and rejected input
  completion.test.ts   Batch termination and changing limits
  worker.test.ts       Jobs, in-flight accounting and recovery
  transform.test.ts    Resize, dilation, translation and packing inversion
  inputs.test.ts       Which input values are accepted

test-package/          Checks that load the built package by name
examples/              Runnable scripts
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
- `requeueWorkerJob(job)` returns a failed or cancelled job to the queue
- `proposeDisksForFace(face)` returns candidates without changing the graph
- `has(disk)` says whether a disk with exactly those coordinates is in the packing
- `dilate(factor, center?)` scales the whole packing in place
- `translate(dx, dy)` moves the whole packing in place
- `invert(circle)` inverts the whole packing in a circle, in place
- `toJSON()` and `ApollonianPacking.fromJSON(value)` save and restore a packing

A batch loop stops on `done`:

```ts
let stats;
do {
  stats = packing.generateBatch({ faceLimit: 100 });
} while (!stats.done);
```

`done` means nothing is pending or in flight under the current limit. A face whose
next disk would be beyond the limit is moved from `pendingFaces` to
`deferredFaces` instead of being queued again. Calling `generate` or
`generateBatch` with a different value of the same kind of limit (`maxDepth` or
`maxCurvature`) puts the deferred faces back in the queue, so a finished
packing can be extended later and ends up the same as one generated to the
larger limit directly. A packing has one kind of limit, set in the constructor
or in a call; mixing the two throws.

Invalid input is rejected with an error before the graph changes: limits that
are not positive, seeds that are not a clean tangent configuration (see below),
worker results that name faces which do not exist, and any
step that would need an irrational square root.

Seed disks must be finite, must not overlap (they may touch or be apart), and
each must belong to at least one set of three mutually tangent seed disks. A
seed with a stray or overlapping disk throws, naming the disks.

### Time And Memory

Disk count decides both. A disk costs roughly 0.1 milliseconds to generate and
0.5 to 1 KB of memory, and every extra depth level multiplies the count by
about three. These were measured on one laptop with the Apollonian Window
seed, so treat them as a guide to scale, not a promise:

| `maxDepth` | Disks | `generate()` | Memory | Saved JSON |
| --- | --- | --- | --- | --- |
| 6 | 1,460 | 0.15 s | 3 MB | 0.2 MB |
| 8 | 13,124 | 1 s | 14 MB | 1.9 MB |
| 10 | 118,100 | 10 s | 112 MB | 19 MB |
| 12 | 1,062,884 | 143 s | 646 MB | 142 MB |

The last row was measured with `trackEdges: false`, which with
`trackProcessedFaces: false` (the default) uses about 40% less memory. A
`translate`, `dilate` or `invert` of the whole packing costs about 4
microseconds per disk.

**The disk ceiling.** Generation never takes a packing past `maxDisks` disks.
The default is `DEFAULT_MAX_DISKS` (200,000), about 200 MB and 20 seconds of
work. Reaching it throws, and the packing stays valid: the faces that were not
processed are still pending, so you can save it, or continue with a higher
ceiling.

```ts
const packing = new ApollonianPacking(seed, { maxDepth: 14, maxDisks: 50_000 });

try {
  packing.generate();
} catch (error) {
  // 50,000 disks so far, and nothing lost.
  packing.generate({ maxDisks: 100_000 }); // carries on
}
```

Set it in the constructor, in a single `generate`, `generateBatch` or
`mergeWorkerResult` call, or in `fromJSON(value, { maxDisks })`. Pass
`Infinity` for no ceiling. It is not written by `toJSON`, because it describes
the machine doing the work and not the packing.

**Loading a packing larger than the ceiling.** `fromJSON` refuses a saved
packing with more disks than `maxDisks`. To load part of it instead, pass
`truncate: true`:

```ts
const partial = ApollonianPacking.fromJSON(JSON.parse(saved), {
  maxDisks: 50_000,
  truncate: true,
});
```

This loads the first 50,000 disks. Disks are saved in the order they were
generated, so these are the earliest ones: a coarser version of the same
packing. The faces of the disks left out go back to pending, so the result is
a valid packing, and generating it further under a higher ceiling gives the
original back. Seed disks cannot be left out.

`fromJSON` receives data that is already parsed, so the whole file has been in
memory once by then. A saved packing is about 120 to 160 bytes per disk, which
lets you estimate the disk count from the file size before parsing it.

**Time.** `generate()` runs to the end without a pause and cannot be
cancelled. When that matters, for example in a browser, call `generateBatch`
in a loop instead and stop calling it when you want to stop. A `faceLimit` of
1,000 is roughly 0.1 seconds of work per call.

With `trackProcessedFaces: true`, `processedFaces` holds one
`[i, j, k, child]` record per generated disk. A face can appear twice, once for
each of its two Descartes completions.

### Working With Jobs

`takeWorkerJob` and `mergeWorkerResult` split the arithmetic from the graph
update, so the arithmetic can run elsewhere. Jobs and results are plain data
that survive `postMessage` and JSON.

```ts
const job = packing.takeWorkerJob(100);        // faces are now "in flight"
const result = processPackingFaces(job);       // run this part in a worker
const stats = packing.mergeWorkerResult(result);
```

- Faces in a job are counted in `inFlightFaces`, and `done` stays false until
  every job has been merged or returned.
- `requeueWorkerJob(job)` returns a job that failed or was cancelled to the
  queue.
- A result must carry the `jobId` of a job this packing handed out. Results
  from another packing, from before a save was restored, or written by hand are
  refused.
- Results are trusted otherwise. `mergeWorkerResult` checks that each face names
  three existing disks, but does not re-check that a candidate is tangent to them.
- Merging the same result twice is harmless, and results may arrive in any
  order.
- Saving a packing writes its in-flight faces as pending, so a restored
  packing computes them again.
- If the computation throws inside `generate` or `generateBatch`, the faces it
  was working on go back to the queue.

## Good First Contributions

If you are new to the codebase, these are good places to help:

- add more small examples under the `examples/` folder
- improve README explanations or diagrams
- add tests for edge cases that are already supported
- document Kocik coordinate formulas with references
- build a simple visualization that consumes `packing.disks` and `packing.edges`
- add comments where a mathematical step is hard to follow
- turn known TODOs into small GitHub issues
- experiment with different generation limits and record what happens

More advanced contributions:

- improve half-plane handling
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
npm test               # run tests with Vitest
npm run typecheck      # type-check sources and tests
npm run build          # build ESM, CommonJS, and type declarations with tsup
npm run test:package   # load the built package as CommonJS, ESM and TypeScript
npm run cov            # run coverage
```

`npm run test:package` needs a build first. It imports `apollonian-disks` by
name, so it checks the files and `exports` map that would be published rather
than the sources. Node 20 or newer is required.

If a fresh checkout reports missing native Rollup/Rolldown optional
dependencies, reinstall dependencies from the lockfile:

```sh
npm ci
```

## License

This project is licensed under the MIT License. See `LICENSE` for details.
