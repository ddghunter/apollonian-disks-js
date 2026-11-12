# Changelog

Notable changes to this project, newest first. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow
[Semantic Versioning](https://semver.org/). Until 1.0, a minor version may
change names or behavior.

## 0.1.0 - Unreleased

The first release. It covers finite disks with exact rational coordinates;
points and half-planes are experimental.

### Added

- `KocikDisk`: an exact disk in Kocik's coordinates, with conversion to and
  from center and radius, tangency and Descartes checks, `translate`,
  `dilate`, `resize`, and inversion in a circle.
- `ApollonianPacking`: generation from three or more seed disks under a
  `maxDepth` or `maxCurvature` limit, all at once with `generate` or in
  bounded steps with `generateBatch`.
- Extending a finished packing by generating again under a larger limit.
- `translate`, `dilate` and `invert` for a whole packing, in place.
- Saving and restoring a packing as JSON with `toJSON` and `fromJSON`,
  including optional verification of the geometry and loading only the first
  disks of a large packing.
- A job interface (`takeWorkerJob`, `processPackingFaces`,
  `mergeWorkerResult`, `requeueWorkerJob`) for running the arithmetic in a
  worker.
- Exact inputs as safe integers, rational strings or `Fraction` values.
  Numbers that are not exact, such as `0.1`, are rejected.
- Two limits on growth: `MAX_RATIONAL_LENGTH` on the size of one exact value,
  and `maxDisks` on the number of disks in a packing.
- CommonJS and ESM builds with type declarations.
- A beginner guide, a usage guide and a conda environment file.

### Changed since the initial skeleton

- Inversion follows Chapter 8 of Kocik's text. It was incorrect for circles
  not centered at the origin.
- A point inverts to a point, at distance r²/d on the same ray from the
  center of inversion. The center itself has no image and throws.
- A half-plane reports `x` and `y` and translates correctly for either
  orientation, and `toEuclideanDisk` round-trips through `fromEuclidean`.
- `resize` returns a point or a half-plane unchanged.
- Disk records in a packing hold exact rational strings, not floating-point
  numbers, so a packing is exact at any depth and survives JSON unchanged.
- A step that would need an irrational square root throws a clear error
  instead of continuing.
- A packing can no longer be edited one disk at a time; it changes only by
  generation and by maps of the whole plane.
- `scale` is now `resize`, and the plane scaling that preserves tangency is
  `dilate`.
