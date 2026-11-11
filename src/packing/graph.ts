import { Fraction, formatRational } from '../fraction';

import { KocikDisk } from '../disks';
import {
  arePackingDisksTangent,
  isPackingDescartesConfiguration,
} from '../math';
import type {
  Scalar,
  ScalarInput,
  ApollonianGenerateBatchOptions,
  ApollonianGenerateOptions,
  ApollonianGenerationStats,
  ApollonianPackingJSON,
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
  canonicalFace,
  packingFaceKey,
} from './store';
import {
  processPackingFaces,
} from './worker';

interface GenerationLimits {
  maxDepth?: number;
  maxCurvature?: Fraction;
  maxDisks: number;
}

/**
 * The ceiling on disk count when a packing is not given one. A disk costs
 * roughly 1 KB of memory and 0.1 ms to generate, so this is about 200 MB and
 * 20 seconds.
 */
export const DEFAULT_MAX_DISKS = 200_000;

function assertMaxDisks(maxDisks: number): void {
  const isPositiveInteger = Number.isInteger(maxDisks) && maxDisks > 0;
  if (!isPositiveInteger && maxDisks !== Number.POSITIVE_INFINITY) {
    throw new Error('`maxDisks` must be a positive integer or Infinity.');
  }
}

function assertMaxDepth(maxDepth: number): void {
  if (!Number.isInteger(maxDepth) || maxDepth <= 0) {
    throw new Error('`maxDepth` must be a positive integer.');
  }
}

function resolveMaxCurvature(value: ScalarInput): Fraction {
  const message = '`maxCurvature` must be a finite integer, Fraction or rational string that is at least 1.';

  if (typeof value === 'number' && !Number.isFinite(value)) {
    throw new Error(message);
  }

  const maxCurvature = toFraction(value);
  if (maxCurvature.compare(1) < 0) {
    throw new Error(message);
  }

  return maxCurvature;
}

function assertFaceLimit(faceLimit: number): void {
  const isPositiveInteger = Number.isInteger(faceLimit) && faceLimit > 0;
  if (!isPositiveInteger && faceLimit !== Number.POSITIVE_INFINITY) {
    throw new Error('`faceLimit` must be a positive integer or Infinity.');
  }
}

export class ApollonianPacking {
  // Set only while fromJSON builds an instance, to skip the seed scan.
  static #restoring = false;

  readonly #diskStore: PackingDiskStore;
  readonly #edgeStore: PackingEdgeStore | null;
  readonly #pendingFaceStore: PendingFaceStore;
  readonly #processedFaceStore: ProcessedFaceStore | null;
  /**
   * Faces whose next disk is beyond the limit in force when they were
   * processed. They are set aside rather than requeued, so generation under
   * a fixed limit finishes; a call with a different limit brings them back.
   */
  readonly #deferredFaceStore: PendingFaceStore;

  // Faces handed out by `takeWorkerJob` and not yet merged or requeued.
  readonly #inFlight = new Map<string, PackingFace>();
  // Jobs handed out by `takeWorkerJob` that still own faces, with the keys
  // of the faces each one owns. A job leaves when its last face is merged or
  // put back, so a late or repeated result finds no job and is refused. Not
  // saved, so a restored packing refuses results from before the save.
  readonly #activeJobs = new Map<string, Set<string>>();
  // The limit the deferred faces were measured against.
  #deferredLimit?: string;
  #maxCurvature?: Fraction;
  #maxDepth?: number;
  readonly #maxDisks: number;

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

    if (options.maxDepth !== undefined) {
      assertMaxDepth(options.maxDepth);
    }

