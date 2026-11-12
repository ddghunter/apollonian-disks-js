# Guide

How to use `apollonian-disks` in your own code. If you have not run anything
yet, start with [Getting Started](getting-started.md).

- [Two Layers](#two-layers)
- [Terms](#terms)
- [Exact Inputs](#exact-inputs)
- [Generating A Packing](#generating-a-packing)
- [Time And Memory](#time-and-memory)
- [Saving And Restoring](#saving-and-restoring)
- [Resizing, Scaling And Moving](#resizing-scaling-and-moving)
- [Inversion](#inversion)
- [Working With Jobs](#working-with-jobs)

## Two Layers

1. `KocikDisk` is one exact disk. Use it when you are thinking about one disk
   or a small group of disks.
2. `ApollonianPacking` is a packing: its disks, which of them touch, and the
   work still to do. Use it when you are thinking about generation and the
   shape of the graph.

`KocikDisk` stores exact `Fraction` values and answers geometry questions:

```ts
import { KocikDisk } from 'apollonian-disks';

const a = new KocikDisk({ xDot: -1, yDot: 0, beta: 2 });
const b = new KocikDisk({ xDot: 1, yDot: 0, beta: 2 });

console.log(a.isTangentTo(b));
console.log(a.pointOfTangencyWith(b));
```

A disk can also be made from an ordinary center and radius, and read back the
same way:

```ts
const disk = KocikDisk.fromEuclidean({ x: 3, y: 4, r: 2 });

disk.x.toFraction(); // '3'
disk.r.toFraction(); // '2'
```

`ApollonianPacking` stores a plain record for each disk instead of a
`KocikDisk`. Its coordinates are exact rational strings, written as an integer
or as numerator/denominator:

```ts
packing.disks[0];                  // { xDot: '0', yDot: '0', beta: '-1' }
new KocikDisk(packing.disks[0]);   // back to an exact disk
packing.kocikDisks;                // every record as a KocikDisk
```

Strings are used because they are exact at any size and pass through
`JSON.stringify` and `postMessage` unchanged, which numbers and `Fraction`
objects do not. `parseRational` and `formatRational` convert between these
strings and `Fraction`.

**A packing cannot be edited by hand.** There is no method to add, remove or
change a single disk, because the result would no longer be an Apollonian
packing. A packing changes only by generation and by maps of the whole plane
(`translate`, `dilate`, `invert`). The records it hands out (`disks`, `edges`,
`pendingFaces`, `processedFaces`) are frozen, so writing to one throws a
`TypeError`. The arrays themselves are copies and can be sorted or filtered
freely.

## Terms

`beta`
: Signed curvature. For ordinary disks, `beta = 1 / r`. A negative value
means the disk is the region outside its circle, which is how the outer disk
around a packing is written.

`xDot`, `yDot`
: Scaled center coordinates. For ordinary disks, `xDot = x / r` and
`yDot = y / r`.

`gamma`
: The fourth Kocik coordinate, `(xDot^2 + yDot^2 - 1) / beta`. It is computed,
not stored.

`KocikDisk`
: The exact mathematical disk object used for geometry operations.

`PackingDisk`
: The plain record a packing stores for each disk.

`face`
: A triple of disk indexes. A pending face is a triangle of mutually tangent
disks that may generate a new disk.

`edge`
: A pair of disk indexes that are tangent.

`depth`
: A generation counter. Seed disks are depth 0; a generated disk is one deeper
than the deepest of the three disks it came from.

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
Euclidean radius it marks a half-plane. Points and half-planes are
experimental; see [Stable And Experimental](../README.md#stable-and-experimental).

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

## Generating A Packing

```ts
import { ApollonianPacking } from 'apollonian-disks';

const seed = [
  { xDot: 0, yDot: 0, beta: -1 },
  { xDot: -1, yDot: 0, beta: 2 },
  { xDot: 1, yDot: 0, beta: 2 },
  { xDot: 0, yDot: 2, beta: 3 },
];

const packing = new ApollonianPacking(seed, { maxDepth: 3 });
packing.generate();

console.log(packing.numDisks); // 56
console.log(packing.edges);    // pairs of indexes of tangent disks
```

What happens:

1. Start with at least three seed disks.
2. The packing finds the tangent pairs among them (edges).
3. It finds the triples of mutually tangent disks (faces).
4. Each pending face is completed with the Descartes theorem, giving the
   disks tangent to all three.
5. A new disk is skipped if it is already in the packing, and set aside if it
   is beyond the limit.
6. Otherwise it is added, with its three edges and three new pending faces.

**Seeds.** Seed disks must be finite, must not overlap (they may touch or be
apart), and each must belong to at least one set of three mutually tangent
seed disks. A seed with a stray or overlapping disk throws, naming the disks.

**Limits.** Generation needs a limit: `maxDepth` or `maxCurvature`, given in
the constructor or in the call. A packing has one kind of limit; mixing the
two throws.

**Methods.**

- `generate()` processes faces until none are pending under the limit
- `generateBatch({ faceLimit })` processes a bounded number of faces
- `has(disk)` says whether a disk with exactly those coordinates is in the
  packing
- `proposeDisksForFace(face)` returns the candidates for one face without
  changing the packing
- `translate(dx, dy)`, `dilate(factor, center?)` and `invert(circle)` map the
  whole packing in place
- `toJSON()` and `ApollonianPacking.fromJSON(value)` save and restore
- `takeWorkerJob`, `mergeWorkerResult` and `requeueWorkerJob` run the
  arithmetic elsewhere; see [Working With Jobs](#working-with-jobs)

**Batches.** A batch loop stops on `done`:

```ts
let stats;
do {
  stats = packing.generateBatch({ faceLimit: 100 });
} while (!stats.done);
```

`done` means nothing is pending or in flight under the current limit.

**Extending a finished packing.** A face whose next disk would be beyond the
limit is moved from `pendingFaces` to `deferredFaces` instead of being queued
again. Calling `generate` or `generateBatch` with a different value of the
same kind of limit puts the deferred faces back in the queue, so a finished
packing can be extended later and ends up the same as one generated to the
larger limit directly.

**Errors.** Invalid input is rejected before the packing changes: limits that
are not positive, seeds that are not a clean tangent configuration, worker
results that name faces which do not exist, and any step that would need an
irrational square root.

**Tracking.** `trackEdges` (on by default) records tangencies.
`trackProcessedFaces` (off by default) records one `[i, j, k, child]` entry
per generated disk; a face can appear twice, once for each of its two
completions.

## Time And Memory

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

The last row was measured with `trackEdges: false`, which uses about 40% less
memory. A `translate`, `dilate` or `invert` of the whole packing costs about 4
microseconds per disk.

### The Disk Ceiling

Generation never takes a packing past `maxDisks` disks. The default is
`DEFAULT_MAX_DISKS` (200,000), about 200 MB and 20 seconds of work. Reaching
it throws, and the packing stays valid: the faces that were not processed are
still pending, so you can save it, or continue with a higher ceiling.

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

### Loading A Packing Larger Than The Ceiling

`fromJSON` refuses a saved packing with more disks than `maxDisks`. To load
part of it instead, pass `truncate: true`:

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

### Time

`generate()` runs to the end without a pause and cannot be cancelled. When
that matters, for example in a browser, call `generateBatch` in a loop instead
and stop calling it when you want to stop. A `faceLimit` of 1,000 is roughly
0.1 seconds of work per call.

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
and its limit, under `version: 1`. Coordinates must be rational strings;
numbers are rejected because a number that has been through JSON may already
be rounded.

`fromJSON` checks the structure (field types, exact coordinate strings, index
ranges, duplicates) and throws on anything malformed. By default it does not
re-verify the geometry: edges and faces are restored as written. For data from
a source you do not control, pass `{ verify: true }`:

```ts
ApollonianPacking.fromJSON(JSON.parse(saved), { verify: true });
```

This checks that every edge and every face is a tangency and that every
generated disk touches the face it came from, and throws otherwise. It does
not prove the packing is complete or that no two disks overlap. It took about
0.4 s for 13,124 disks, against 0.08 s without it.

## Resizing, Scaling And Moving

`resize` and `dilate` are different operations with different names.

`disk.resize(factor)` changes one disk. Its center stays put and its curvature
is multiplied by the factor, so `resize(2)` halves the radius. It does not
preserve tangency with other disks, and it takes positive factors only.

`disk.dilate(factor, center?)` is where a disk lands when the whole plane is
scaled about `center` (the origin by default): its center moves along the ray
from `center`, and its radius is multiplied by the factor.

`packing.dilate(factor, center?)` scales a whole packing by dilating every
disk, and `packing.translate(dx, dy)` moves every disk. Tangency is preserved,
so edges, faces, depths and indexes stay as they were.

```ts
const disk = KocikDisk.fromEuclidean({ x: 3, y: 4, r: 2 });

disk.resize(2);   // center (3, 4), radius 1
disk.dilate(2);   // center (6, 8), radius 4

packing.dilate(2);                          // about the origin
packing.dilate('5/2', { x: 1, y: '-1/3' }); // about another point
packing.translate('1/7', 2);                // moves every disk
```

Things to know about the packing-level maps:

- They change the packing in place, replacing records one at a time, so they
  do not build a second copy.
- They either apply to every disk or, if they throw, change nothing.
- The order does not matter: transforming the seed first, part-way through
  generation, or at the end gives the same packing.
- A `maxCurvature` limit is not rescaled. After scaling up, disks that were
  beyond the limit may now be within it, and the next `generate` call adds
  them.
- They throw while a worker job is in flight, because that job's result would
  be in the old coordinates.
- A negative `dilate` factor is a scaling combined with a half-turn about the
  center: `dilate(-1)` rotates everything by 180 degrees. Zero throws.
- Half-planes are not supported.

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
- **A point inverts to a point**, at distance r²/d on the same ray from the
  center. The center itself has no image and throws.
- **The circle must be a finite disk.** A half-plane or a point throws.

`packing.invert(circle)` inverts a whole packing in place. Edges, faces,
depths and indexes stay as they were, because inversion preserves tangency.
Inverting twice in the same circle restores the original records. A
`maxCurvature` limit is re-applied to the new curvatures on the next
`generate` call. If any disk of the packing passes through the circle's
center, it throws and changes nothing.

## Working With Jobs

`takeWorkerJob` and `mergeWorkerResult` split the arithmetic from the graph
update, so the arithmetic can run elsewhere, for example in a web worker. Jobs
and results are plain data that survive `postMessage` and JSON.

```ts
import { processPackingFaces } from 'apollonian-disks';

const job = packing.takeWorkerJob(100);        // faces are now "in flight"
const result = processPackingFaces(job);       // run this part in a worker
const stats = packing.mergeWorkerResult(result);
```

- Faces in a job are counted in `inFlightFaces`, and `done` stays false until
  every job has been merged or returned.
- A job is active from `takeWorkerJob` until every one of its faces has been
  merged or put back. A result may cover only some of a job's faces; the rest
  stay in flight.
- `requeueWorkerJob(job)` puts back whatever the job still holds and ends it.
  Use it for a job that failed or was cancelled.
- A result is refused unless its job is still active and every face in it is
  one that job still holds. So a result from another packing, from before a
  save was restored, written by hand, delivered twice, or for a job that was
  put back, throws and changes nothing.
- A packing cannot be translated, dilated or inverted while a job is active.
  Put the job back first; its result, computed in the old coordinates, is then
  refused if it arrives later.
- Results are trusted otherwise. `mergeWorkerResult` checks that every value is
  well formed, but does not re-check that a candidate is tangent to its face.
- Results from different jobs may arrive in any order.
- Saving a packing writes its in-flight faces as pending, so a restored
  packing computes them again.
- If the computation throws inside `generate` or `generateBatch`, the faces it
  was working on go back to the queue.
