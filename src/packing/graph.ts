import Fraction from 'fraction.js';

import type { KocikDisk } from '../disks';
import {
  arePackingDisksTangent,
  isPackingDescartesConfiguration,
} from '../math';
import type {
  ApollonianGenerateBatchOptions,
  ApollonianGenerateOptions,
  ApollonianGenerationStats,
  ApollonianPackingOptions,
  KocikDiskData,
  PackingDisk,
  PackingEdge,
  PackingFaceJob,
  PackingFaceProposal,
  PackingFace,
  PackingWorkerJob,
  PackingWorkerResult,
  ProcessedPackingFace,
} from '../types';
import { toFraction } from '../utils';
import {
  PackingDiskStore,
  PackingEdgeStore,
  PendingFaceStore,
  ProcessedFaceStore,
  packingFaceKey,
} from './store';
import {
  processPackingFaces,
} from './worker';

interface GenerationLimits {
  maxDepth?: number;
  maxCurvature?: Fraction;
}

export class ApollonianPacking {
  public readonly diskStore: PackingDiskStore;
  public readonly edgeStore: PackingEdgeStore | null;
  public readonly pendingFaceStore: PendingFaceStore;
  public readonly processedFaceStore: ProcessedFaceStore | null;

  private maxCurvature?: Fraction;
  private maxDepth?: number;

  constructor(
    initialDisks: KocikDiskData[],
    options: ApollonianPackingOptions = {},
  ) {
    if (initialDisks.length < 3) {
      throw new Error('At least 3 initial disks are required to form an Apollonian packing.');
    }

    if (options.maxCurvature !== undefined && options.maxDepth !== undefined) {
      throw new Error('Only one of `maxCurvature` or `maxDepth` may be specified.');
    }

    if (options.maxDepth !== undefined && options.maxDepth <= 0) {
      throw new Error('`maxDepth` must be positive.');
    }

    if (options.maxCurvature !== undefined) {
      const maxCurvature = toFraction(options.maxCurvature);
      if (maxCurvature.compare(1) < 0) {
        throw new Error('`maxCurvature` must be at least 1.');
      }
      this.maxCurvature = maxCurvature;
    }
    this.maxDepth = options.maxDepth;

    this.diskStore = new PackingDiskStore(initialDisks);
    this.edgeStore = options.trackEdges ?? true ? new PackingEdgeStore() : null;
    this.pendingFaceStore = new PendingFaceStore();
    this.processedFaceStore = options.trackProcessedFaces ?? false ? new ProcessedFaceStore() : null;

    if (!options.skipChecks) {
      this.initializeGraph();
    }
  }

  get store(): PackingDiskStore {
    return this.diskStore;
  }

  get disks(): PackingDisk[] {
    return this.diskStore.all;
  }

  get kocikDisks(): KocikDisk[] {
    return this.diskStore.all.map((disk) => PackingDiskStore.toKocikDisk(disk));
  }

  get numDisks(): number {
    return this.diskStore.length;
  }

  get edges(): PackingEdge[] {
    return this.edgeStore?.all ?? [];
  }

  get pendingFaces(): PackingFace[] {
    return this.pendingFaceStore.all;
  }

  get processedFaces(): ProcessedPackingFace[] {
    return this.processedFaceStore?.all ?? [];
  }

  get trackEdges(): boolean {
    return this.edgeStore !== null;
  }

  get trackProcessedFaces(): boolean {
    return this.processedFaceStore !== null;
  }

  addDisk(disk: KocikDiskData | PackingDisk, parentFace?: string): number {
    return this.diskStore.append(disk, parentFace);
  }

  addEdge(i: number, j: number): void {
    if (!this.trackEdges || i === j) {
      return;
    }

    this.edgeStore?.add(i, j);
  }

  addPendingFace(i: number, j: number, k: number): void {
    if (this.processedFaceStore?.has(i, j, k)) {
      return;
    }

    this.pendingFaceStore.add(i, j, k);
  }

  addProcessedFace(i: number, j: number, k: number, child: number): void {
    if (!this.trackProcessedFaces) {
      return;
    }

    this.processedFaceStore?.add(i, j, k, child);
  }

  generate(options: ApollonianGenerateOptions = {}): void {
    const limits = this.resolveGenerationLimits(options);

    let batch = this.pendingFaceStore.popBatch();

    // TODO: Consider using a priority queue to process faces in order of increasing curvature.
    // TODO: Save intermediate results in `pendingFaceStore` to allow resuming generation after interruption.
    while (batch.length > 0) {
      const nextFaces = new PendingFaceStore();
      const workerResult = processPackingFaces({
        faces: batch.map((face) => this.createFaceJob(face)),
      });

      this.mergeFaceProposals(workerResult.proposals, limits, nextFaces);

      batch = nextFaces.popBatch();
    }
  }

  generateBatch(options: ApollonianGenerateBatchOptions = {}): ApollonianGenerationStats {
    const limits = this.resolveGenerationLimits(options);
    const faceLimit = options.faceLimit ?? Number.POSITIVE_INFINITY;
    const workerJob = this.takeWorkerJob(faceLimit);

    if (workerJob.faces.length === 0) {
      return this.emptyGenerationStats();
    }

    return this.mergeFaceProposals(processPackingFaces(workerJob).proposals, limits);
  }