    if (options.maxCurvature !== undefined) {
      this.#maxCurvature = resolveMaxCurvature(options.maxCurvature);
    }
    this.#maxDepth = options.maxDepth;
    this.#maxDisks = options.maxDisks ?? DEFAULT_MAX_DISKS;
    assertMaxDisks(this.#maxDisks);
    if (initialDisks.length > this.#maxDisks) {
      throw new Error(
        `${initialDisks.length} seed disks is more than the limit of ${this.#maxDisks} disks (\`maxDisks\`).`,
      );
    }

    // Generation supports finite disks only, so reject other seeds here
    // rather than part-way through a later `generate()` call.
    initialDisks.forEach((disk, index) => {
      const geometry = new KocikDisk(disk).geometry;
      if (geometry !== 'disk') {
        throw new Error(`Seed disk ${index} is a ${geometry}; only finite disks are supported.`);
      }
    });

    this.#diskStore = new PackingDiskStore(initialDisks);
    this.#edgeStore = options.trackEdges ?? true ? new PackingEdgeStore() : null;
    this.#pendingFaceStore = new PendingFaceStore();
    this.#deferredFaceStore = new PendingFaceStore();
    this.#processedFaceStore = options.trackProcessedFaces ?? false ? new ProcessedFaceStore() : null;

    // fromJSON restores a saved graph and supplies edges and faces itself.
    if (!ApollonianPacking.#restoring) {
      this.#assertSeedsDoNotOverlap();
      this.#initializeGraph();

      if (this.#pendingFaceStore.length === 0) {
        throw new Error(
          'Seed disks contain no three mutually tangent disks, so nothing can be generated.',
        );
      }

      const inSomeFace = new Set(this.#pendingFaceStore.all.flat());
      for (let index = 0; index < this.numDisks; index++) {
        if (!inSomeFace.has(index)) {
          throw new Error(`Seed disk ${index} is not part of any three mutually tangent seed disks.`);
        }
      }
    }
  }

  get disks(): Readonly<PackingDisk>[] {
    return this.#diskStore.all;
  }

  get kocikDisks(): KocikDisk[] {
    return this.#diskStore.all.map((disk) => PackingDiskStore.toKocikDisk(disk));
  }

  get numDisks(): number {
    return this.#diskStore.length;
  }

  get edges(): PackingEdge[] {
    return this.#edgeStore?.all ?? [];
  }

  get pendingFaces(): PackingFace[] {
    return this.#pendingFaceStore.all;
  }

  get deferredFaces(): PackingFace[] {
    return this.#deferredFaceStore.all;
  }

  /** Faces handed out by `takeWorkerJob` and not yet merged or requeued. */
  get inFlightFaces(): PackingFace[] {
    return [...this.#inFlight.values()];
  }

  get processedFaces(): ProcessedPackingFace[] {
    return this.#processedFaceStore?.all ?? [];
  }

  get trackEdges(): boolean {
    return this.#edgeStore !== null;
  }

  get trackProcessedFaces(): boolean {
    return this.#processedFaceStore !== null;
  }

  /** Whether a disk with exactly these coordinates is in the packing. */
  has(disk: KocikDiskData | PackingDisk | KocikDisk): boolean {
    return this.#diskStore.has(disk);
  }

  #addEdge(i: number, j: number): void {
    // Checked even when edges are not tracked, so a bad index is never silent.
    this.#assertDiskIndex(i);
    this.#assertDiskIndex(j);

    if (!this.trackEdges || i === j) {
      return;
    }

    this.#edgeStore?.add(i, j);
  }

  #addPendingFace(i: number, j: number, k: number): void {
    this.#assertFace([i, j, k]);

    if (this.#processedFaceStore?.has(i, j, k)) {
      return;
    }

    this.#pendingFaceStore.add(i, j, k);
  }

  #addProcessedFace(i: number, j: number, k: number, child: number): void {
    this.#assertFace([i, j, k]);
    this.#assertDiskIndex(child);

    if (!this.trackProcessedFaces) {
      return;
    }

