// src/types.ts
import type { Fraction } from 'fraction.js';

export type BetaLike = Fraction | null;
export type Scalar = number | Fraction;

// ------------------------------------------------------------------------
// GEOMETRY
// ------------------------------------------------------------------------
export interface Point {
  x: Fraction
  y: Fraction
};

export interface EuclideanDisk {
  x: Scalar
  y: Scalar
  /**
   * Signed radius.
   * Positive values represent inner disks.
   * Negative values represent outer disks.
   * ±Infinity represents oriented half-planes.
   * Zero represents a point.
   */
  r: Scalar
  depth?: number
}


// ------------------------------------------------------------------------
// DISKS
// ------------------------------------------------------------------------
export interface KocikDiskData {
  xDot: Scalar
  yDot: Scalar
  beta: Scalar
  orientation?: 1 | -1
  depth?: number
}

export interface KocikDiskLike {
  innerProduct(other: KocikDiskLike): Fraction;
  isTangentTo(other: KocikDiskLike): boolean;
}

export interface PackingDisk {
  xDot: number;
  yDot: number;
  beta: number;
  depth?: number;
  orientation?: 1 | -1;
  parentFace?: string;
}


// ------------------------------------------------------------------------
// PACKING
// ------------------------------------------------------------------------
export type PackingEdge = [number, number];
export type PackingFace = [number, number, number];
export type ProcessedPackingFace = [number, number, number, number];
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
  faces: PackingFaceJob[];
}

export interface PackingWorkerResult {
  proposals: PackingFaceProposal[];
}

export interface ApollonianPackingOptions {
  maxCurvature?: Scalar;
  maxDepth?: number;
  trackEdges?: boolean;
  trackProcessedFaces?: boolean;
  skipChecks?: boolean;
}


// ------------------------------------------------------------------------
// GENERATION
// ------------------------------------------------------------------------
export interface ApollonianGenerateOptions {
  maxCurvature?: Scalar;
  maxDepth?: number;
}

export interface ApollonianGenerateBatchOptions extends ApollonianGenerateOptions {
  faceLimit?: number;
}

export interface ApollonianGenerationStats {
  processedFaces: number;
  proposedDisks: number;
  addedDisks: number;
  duplicateDisks: number;
  deferredFaces: number;
  pendingFaces: number;
  madeProgress: boolean;
  done: boolean;
}
