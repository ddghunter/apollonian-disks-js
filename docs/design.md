# Design

How the library behaves, in more detail than the [guide](guide.md). Start with
the guide to learn how to use it.

## Goals

- Exact Kocik disks, Apollonian packing generation under a limit, transforms
  of a whole packing, saving to JSON, and a way to run the arithmetic in a
  worker.
- Every stored value is exact. An operation that cannot give an exact answer
  throws instead of approximating.
- One runtime dependency, `fraction.js`. CommonJS and ESM builds with type
  declarations, for Node 20 or newer.

Drawing, floating-point geometry and cancelling `generate()` partway are out
of scope.

## Layout

[Contributing](../CONTRIBUTING.md#repository-map) has the full map. The layers,
each using only the ones above it:

```
src/fraction.ts, src/utils/   exact values and input checks
src/disks/                    KocikDisk
src/math/                     Descartes completion, exact square roots
src/packing/worker.ts         the arithmetic for a job, on plain data
src/packing/store.ts          disks, edges and faces, without duplicates
src/packing/graph.ts          ApollonianPacking
```

## Exact values

A scalar input is a safe integer, a `Fraction` or a rational string. Any other
number is refused, except where infinity has a meaning:

- An infinite `beta`, or the string `"Infinity"`, marks a point.
- An infinite Euclidean radius marks a half-plane, oriented by its sign.

`parseRational(text)` accepts only `-?\d+(/\d+)?` with a nonzero denominator,
and refuses text longer than `MAX_RATIONAL_LENGTH` (1024) before converting
it. `formatRational(value)` writes lowest terms with the sign on the numerator
and no `/1`, and refuses output over the same limit.

`sqrtFraction` returns an exact root or throws. It has no floating-point
fallback, because the exact tangency test would reject an approximate root
later and drop geometry without an error.

## KocikDisk

Read-only fields: `xDot: Fraction`, `yDot: Fraction`, `beta: Fraction | null`
(null for a point), `orientation: 1 | -1`, `depth?: number`.

Construction: `new KocikDisk({ xDot, yDot, beta, orientation?, depth? })`.

- A nonzero beta fixes the orientation by its sign; a passed orientation that
  disagrees is an error.
- A zero beta (half-plane) requires an orientation of 1 or -1.
- A point has orientation 1.
- `depth` is a non-negative integer or absent.

Members:

- Factory: `KocikDisk.fromEuclidean({ x, y, r, depth? })`.
- Properties: `gamma`, `effectiveBeta`, `vectorBeta`, `x`, `y`, `r` (a
  `Fraction`, or ±Infinity for a half-plane), `isOuter`, `zDot`, `tDot`,
  `isPoint`, `isHalfPlane`, `isDisk`, `geometry`, `as3Vector`, `as4Vector`,
  `asSTVector`, `packingDiskKey`.
- Conversion: `toEuclideanDisk()`, `toPackingDisk(parentFace?)`, `toJSON()`,
  `KocikDisk.fromJSON(value)`.
- Operations: `add`, `sub`, `innerProduct`, `invert(circle)`,
  `dilate(factor, center?)`, `resize(factor)`, `translate(dx, dy)`.
- Relations: `isTangentTo`, `isPerpendicularTo`, `isDescartesConjugateOf`,
  `pointOfTangencyWith` (a `Point` or null).

The inner product decides how two disks meet: −1 tangent, 0 perpendicular, −7
for the two completions of one face.

The guide gives the rules for
[resizing, scaling and moving](guide.md#resizing-scaling-and-moving) and the
contract for [inversion](guide.md#inversion).

Points and half-planes are experimental:

- A half-plane stores `xDot` and `yDot` multiplied by its orientation, as
  `fromEuclidean` writes them. `x`, `y` and `translate` divide and multiply by
  the orientation, so translating by zero is the identity for either
  orientation.
- `invert` maps a point to a point, and throws when the image would be a
  half-plane.
- `dilate` moves a point and throws for a half-plane.
- `resize` returns a point or a half-plane unchanged.
- A point is tangent to a disk when it lies on the disk's circle.

`packingDiskKey` joins `xDot`, `yDot`, `beta` (or `point`) and the orientation
as exact strings. A packing finds duplicates by this key, which ignores depth.

## Descartes helpers

- `computeDescartesCandidates(disks)` takes three finite disk records and
  returns records of the disks tangent to all three, with depth one more than
  the deepest parent. Candidates come in a fixed order: beta `sum + 2·root`
  before `sum − 2·root`, and within each, center `sum + 2·root` before
  `sum − 2·root`. A candidate with zero beta is skipped. A value with no exact
  rational square root is an error.
- `isDescartesConfiguration(disks)` takes three or four disks and reports
  whether all pairs are tangent.

## ApollonianPacking

`new ApollonianPacking(initialDisks, options)`, with the options
`maxCurvature`, `maxDepth`, `maxDisks`, `trackEdges` (on by default) and
`trackProcessedFaces` (off by default).

`maxDepth` is a positive integer. `maxCurvature` is an exact value of at least
1, compared with the absolute curvature. `maxDisks` is a positive integer or
Infinity; `DEFAULT_MAX_DISKS` is 200,000.

Construction requires at least three seeds, at most one kind of limit, no more
seeds than `maxDisks`, only finite disks, no two seeds overlapping, at least
one mutually tangent triple, and every seed in some triple. Edges are found
over all pairs and pending faces over all triples, in ascending index order.

Read-only state: `disks` (frozen records), `kocikDisks`, `numDisks`, `edges`,
`pendingFaces`, `deferredFaces`, `inFlightFaces`, `processedFaces`,
`trackEdges`, `trackProcessedFaces`.

How each face is handled:

- A candidate already present is skipped.
- A candidate beyond the limit defers its face.
- A new disk is appended with edges to its three parents, a processed-face
  record if tracked, and three new pending faces.
- Reaching `maxDisks` throws after returning the unmerged faces to pending, so
  the packing stays valid and resumable.

`generate` works through the pending faces a batch at a time, breadth first.
`generateBatch` takes up to `faceLimit` faces from the front of the queue. A
call with a different limit returns deferred faces to pending first.

`dilate`, `invert` and `translate` compute every image once without storing
any, so a failure changes nothing, then again to replace the records one at a
time. That costs time, and avoids a second copy of the packing in memory.
`dilate` and `invert` forget the deferred limit; `translate` does not.

Faces are sorted index triples; edges are sorted pairs; both are stored in
insertion order without duplicates. The same seeds, limit and calls give the
same disks, edges and faces in the same order. Jobs are the exception: merging
their results in another order gives the same disks in another order.

## Worker jobs

The guide has the [contract for jobs](guide.md#working-with-jobs). Behind it:

- Jobs and results hold rational strings and numbers only, so they survive
  `postMessage` and JSON. `processPackingFaces` needs nothing but the job.
- The packing records which faces each job owns. A face leaves its job when it
  is merged or put back, and the job ends with its last face. A late or
  repeated result then finds no job and is refused.
- `mergeWorkerResult` checks every face and value of a result before it merges
  any.
- Active jobs are not saved. `toJSON` writes their faces as pending.

## JSON format

The format has its own version number, currently 1, which does not follow the
version of this package.
[apollonian-disks-py](https://github.com/ddghunter/apollonian-disks-py) reads
and writes the same format, and that is the one thing the two libraries have
to agree on. A change that an existing reader could not load needs a new
version number.

A disk is an object with `xDot`, `yDot` and `beta` as rational strings (`beta`
is `"Infinity"` for a point), `orientation` only for a half-plane, and `depth`
only when set.

A packing is an object with:

- `version`: 1.
- `disks`: disk objects, each with `parentFace` as `"i:j:k"` when it was
  generated.
- `edges` and `processedFaces`: arrays of indexes, or null when not tracked.
- `pendingFaces` and `deferredFaces`: arrays of index triples.
- `deferredLimit`, `maxDepth`, `maxCurvature`: only when set.

`maxDisks` is not saved, because it describes the computer doing the work.

`fromJSON` checks field types, exact coordinates, index ranges, duplicates and
self-loops. It refuses a packing with more than `maxDisks` disks unless
`truncate` is set; then it loads the first disks and returns the faces of the
ones left out to pending. `verify` also checks that every edge and face is a
tangency and that every generated disk touches its parent face.

## Testing

Vitest, written test-first.

1. Behavior tests for disks, transforms, Descartes completion, packing
   construction, limits, jobs, validation and serialization.
2. Reference packings: three CSV files from an independent program, in
   [data/](../data/README.md), must equal the disks this library generates from
   the same seeds.
3. Package tests: the built files, and a packed copy installed in an empty
   folder, must load as CommonJS and ESM.