  createFaceJob(face: PackingFace): PackingFaceJob {
    const [i, j, k] = face;
    return {
      face,
      parents: [
        this.diskStore.get(i),
        this.diskStore.get(j),
        this.diskStore.get(k),
      ],
    };
  }

  takeWorkerJob(faceLimit = Number.POSITIVE_INFINITY): PackingWorkerJob {
    if (Number.isNaN(faceLimit) || faceLimit <= 0) {
      throw new Error('`faceLimit` must be positive.');
    }

    const faces = this.pendingFaceStore.takeBatch(faceLimit);
    return {
      faces: faces.map((face) => this.createFaceJob(face)),
    };
  }

  mergeWorkerResult(
    result: PackingWorkerResult,
    options: ApollonianGenerateOptions = {},
  ): ApollonianGenerationStats {
    return this.mergeFaceProposals(
      result.proposals,
      this.resolveGenerationLimits(options),
    );
  }

  proposeDisksForFace(face: PackingFace): PackingDisk[] {
    const result = processPackingFaces({ faces: [this.createFaceJob(face)] });
    return result.proposals[0].candidates;
  }

  private initializeGraph(): void {
    for (let i = 0; i < this.numDisks; i++) {
      for (let j = i + 1; j < this.numDisks; j++) {
        if (arePackingDisksTangent(this.diskStore.get(i), this.diskStore.get(j))) {
          this.addEdge(i, j);
        }
      }
    }

    for (let i = 0; i < this.numDisks; i++) {
      for (let j = i + 1; j < this.numDisks; j++) {
        for (let k = j + 1; k < this.numDisks; k++) {
          const disks = [
            this.diskStore.get(i),
            this.diskStore.get(j),
            this.diskStore.get(k),
          ];
          if (isPackingDescartesConfiguration(disks)) {
            this.addPendingFace(i, j, k);
          }
        }
      }
    }
  }

  private exceedsLimits(
    disk: PackingDisk,
    maxDepth?: number,
    maxCurvature?: Fraction,
  ): boolean {
    if (maxDepth !== undefined && (disk.depth ?? 0) > maxDepth) {
      return true;
    }

    if (maxCurvature !== undefined && Math.abs(disk.beta) > maxCurvature.valueOf()) {
      return true;
    }

    return false;
  }

  private resolveGenerationLimits(options: ApollonianGenerateOptions): GenerationLimits {
    if (options.maxCurvature !== undefined && options.maxDepth !== undefined) {
      throw new Error('Only one of `maxCurvature` or `maxDepth` may be specified.');
    }

    const maxDepth = options.maxDepth ?? this.maxDepth;
    const maxCurvature = options.maxCurvature !== undefined
      ? toFraction(options.maxCurvature)
      : this.maxCurvature;

    if (maxDepth === undefined && maxCurvature === undefined) {
      throw new Error('Generation requires either `maxDepth` or `maxCurvature`.');
    }

    if (maxDepth !== undefined && maxDepth <= 0) {
      throw new Error('`maxDepth` must be positive.');
    }

    return { maxDepth, maxCurvature };
  }

  private mergeFaceProposals(
    proposals: PackingFaceProposal[],
    limits: GenerationLimits,
    nextFaces: PendingFaceStore = this.pendingFaceStore,
  ): ApollonianGenerationStats {
    let proposedDisks = 0;
    let addedDisks = 0;
    let duplicateDisks = 0;
    let deferredFaces = 0;

    for (const { face, candidates } of proposals) {
      proposedDisks += candidates.length;

      for (const candidate of candidates) {
        if (this.diskStore.has(candidate)) {
          duplicateDisks++;
          continue;
        }

        if (this.exceedsLimits(candidate, limits.maxDepth, limits.maxCurvature)) {
          if (this.pendingFaceStore.add(...face)) {
            deferredFaces++;
          }
          continue;
        }

        const parentFaceKey = packingFaceKey(face);
        const newIndex = this.addDisk(candidate, parentFaceKey);
        const [i, j, k] = face;

        this.addEdge(newIndex, i);
        this.addEdge(newIndex, j);
        this.addEdge(newIndex, k);
        this.addProcessedFace(i, j, k, newIndex);

        nextFaces.add(newIndex, i, j);
        nextFaces.add(newIndex, i, k);
        nextFaces.add(newIndex, j, k);
        addedDisks++;
      }
    }

    return {
      processedFaces: proposals.length,
      proposedDisks,
      addedDisks,
      duplicateDisks,
      deferredFaces,
      pendingFaces: this.pendingFaceStore.length,
      madeProgress: addedDisks > 0,
      done: this.pendingFaceStore.length === 0,
    };
  }

  private emptyGenerationStats(): ApollonianGenerationStats {
    return {
      processedFaces: 0,
      proposedDisks: 0,
      addedDisks: 0,
      duplicateDisks: 0,
      deferredFaces: 0,
      pendingFaces: this.pendingFaceStore.length,
      madeProgress: false,
      done: this.pendingFaceStore.length === 0,
    };
  }

}
