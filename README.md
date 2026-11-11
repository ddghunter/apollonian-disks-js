# Apollonian Disks JS

A TypeScript library for generating and transforming Apollonian disk packings
with exact rational arithmetic, using the disk coordinates introduced by Jerzy
Kocik.

```js
import { ApollonianPacking } from 'apollonian-disks';

// Four mutually tangent disks: an outer disk and three inside it.
const seed = [
  { xDot: 0, yDot: 0, beta: -1 },
  { xDot: -1, yDot: 0, beta: 2 },
  { xDot: 1, yDot: 0, beta: 2 },
  { xDot: 0, yDot: 2, beta: 3 },
];

const packing = new ApollonianPacking(seed, { maxDepth: 3 });
packing.generate();

console.log(packing.numDisks);     // 56
console.log(packing.edges.length); // 162 tangencies
```

## Documentation

| If you want to | Read |
| --- | --- |
| Run it for the first time, with no programming experience | [Getting Started](docs/getting-started.md) |
| Use it in your own code | [Guide](docs/guide.md) |
| Change the library or add to it | [Contributing](CONTRIBUTING.md) |

## Why This Exists

The project explores Apollonian disk packings using the coordinate system
introduced by Jerzy Kocik. Instead of treating a disk only as a Euclidean
center and radius, the code represents disks using algebraic coordinates:

```txt
xDot = x / r
yDot = y / r
beta = 1 / r
gamma = (xDot^2 + yDot^2 - 1) / beta
```

That turns geometric questions like "are these disks tangent?" into exact
algebraic checks. Every value is a rational number stored exactly, so a
packing generated to any depth has no rounding error in it.

The longer-term hope is a useful playground for:

- generating and inspecting Apollonian packings
- experimenting with Kocik disk coordinates
- building graph-based tools around disk tangency
- visualizing the structure of packings
- testing mathematical ideas in code without losing exactness to
  floating-point error

## Origin & Intent

This project began as a response to Jerzy Kocik's request for an interactive
disk dashboard: a place to play with disks, transformations, and packing
structure. The code in this repository grew from that dashboard idea into a
small TypeScript library for the underlying disk and graph logic.

It is shared openly to support mathematical exploration, collaboration, and
further development by interested students and researchers. The project is not
intended as a private claim over the ideas; it is meant to make the work easier
to inspect, test, discuss, and extend.

## Installing

The package is not on npm yet. For now, download or clone this repository and
build it, which takes two commands:

```sh
npm install
```

```sh
npm run build
```

[Getting Started](docs/getting-started.md) walks through this step by step,
including installing Node. Node 20 or newer is required.

## What It Does

- **Exact disks.** `KocikDisk` holds one disk exactly and answers questions
  about it: tangency, the point of tangency, Descartes configurations, and
  conversion to and from center and radius.
- **Packing generation.** `ApollonianPacking` grows a packing from three or
  more seed disks, up to a depth or a curvature limit, all at once or in
  batches that can be paused and continued.
- **Maps of the whole plane.** A packing can be translated, scaled and
  inverted in a circle, in place, keeping its structure.
- **Saving and restoring.** A packing goes to JSON and back exactly, and
  carries on generating where it stopped.
- **Work elsewhere.** The arithmetic can be handed to a web worker as plain
  data and merged back.
- **Limits on growth.** A size limit on each exact value and a ceiling on the
  number of disks stop a run before it exhausts memory, without losing work.

## Stable & Experimental

This is version 0.1.0, the first release. Until 1.0, names and behavior may
still change between versions.

**Stable: finite disks.** Disks with a finite, nonzero radius, including an
outer disk written with a negative radius, are what the library is built and
tested for. This covers `KocikDisk` operations on such disks, packing
generation, `translate`, `dilate` and `invert`, saving and restoring, and the
worker job methods.

**Experimental: points and half-planes.** `KocikDisk` can represent a point
(infinite curvature) and a half-plane (infinite radius), but support is
incomplete. They cannot be used as seed disks, and an inversion or dilation
whose result would be a half-plane throws instead of returning one.

**Not included:**

- visualization; this package produces the disks, and drawing them is left to
  other tools
- a time limit or cancellation inside `generate()`; use `generateBatch` when
  you need to stop early
- processing faces in order of size; they are processed in queue order

## License

This project is licensed under the MIT License. See `LICENSE` for details.
