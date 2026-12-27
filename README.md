# Apollonian Disks JS

<p align="center">
  <img src="assets/packing.svg" width="380" alt="An Apollonian packing: a large circle filled with tangent disks, the largest labeled with their curvatures 2, 2, 3, 3, 6 and 15">
</p>

[![Node 20+](https://img.shields.io/badge/Node-20%2B-blue.svg)](package.json)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![PRs welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg)](CONTRIBUTING.md)

Generate and transform Apollonian disk packings in TypeScript, with exact
fractions from the first disk to the last. The disks use the coordinates
introduced by Jerzy Kocik.

**Working in Python?** Use the sister library,
[apollonian-disks-py](https://github.com/ddghunter/apollonian-disks-py). The two
can open each other's saved packings.

## Quick Start

```js
import { ApollonianPacking } from 'apollonian-disks';

// The packing in the picture: an outer disk and two disks inside it.
const seeds = [
  { xDot: 0, yDot: 0, beta: -1 },
  { xDot: -1, yDot: 0, beta: 2 },
  { xDot: 1, yDot: 0, beta: 2 },
];

const packing = new ApollonianPacking(seeds, { maxCurvature: 50 });
packing.generate();

packing.numDisks;     // 69
packing.edges.length; // 201 pairs of tangent disks
```

## Install

The package is not on npm yet. You need Node 20 or newer to build it from a
clone:

```sh
git clone https://github.com/ddghunter/apollonian-disks-js
cd apollonian-disks-js
npm install
npm run build
node examples/apollonian-window.mjs
```

New to programming? [Getting Started](docs/getting-started.md) covers each
step, including how to install Node.

## What You Can Do

- **Generate** a packing up to a depth or a curvature, all at once or in
  batches you can pause and resume.
- **Transform** a whole packing in place: translate it, scale it, or invert it
  in a circle.
- **Question** a single disk: what it touches, where, and whether four disks
  form a Descartes configuration.
- **Save** a packing as JSON, then load it and carry on generating.
- **Hand off** the arithmetic to a web worker as plain data.

The [guide](docs/guide.md) explains each of these.

## Exact Coordinates

A disk with center (x, y) and radius r is stored as three fractions:

```txt
xDot = x / r     yDot = y / r     beta = 1 / r
```

A negative radius means the region outside the circle. In these coordinates,
"do these disks touch?" is an exact test, so rounding cannot add a disk twice
or miss a tangency. Inputs that are not exact, such as `0.1`, are refused;
write `'1/10'`.

## Sister Libraries

| | JS (this one) | [Python](https://github.com/ddghunter/apollonian-disks-py) |
| --- | --- | --- |
| Runs on | Node 20+ | Python 3.11+ |
| A packing's disks | Plain records of exact strings | `KocikDisk` objects |
| Generate in batches or in a worker | Yes | No |
| Dependencies | `fraction.js` | None |
| Saved packings | Same JSON | Same JSON |

Each library has its own API and version number. They share the JSON format.

## Stable & Experimental

This is version 0.1.0. Names and behavior may change before 1.0.

- **Stable:** disks with a finite, nonzero radius, including an outer disk
  with a negative radius, and everything a packing does with them.
- **Experimental:** points and half-planes. `KocikDisk` can represent both,
  but neither can seed a packing, and an inversion or dilation whose result
  would be a half-plane throws.
- **Skipped without an error:** straight lines. If a shape touching three disks
  would be a line, as for curvatures 1, 1 and 4, `generate()` leaves it out.
- **Not included:** drawing, and a way to cancel `generate()` partway. Use
  `generateBatch` when you need to stop early.

## Origin

Jerzy Kocik asked for an interactive dashboard for playing with disks and
their transformations. This library grew out of that idea, and is shared so
students and researchers can inspect, test and extend it.

## Contributing

Pull requests are welcome, whether you bring math, code, a clearer
explanation or a picture. You do not need to know the whole codebase: a failing
test or a small example is a good first one. [Contributing](CONTRIBUTING.md)
has the setup and some ideas to start from, and [Design](docs/design.md)
describes how each part behaves.

## License

[MIT](LICENSE)
