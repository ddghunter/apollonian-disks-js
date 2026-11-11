// src/types.ts
import type { Fraction, RationalString } from './fraction';

export type BetaLike = Fraction | null;
export type Scalar = number | Fraction;
/** A Scalar, or an exact rational string such as "-7/3". */
export type ScalarInput = Scalar | RationalString;

// ------------------------------------------------------------------------
// GEOMETRY
// ------------------------------------------------------------------------
export interface Point {
  x: Fraction;
  y: Fraction;
}

/** What `KocikDisk.fromEuclidean` accepts: a EuclideanDisk, or one written with rational strings. */
export interface EuclideanDiskInput {
  x: ScalarInput;
  y: ScalarInput;
  /** Signed radius; see EuclideanDisk. */
  r: ScalarInput;
  depth?: number;
}

export interface EuclideanDisk {
  x: Scalar;
  y: Scalar;
  /**
   * Signed radius.
   * Positive values represent inner disks.
   * Negative values represent outer disks.
   * ±Infinity represents oriented half-planes.
   * Zero represents a point.
   */
  r: Scalar;
  depth?: number;
}

// ------------------------------------------------------------------------
// DISKS
// ------------------------------------------------------------------------
export interface KocikDiskData {
  xDot: ScalarInput;
  yDot: ScalarInput;
  /** "Infinity" (or the number) marks a point. */
  beta: ScalarInput;
  orientation?: 1 | -1;
  depth?: number;
}

export interface KocikDiskLike {
  innerProduct(other: KocikDiskLike): Fraction;
  isTangentTo(other: KocikDiskLike): boolean;
}

/**
 * The record a packing stores for each disk. Coordinates are exact rational
 * strings, so a record can be copied, sent to a worker or written as JSON
 * without losing precision. Use `new KocikDisk(record)` to compute with it.
 */
export interface PackingDisk {
  xDot: RationalString;
  yDot: RationalString;
  /** "Infinity" for a point. */
  beta: RationalString;
  depth?: number;
  orientation?: 1 | -1;
  parentFace?: string;
}

/**
 * What `JSON.stringify(kocikDisk)` writes and `KocikDisk.fromJSON` reads:
 * exact rational strings, with `orientation` present only for a half-plane.
 */
export type KocikDiskJSON = Omit<PackingDisk, 'parentFace'>;

// ------------------------------------------------------------------------
// PACKING
// ------------------------------------------------------------------------
// Readonly: stored tuples are frozen, because each is registered under a key
// derived from its contents.
export type PackingEdge = readonly [number, number];
export type PackingFace = readonly [number, number, number];
export type ProcessedPackingFace = readonly [number, number, number, number];
export type PackingFaceParents = [PackingDisk, PackingDisk, PackingDisk];

export interface PackingFaceJob {
  face: PackingFace;
  parents: PackingFaceParents;
}

export interface PackingFaceProposal {
  face: PackingFace;
  candidates: PackingDisk[];
}

export interface PackingWorkerJob {
  /** Issued by the packing; a result must carry it to be merged back. */
  jobId: string;
  faces: PackingFaceJob[];
}

export interface PackingWorkerResult {
  /** The `jobId` of the job this result was computed from. */
  jobId: string;
  proposals: PackingFaceProposal[];
}

export interface ApollonianPackingOptions {
  maxCurvature?: ScalarInput;
  maxDepth?: number;
  /**
   * The most disks generation may leave in the packing: a positive integer
   * or Infinity. Defaults to `DEFAULT_MAX_DISKS`. Not saved by `toJSON`.
   */
  maxDisks?: number;
  trackEdges?: boolean;
  trackProcessedFaces?: boolean;
}

/**
 * The saved state of a packing: what `ApollonianPacking.toJSON` writes and
 * `ApollonianPacking.fromJSON` reads. `edges` and `processedFaces` are null
 * when the packing was not tracking them.
 */
export interface ApollonianPackingJSON {
  version: 1;
  disks: PackingDisk[];
  edges: PackingEdge[] | null;
  pendingFaces: PackingFace[];
  /** Faces set aside because their next disk was beyond the limit. */
  deferredFaces: PackingFace[];
  /** The limit `deferredFaces` were measured against. */
  deferredLimit?: string;
  processedFaces: ProcessedPackingFace[] | null;
  maxDepth?: number;
  maxCurvature?: RationalString;
}

// ------------------------------------------------------------------------
// GENERATION
// ------------------------------------------------------------------------
export interface ApollonianGenerateOptions {
  maxCurvature?: ScalarInput;
  maxDepth?: number;
  /** Overrides the packing's `maxDisks` for this call. */
  maxDisks?: number;
}

export interface ApollonianGenerateBatchOptions extends ApollonianGenerateOptions {
  faceLimit?: number;
}

export interface ApollonianGenerationStats {
  processedFaces: number;
  proposedDisks: number;
  addedDisks: number;
  duplicateDisks: number;
  /** Faces this call set aside because their next disk was beyond the limit. */
  deferredFaces: number;
  /** Faces still waiting to be processed under the current limit. */
  pendingFaces: number;
  /** Faces handed out by `takeWorkerJob` and not yet merged or requeued. */
  inFlightFaces: number;
  madeProgress: boolean;
  /**
   * True when nothing is pending or in flight under the current limit.
   * Deferred faces may remain; generating with a different limit brings
   * them back.
   */
  done: boolean;
}