    this.#processedFaceStore?.add(i, j, k, child);
  }

  generate(options: ApollonianGenerateOptions = {}): void {
    const limits = this.#resolveGenerationLimits(options);
    this.#reviveDeferredFaces(limits);

    let batch = this.#pendingFaceStore.popBatch();

    // TODO: Consider using a priority queue to process faces in order of increasing curvature.
    // TODO: Save intermediate results in `pendingFaceStore` to allow resuming generation after interruption.
    while (batch.length > 0) {
      const nextFaces = new PendingFaceStore();
      let workerResult: PackingWorkerResult;
      try {
        workerResult = processPackingFaces(this.#issueJob(batch));
      } catch (error) {
        // Nothing from this batch was merged, so put it back.
        for (const face of batch) {
          this.#pendingFaceStore.add(...face);
        }
        throw error;
      }

      try {
        this.#mergeFaceProposals(workerResult.proposals, limits, nextFaces);
      } catch (error) {
        // The merge put back what it did not reach; keep the faces of the
        // disks it did add, so generation can continue from here.
        for (const face of nextFaces.all) {
          this.#pendingFaceStore.add(...face);
        }
        throw error;
      }

      batch = nextFaces.popBatch();
    }
  }

  generateBatch(options: ApollonianGenerateBatchOptions = {}): ApollonianGenerationStats {
    const limits = this.#resolveGenerationLimits(options);
    const faceLimit = options.faceLimit ?? Number.POSITIVE_INFINITY;
    assertFaceLimit(faceLimit);
    this.#reviveDeferredFaces(limits);
    const workerJob = this.takeWorkerJob(faceLimit);

    if (workerJob.faces.length === 0) {
      return this.#emptyGenerationStats();
    }

    let result: PackingWorkerResult;
    try {
      result = processPackingFaces(workerJob);
    } catch (error) {
      this.requeueWorkerJob(workerJob);
      throw error;
    }

    return this.#mergeFaceProposals(result.proposals, limits);
  }

  #createFaceJob(face: PackingFace): PackingFaceJob {
    const [i, j, k] = face;
    return {
      face,
      parents: [
        this.#diskStore.get(i),
        this.#diskStore.get(j),
        this.#diskStore.get(k),
      ],
    };
  }

  takeWorkerJob(faceLimit = Number.POSITIVE_INFINITY): PackingWorkerJob {
    assertFaceLimit(faceLimit);

    const faces = this.#pendingFaceStore.takeBatch(faceLimit);
    const job = this.#issueJob(faces);
    for (const face of faces) {
      this.#inFlight.set(packingFaceKey(face), face);
    }
    // A job with no faces is registered too, so its empty result merges
    // like any other and ends it.
    this.#activeJobs.set(job.jobId, new Set(faces.map(packingFaceKey)));

    return job;
  }

  /**
   * Scales the whole packing by `factor` about `center` (the origin by
   * default), in place. Every disk is replaced by its dilated image; edges,
   * faces, depths and indexes are unchanged, because a scaling of the plane
   * preserves tangency. Records are replaced one at a time, so this does not
   * build a second copy of the packing.
   *
   * A `maxCurvature` limit is not rescaled: it still means the same
   * curvature, so after scaling up, faces that were beyond it may now be
   * within it, and the next generation call looks at them again.
   *
   * Throws if a job from `takeWorkerJob` is still in flight, since its
   * result would be in the old coordinates.
   */
  dilate(factor: ScalarInput, center: { x: ScalarInput; y: ScalarInput } = { x: 0, y: 0 }): void {
    if (this.#inFlight.size > 0) {
      throw new Error(
        'Cannot dilate a packing while worker jobs are in flight; merge or requeue them first.',
      );
    }

    // Validate before touching the store, so a bad argument changes nothing.
    const exactFactor = toFraction(factor);
    const exactCenter = { x: toFraction(center.x), y: toFraction(center.y) };
    if (exactFactor.equals(0)) {
      throw new Error('Dilation factor must not be zero.');
    }

    this.#diskStore.transformAll((disk) => disk.dilate(exactFactor, exactCenter));

    // Deferred faces were judged at the old scale.
    this.#deferredLimit = undefined;
  }

  /**
   * Inverts the whole packing through `circle`, in place. Every disk is
   * replaced by its image; edges, faces, depths and indexes are unchanged,
   * because inversion preserves tangency. Curvatures change, so deferred
   * faces are looked at again on the next generation call.
   *
   * Throws, changing nothing, if `circle` is not a finite disk, if any disk
   * passes through its center (the image would be a half-plane), or while a
   * worker job is in flight.
   */
  invert(circle: KocikDiskData | KocikDisk): void {
    if (this.#inFlight.size > 0) {
      throw new Error(
        'Cannot invert a packing while worker jobs are in flight; merge or requeue them first.',
      );
    }

    const inversionCircle = PackingDiskStore.toKocikDisk(circle);
    this.#diskStore.transformAll((disk) => disk.invert(inversionCircle));
    this.#deferredLimit = undefined;
  }

  /**
   * Moves the whole packing by (dx, dy), in place. Curvatures do not change,
   * so deferred faces stay deferred. Throws while a worker job is in flight.
   */
  translate(dx: ScalarInput, dy: ScalarInput): void {
    if (this.#inFlight.size > 0) {
      throw new Error(
        'Cannot translate a packing while worker jobs are in flight; merge or requeue them first.',
      );
    }

    const offsetX = toFraction(dx);
    const offsetY = toFraction(dy);
    this.#diskStore.transformAll((disk) => disk.translate(offsetX, offsetY));
  }

  /**
   * Puts a job's faces back in the queue, for a job that failed, was
   * cancelled or will never be merged, and ends the job: a result that
   * arrives for it later is refused. Only the job's id is used; the faces
   * put back are the ones this packing recorded for it and has not merged.
   * A job that is already finished or was already put back is ignored.
   * Returns how many faces went back.
   */
  requeueWorkerJob(job: PackingWorkerJob): number {
    const owned = this.#activeJobs.get(job.jobId);
    if (owned === undefined) {
      return 0;
    }

    for (const key of owned) {
      const face = this.#inFlight.get(key)!;
      this.#inFlight.delete(key);
      this.#pendingFaceStore.add(...face);
    }
    this.#activeJobs.delete(job.jobId);

    return owned.size;
  }

  /**
   * Merges computed candidates into the graph. Results are trusted: each
   * face must name three existing disks, but a candidate is not re-checked
   * for tangency to them. Only pass results produced by
   * `processPackingFaces` from a job this packing handed out.
   *
   * A result is refused unless its job is still active and every face in it
   * is one that job still owns. That rules out results from another packing,
   * a result delivered twice, and a result for a job that was put back. A
   * packing cannot be transformed while a job is active, so it also rules
   * out results computed in coordinates the packing no longer has. A result
   * may cover only some of a job's faces; the rest stay in flight.
   */
  mergeWorkerResult(
    result: PackingWorkerResult,
    options: ApollonianGenerateOptions = {},
  ): ApollonianGenerationStats {
    const limits = this.#resolveGenerationLimits(options);

    const owned = this.#activeJobs.get(result.jobId);
    if (owned === undefined) {
      throw new Error(
        'Worker result does not come from an active job of this packing. A result is refused if it is from '
        + 'another packing, from before a save was restored, or for a job that was already merged or put back.',
      );
    }

    // Check every face before merging anything, so a bad result cannot
    // leave the graph partly updated.
    // Candidates are parsed here for the same reason: a malformed or
    // oversized value is refused before anything is merged.
    const merging = new Set<string>();
    for (const { face, candidates } of result.proposals) {
      this.#assertFace(face);
      const key = packingFaceKey(canonicalFace(face[0], face[1], face[2]));
      if (!owned.has(key) || merging.has(key)) {
        throw new Error(`Worker result face [${String(face)}] is not an unmerged face of its job.`);
      }
      merging.add(key);
      candidates.forEach(PackingDiskStore.toKocikDisk);
    }

    // From here every face of the result leaves the job: it is merged, or
    // put back in the queue if the disk ceiling stops the merge.
    for (const key of merging) {
      owned.delete(key);
    }
    if (owned.size === 0) {
      this.#activeJobs.delete(result.jobId);
    }

    this.#reviveDeferredFaces(limits);
    return this.#mergeFaceProposals(result.proposals, limits);
  }

  proposeDisksForFace(face: PackingFace): PackingDisk[] {
    const result = processPackingFaces(this.#issueJob([face]));
    return result.proposals[0].candidates;
  }

  toJSON(): ApollonianPackingJSON {
    /**
     * The whole state of this packing as plain JSON-safe data: disks, edges,
     * pending, deferred and processed faces, and the configured limit. Faces handed
     * out by `takeWorkerJob` and not yet merged are saved as pending, so a
     * restored packing computes them again.
     */
    const state: ApollonianPackingJSON = {
      version: 1,
      disks: this.disks.map((disk) => ({ ...disk })),
      edges: this.#edgeStore ? this.edges.map((edge) => [...edge] as const) : null,
      // In-flight faces are saved as pending: their results have not been
      // merged, and redoing a face is harmless.
      pendingFaces: [...this.pendingFaces, ...this.inFlightFaces].map((face) => [...face] as const),
      deferredFaces: this.deferredFaces.map((face) => [...face] as const),
      processedFaces: this.#processedFaceStore
        ? this.processedFaces.map((face) => [...face] as const)
        : null,
    };

    if (this.#deferredLimit !== undefined) {
      state.deferredLimit = this.#deferredLimit;
    }
    if (this.#maxDepth !== undefined) {
      state.maxDepth = this.#maxDepth;
    }
    if (this.#maxCurvature !== undefined) {
      state.maxCurvature = formatRational(this.#maxCurvature);
    }

    return state;
  }

  static fromJSON(
    value: unknown,
    options: { verify?: boolean; maxDisks?: number; truncate?: boolean } = {},
  ): ApollonianPacking {
    /**
     * Rebuilds a packing from parsed `toJSON` output so generation can carry
     * on where it stopped. The structure is checked (field types, exact
     * coordinates, index ranges, duplicates); the geometry is trusted, so
     * edges and faces are restored as written and not recomputed.
     *
     * Pass `{ verify: true }` for data from a source you do not control. It
     * checks that every edge and face is a tangency and that every generated
     * disk touches the face it came from, and throws otherwise. It does not
     * prove the packing is complete or free of overlaps.
     *
     * `maxDisks` is not part of the saved state, because it describes the
     * machine doing the work, not the packing. Pass it here to set it. A
     * saved packing with more disks than that is refused, unless
     * `truncate: true` is passed: then only the first `maxDisks` disks are
     * loaded. Disks are saved in the order they were generated, so those are
     * the earliest ones, and the faces of the disks left out go back to
     * pending, so the result is a valid packing that can be generated
     * further. The caller has already parsed the whole file by this point;
     * truncating saves the memory of the packing, not of the parse.
     */
    if (typeof value !== 'object' || value === null || Array.isArray(value)) {
      throw new Error('A serialized ApollonianPacking must be an object.');
    }

    const state = value as Record<string, unknown>;
    if (state.version !== 1) {
      throw new Error(`Unsupported ApollonianPacking format version: ${String(state.version)}.`);
    }

    const list = (name: string, nullable = false): unknown[] | null => {
      const field = state[name];
      if (nullable && field === null) {
        return null;
      }
      if (!Array.isArray(field)) {
        throw new Error(
          `Serialized ApollonianPacking field \`${name}\` must be an array${nullable ? ' or null' : ''}.`,
        );
      }
      return field;
    };

    const maxDisks = options.maxDisks ?? DEFAULT_MAX_DISKS;
    assertMaxDisks(maxDisks);

    let savedDisks = list('disks')!;
    let edges = list('edges', true);
    let pendingFaces = list('pendingFaces')!;
    let deferredFaces = list('deferredFaces')!;
    let processedFaces = list('processedFaces', true);

    if (savedDisks.length > maxDisks) {
      if (!options.truncate) {
        throw new Error(
          `The saved packing has ${savedDisks.length} disks, more than the limit of ${maxDisks} (\`maxDisks\`). `
          + 'Pass a higher `maxDisks`, or `truncate: true` to load only the first disks.',
        );
      }

      // Records that name a disk being left out are dropped. Anything
      // malformed is kept, so the checks below still reject it.
      const kept = (entry: unknown) =>
        !Array.isArray(entry) || entry.every((item) => typeof item !== 'number' || item < maxDisks);
      const faceKey = (entry: unknown) =>
        (Array.isArray(entry) && entry.length === 3 ? packingFaceKey(canonicalFace(entry[0], entry[1], entry[2])) : '');

      edges = edges?.filter(kept) ?? null;
      processedFaces = processedFaces?.filter(kept) ?? null;
      pendingFaces = pendingFaces.filter(kept);
      deferredFaces = deferredFaces.filter(kept);

      // The face that produced a left-out disk has work to do again. It may
      // also be deferred, when its other disk was beyond the limit; it is
      // then pending instead, and processing it defers it once more.
      const pendingKeys = new Set(pendingFaces.map(faceKey));
      const reopened = new Set<string>();
      savedDisks.slice(maxDisks).forEach((entry, offset) => {
        const index = maxDisks + offset;
        const parentFace = (entry as Record<string, unknown> | null)?.parentFace;
        if (parentFace === undefined) {
          throw new Error(
            `Cannot load only the first ${maxDisks} disks: disk ${index} is a seed disk, and seed disks cannot be left out.`,
          );
        }
        const face = typeof parentFace === 'string' ? parentFace.split(':').map(Number) : [];
        if (face.length !== 3 || !face.every((item) => Number.isInteger(item) && item >= 0)) {
          throw new Error(`Serialized disk ${index} has a \`parentFace\` that is not a valid face.`);
        }
        const key = faceKey(face);
        if (face.every((item) => item < maxDisks) && !pendingKeys.has(key)) {
          pendingKeys.add(key);
          reopened.add(key);
          pendingFaces.push(face);
        }
      });
      deferredFaces = deferredFaces.filter((entry) => !reopened.has(faceKey(entry)));
      savedDisks = savedDisks.slice(0, maxDisks);
    }

    const disks = savedDisks.map((entry, index) => {
      const record: PackingDisk = KocikDisk.fromJSON(entry).toPackingDisk();
      const { parentFace } = entry as Record<string, unknown>;
      if (parentFace !== undefined) {
        if (typeof parentFace !== 'string') {
          throw new Error(`Serialized disk ${index} has a \`parentFace\` that is not a string.`);
        }
        record.parentFace = parentFace;
      }
      return record;
    });

    if (state.maxCurvature !== undefined && typeof state.maxCurvature !== 'string') {
      throw new Error('Serialized ApollonianPacking field `maxCurvature` must be a rational string.');
    }
    if (state.deferredLimit !== undefined && typeof state.deferredLimit !== 'string') {
      throw new Error('Serialized ApollonianPacking field `deferredLimit` must be a string.');
    }
    if (state.maxDepth !== undefined && typeof state.maxDepth !== 'number') {
      throw new Error('Serialized ApollonianPacking field `maxDepth` must be a number.');
    }

    let packing: ApollonianPacking;
    ApollonianPacking.#restoring = true;
    try {
      packing = new ApollonianPacking(disks, {
        maxDepth: state.maxDepth,
        maxCurvature: state.maxCurvature === undefined ? undefined : toFraction(state.maxCurvature),
        trackEdges: edges !== null,
        trackProcessedFaces: processedFaces !== null,
        maxDisks,
      });
    } finally {
      ApollonianPacking.#restoring = false;
    }

    const indexes = (entry: unknown, length: number, what: string): number[] => {
      const isIndex = (item: unknown) =>
        typeof item === 'number' && Number.isInteger(item) && item >= 0 && item < packing.numDisks;
      if (!Array.isArray(entry) || entry.length !== length || !entry.every(isIndex)) {
        throw new Error(
          `Serialized ${what} [${String(entry)}] must be ${length} disk indexes below ${packing.numDisks}.`,
        );
      }
      return entry as number[];
    };

    for (const entry of edges ?? []) {
      const [i, j] = indexes(entry, 2, 'edge');
      if (!packing.#edgeStore!.add(i, j)) {
        throw new Error(`Serialized edge [${i},${j}] is a self-loop or a duplicate.`);
      }
    }

    for (const entry of pendingFaces) {
      const face = indexes(entry, 3, 'pending face');
      packing.#assertFace(face);
      if (!packing.#pendingFaceStore.add(face[0], face[1], face[2])) {
        throw new Error(`Serialized pending face [${String(face)}] is a duplicate.`);
      }
    }

    for (const entry of deferredFaces) {
      const face = indexes(entry, 3, 'deferred face');
      packing.#assertFace(face);
      if (packing.#pendingFaceStore.has(face[0], face[1], face[2])
        || !packing.#deferredFaceStore.add(face[0], face[1], face[2])) {
        throw new Error(`Serialized deferred face [${String(face)}] is a duplicate.`);
      }
    }
    packing.#deferredLimit = state.deferredLimit;

    for (const entry of processedFaces ?? []) {
      const [i, j, k, child] = indexes(entry, 4, 'processed face');
      packing.#assertFace([i, j, k]);
      if (!packing.#processedFaceStore!.add(i, j, k, child)) {
        throw new Error(`Serialized processed face [${String(entry)}] is a duplicate.`);
      }
    }

    if (options.verify) {
      packing.#verifyGeometry();
    }

    return packing;
  }

  // Two seed disks may touch or be apart, but not share interior. For
  // oriented disks that is an inner product of at most -1 (the tangency
  // value); two outer disks always share the region far from both.
  #assertSeedsDoNotOverlap(): void {
    const seeds = this.kocikDisks;

    for (let i = 0; i < seeds.length; i++) {
      for (let j = i + 1; j < seeds.length; j++) {
        const bothOuter = seeds[i].isOuter && seeds[j].isOuter;
        if (bothOuter || seeds[i].innerProduct(seeds[j]).compare(-1) > 0) {
          throw new Error(`Seed disks ${i} and ${j} overlap.`);
        }
      }
    }
  }

  // Checks restored geometry: every edge and face is a tangency, and every
  // generated disk touches the face it came from. It does not prove the
  // packing is complete or that no two disks overlap.
  #verifyGeometry(): void {
    const tangent = (i: number, j: number) =>
      arePackingDisksTangent(this.#diskStore.get(i), this.#diskStore.get(j));
    const isFace = ([i, j, k]: readonly number[]) => tangent(i, j) && tangent(i, k) && tangent(j, k);

    for (const [i, j] of this.edges) {
      if (!tangent(i, j)) {
        throw new Error(`Serialized edge [${i},${j}] joins disks that are not tangent.`);
      }
    }

    for (const [what, faces] of [['pending', this.pendingFaces], ['deferred', this.deferredFaces]] as const) {
      for (const face of faces) {
        if (!isFace(face)) {
          throw new Error(`Serialized ${what} face [${String(face)}] is not three mutually tangent disks.`);
        }
      }
    }

    for (const [i, j, k, child] of this.processedFaces) {
      if (!isFace([i, j, k])) {
        throw new Error(`Serialized processed face [${i},${j},${k}] is not three mutually tangent disks.`);
      }
      if (![i, j, k].every((parent) => tangent(parent, child))) {
        throw new Error(`Serialized processed face [${i},${j},${k}]: disk ${child} is not tangent to its face.`);
      }
    }

    this.disks.forEach(({ parentFace }, index) => {
      if (parentFace === undefined) {
        return;
      }
      const face = parentFace.split(':').map(Number);
      try {
        this.#assertFace(face);
      } catch {
        throw new Error(`Serialized disk ${index} has a \`parentFace\` that is not a valid face.`);
      }
      if (face.includes(index) || !face.every((parent) => tangent(parent, index))) {
        throw new Error(`Serialized disk ${index} is not tangent to its parent face ${parentFace}.`);
      }
    });
  }

  #initializeGraph(): void {
    for (let i = 0; i < this.numDisks; i++) {
      for (let j = i + 1; j < this.numDisks; j++) {
        if (arePackingDisksTangent(this.#diskStore.get(i), this.#diskStore.get(j))) {
          this.#addEdge(i, j);
        }
      }
    }

    for (let i = 0; i < this.numDisks; i++) {
      for (let j = i + 1; j < this.numDisks; j++) {
        for (let k = j + 1; k < this.numDisks; k++) {
          const disks = [
            this.#diskStore.get(i),
            this.#diskStore.get(j),
            this.#diskStore.get(k),
          ];
          if (isPackingDescartesConfiguration(disks)) {
            this.#addPendingFace(i, j, k);
          }
        }
      }
    }
  }

  #exceedsLimits(
    disk: PackingDisk,
    maxDepth?: number,
    maxCurvature?: Fraction,
  ): boolean {
    if (maxDepth !== undefined && (disk.depth ?? 0) > maxDepth) {
      return true;
    }

    if (maxCurvature !== undefined && toFraction(disk.beta).abs().compare(maxCurvature) > 0) {
      return true;
    }

    return false;
  }

  #resolveGenerationLimits(options: ApollonianGenerateOptions): GenerationLimits {
    // A packing has one kind of limit, set by the constructor or by a call,
    // never both: a depth limit and a curvature limit are not combined.
    const callKinds = [
      options.maxCurvature !== undefined ? 'maxCurvature' : undefined,
      options.maxDepth !== undefined ? 'maxDepth' : undefined,
    ].filter(Boolean);
    const packingKind = this.#maxCurvature !== undefined ? 'maxCurvature'
      : this.#maxDepth !== undefined ? 'maxDepth'
        : undefined;
    if (callKinds.length > 1 || (packingKind !== undefined && callKinds.some((kind) => kind !== packingKind))) {
      throw new Error('Only one of `maxCurvature` or `maxDepth` may be specified.');
    }

    const maxDepth = options.maxDepth ?? this.#maxDepth;
    const maxCurvature = options.maxCurvature !== undefined
      ? resolveMaxCurvature(options.maxCurvature)
      : this.#maxCurvature;

    if (maxDepth === undefined && maxCurvature === undefined) {
      throw new Error('Generation requires either `maxDepth` or `maxCurvature`.');
    }

    if (maxDepth !== undefined) {
      assertMaxDepth(maxDepth);
    }

    const maxDisks = options.maxDisks ?? this.#maxDisks;
    assertMaxDisks(maxDisks);

    return { maxDepth, maxCurvature, maxDisks };
  }

  // Deferred faces were judged against one limit. Under a different limit
  // they may now be within range, so they go back in the queue.
  #reviveDeferredFaces(limits: GenerationLimits): void {
    const limit = limits.maxDepth !== undefined
      ? `maxDepth:${limits.maxDepth}`
      : `maxCurvature:${formatRational(limits.maxCurvature!)}`;

    if (limit !== this.#deferredLimit) {
      for (const face of this.#deferredFaceStore.popBatch()) {
        this.#pendingFaceStore.add(...face);
      }
    }

    this.#deferredLimit = limit;
  }

  #issueJob(faces: PackingFace[]): PackingWorkerJob {
    return {
      jobId: globalThis.crypto.randomUUID(),
      faces: faces.map((face) => this.#createFaceJob(face)),
    };
  }

  #assertDiskIndex(index: number): void {
    if (!Number.isInteger(index) || index < 0 || index >= this.numDisks) {
      throw new Error(`${String(index)} is not a valid disk index: expected an integer below ${this.numDisks}.`);
    }
  }

  #assertFace(face: readonly number[]): void {
    const isIndex = (value: number) =>
      Number.isInteger(value) && value >= 0 && value < this.numDisks;

    if (
      !Array.isArray(face)
      || face.length !== 3
      || !face.every(isIndex)
      || new Set(face).size !== 3
    ) {
      throw new Error(
        `[${String(face)}] is not a valid face: expected three distinct disk indexes below ${this.numDisks}.`,
      );
    }
  }

  #mergeFaceProposals(
    proposals: PackingFaceProposal[],
    limits: GenerationLimits,
    nextFaces: PendingFaceStore = this.#pendingFaceStore,
  ): ApollonianGenerationStats {
    let proposedDisks = 0;
    let addedDisks = 0;
    let duplicateDisks = 0;
    let deferredFaces = 0;

    for (const [position, { face, candidates }] of proposals.entries()) {
      proposedDisks += candidates.length;
      this.#inFlight.delete(packingFaceKey(canonicalFace(face[0], face[1], face[2])));

      for (const candidate of candidates) {
        if (this.#diskStore.has(candidate)) {
          duplicateDisks++;
          continue;
        }

        if (this.#exceedsLimits(candidate, limits.maxDepth, limits.maxCurvature)) {
          if (this.#deferredFaceStore.add(...face)) {
            deferredFaces++;
          }
          continue;
        }

        if (this.#diskStore.length >= limits.maxDisks) {
          // Put this face and every face after it back in the queue, so the
          // packing is valid and nothing is lost. Redoing this face is
          // harmless: a disk it already added is then a duplicate.
          for (const { face: unmerged } of proposals.slice(position)) {
            this.#inFlight.delete(packingFaceKey(canonicalFace(unmerged[0], unmerged[1], unmerged[2])));
            this.#pendingFaceStore.add(...unmerged);
          }
          throw new Error(
            `Generation stopped at the limit of ${limits.maxDisks} disks (\`maxDisks\`). `
            + 'The packing is valid and the remaining faces are still pending; '
            + 'pass a higher `maxDisks` to continue.',
          );
        }

        const parentFaceKey = packingFaceKey(face);
        const newIndex = this.#diskStore.append(candidate, parentFaceKey);
        const [i, j, k] = face;

        this.#addEdge(newIndex, i);
        this.#addEdge(newIndex, j);
        this.#addEdge(newIndex, k);
        this.#addProcessedFace(i, j, k, newIndex);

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
      pendingFaces: this.#pendingFaceStore.length,
      madeProgress: addedDisks > 0,
      inFlightFaces: this.#inFlight.size,
      done: this.#pendingFaceStore.length === 0 && this.#inFlight.size === 0,
    };
  }

  #emptyGenerationStats(): ApollonianGenerationStats {
    return {
      processedFaces: 0,
      proposedDisks: 0,
      addedDisks: 0,
      duplicateDisks: 0,
      deferredFaces: 0,
      pendingFaces: this.#pendingFaceStore.length,
      madeProgress: false,
      inFlightFaces: this.#inFlight.size,
      done: this.#pendingFaceStore.length === 0 && this.#inFlight.size === 0,
    };
  }

}
