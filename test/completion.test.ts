/**
 * `done` means nothing is left to process under the current limit. Expected counts are the closed forms 4 * 3^(n-1) (four seeds) and
 * 2 * 3^(n-1) (three seeds) new disks at depth n.
 */
import { describe, expect, it } from 'vitest';

import { ApollonianPacking, processPackingFaces } from '../src/packing';
import type { ApollonianGenerationStats, KocikDiskData } from '../src/types';
import { WINDOW_LEFT, WINDOW_MAIN, WINDOW_RIGHT, WINDOW_TOP } from './data';

const windowSeed: KocikDiskData[] = [WINDOW_MAIN, WINDOW_LEFT, WINDOW_RIGHT, WINDOW_TOP];
const threeSeed: KocikDiskData[] = [WINDOW_LEFT, WINDOW_RIGHT, WINDOW_TOP];
const windowTotals = [4, 8, 20, 56, 164, 488];
const threeTotals = [3, 5, 11, 29, 83, 245];

const sortedDisks = (packing: ApollonianPacking) =>
  packing.disks.map((disk) => [disk.xDot, disk.yDot, disk.beta, disk.depth]).sort();

// Runs batches until `done`, failing instead of looping if it never comes.
function runBatches(
  packing: ApollonianPacking,
  options: Parameters<ApollonianPacking['generateBatch']>[0] = {},
  maxCalls = 2000,
): { calls: number; last: ApollonianGenerationStats } {
  for (let calls = 1; calls <= maxCalls; calls++) {
    const last = packing.generateBatch(options);
    if (last.done) {
      return { calls, last };
    }
  }
  throw new Error(`Not done after ${maxCalls} batches.`);
}

describe('batch completion under a fixed limit', () => {
  it('reports done after one unbounded batch per depth level', () => {
    const packing = new ApollonianPacking(windowSeed, { maxDepth: 1 });

    const stats = packing.generateBatch();

    expect(packing.numDisks).toBe(8);
    expect(stats.done).toBe(false);
    expect(stats.pendingFaces).toBe(12);

    // The 12 faces around the new disks all lead to depth 2.
    const next = packing.generateBatch();

    expect(next).toMatchObject({ addedDisks: 0, deferredFaces: 12, pendingFaces: 0, done: true });
    expect(packing.deferredFaces).toHaveLength(12);
    expect(packing.numDisks).toBe(8);
  });

  it('stays done and does nothing on further calls', () => {
    const packing = new ApollonianPacking(windowSeed, { maxDepth: 2 });
    runBatches(packing);
    const before = JSON.stringify(packing);

    for (let i = 0; i < 5; i++) {
      expect(packing.generateBatch()).toMatchObject({
        processedFaces: 0,
        addedDisks: 0,
        madeProgress: false,
        done: true,
      });
    }
    expect(JSON.stringify(packing)).toBe(before);
  });

  it.each([1, 3, 7, 50])('terminates with faceLimit %i and matches generate()', (faceLimit) => {
    const whole = new ApollonianPacking(windowSeed, { maxDepth: 4 });
    whole.generate();

    const batched = new ApollonianPacking(windowSeed, { maxDepth: 4 });
    runBatches(batched, { faceLimit });

    expect(whole.numDisks).toBe(windowTotals[4]);
    expect(sortedDisks(batched)).toEqual(sortedDisks(whole));
    expect(batched.edges.length).toBe(whole.edges.length);
    expect(batched.pendingFaces).toHaveLength(0);
    expect([...batched.deferredFaces].sort()).toEqual([...whole.deferredFaces].sort());
  });

  it('terminates under a curvature limit and matches generate()', () => {
    const whole = new ApollonianPacking(windowSeed, { maxCurvature: 50 });
    whole.generate();

    const batched = new ApollonianPacking(windowSeed, { maxCurvature: 50 });
    runBatches(batched, { faceLimit: 5 });

    expect(sortedDisks(batched)).toEqual(sortedDisks(whole));
    expect(batched.disks.every((disk) => Math.abs(Number(disk.beta)) <= 50)).toBe(true);
  });

  it('leaves generate() with nothing pending and the frontier deferred', () => {
    const packing = new ApollonianPacking(windowSeed, { maxDepth: 3 });
    packing.generate();

    expect(packing.pendingFaces).toHaveLength(0);
    // Each of the 36 depth-3 disks has three faces leading to depth 4.
    expect(packing.deferredFaces).toHaveLength(108);
    expect(packing.generateBatch().done).toBe(true);
  });

  it('terminates through the worker interface', () => {
    const packing = new ApollonianPacking(threeSeed, { maxDepth: 3 });
    let stats: ApollonianGenerationStats | undefined;

    for (let i = 0; i < 500 && !stats?.done; i++) {
      stats = packing.mergeWorkerResult(processPackingFaces(packing.takeWorkerJob(4)));
    }

    expect(stats?.done).toBe(true);
    expect(packing.numDisks).toBe(threeTotals[3]);
  });
});

describe('changing the limit', () => {
  it.each([
    ['the window seed', windowSeed, windowTotals],
    ['a three-disk seed', threeSeed, threeTotals],
  ])('extends %s one depth at a time to the same packing as a direct run', (_label, seed, totals) => {
    const stepped = new ApollonianPacking(seed, { maxDepth: 1 });

    for (let depth = 1; depth <= 5; depth++) {
      stepped.generate({ maxDepth: depth });
      expect(stepped.numDisks).toBe(totals[depth]);
    }

    const direct = new ApollonianPacking(seed, { maxDepth: 5 });
    direct.generate();

    expect(sortedDisks(stepped)).toEqual(sortedDisks(direct));
    expect(stepped.edges.length).toBe(direct.edges.length);
  });

  it('extends a finished batch run when the depth is raised', () => {
    const packing = new ApollonianPacking(windowSeed, { maxDepth: 2 });
    runBatches(packing, { faceLimit: 10 });
    expect(packing.numDisks).toBe(20);

    const first = packing.generateBatch({ maxDepth: 3, faceLimit: 10 });
    expect(first.done).toBe(false);
    runBatches(packing, { maxDepth: 3, faceLimit: 10 });

    expect(packing.numDisks).toBe(56);
  });

  it('extends a curvature-limited packing when the limit is raised', () => {
    const packing = new ApollonianPacking(windowSeed, { maxCurvature: 15 });
    packing.generate();
    expect(packing.numDisks).toBe(19);

    packing.generate({ maxCurvature: 50 });

    const direct = new ApollonianPacking(windowSeed, { maxCurvature: 50 });
    direct.generate();
    expect(sortedDisks(packing)).toEqual(sortedDisks(direct));
  });

  it('adds nothing when the limit is lowered, and still finishes', () => {
    const packing = new ApollonianPacking(windowSeed, { maxDepth: 3 });
    packing.generate();

    const { last } = runBatches(packing, { maxDepth: 2, faceLimit: 25 });

    expect(last.done).toBe(true);
    expect(packing.numDisks).toBe(56);
    expect(packing.deferredFaces).toHaveLength(108);
  });

  it('keeps a face deferred when only one of its two disks is within the limit', () => {
    // The seed face completes to curvatures 15 and -1.
    const packing = new ApollonianPacking(threeSeed, { maxCurvature: 10 });
    packing.generate();

    expect(packing.disks.map((disk) => disk.beta)).toContain('-1');
    expect(packing.disks.map((disk) => disk.beta)).not.toContain('15');
    expect(packing.deferredFaces).toContainEqual([0, 1, 2]);

    packing.generate({ maxCurvature: 15 });

    expect(packing.disks.map((disk) => disk.beta)).toContain('15');
  });
});

describe('limits and tracking at their edges', () => {
  it('accepts a per-call depth equal to the constructor depth', () => {
    const packing = new ApollonianPacking(windowSeed, { maxDepth: 2 });
    packing.generate({ maxDepth: 2 });

    expect(packing.numDisks).toBe(20);
  });

  it('refuses a per-call curvature limit on a packing built with a depth limit', () => {
    const packing = new ApollonianPacking(windowSeed, { maxDepth: 1 });
    const before = JSON.stringify(packing);

    expect(() => packing.generate({ maxCurvature: 50 })).toThrow(
      'Only one of `maxCurvature` or `maxDepth` may be specified.',
    );
    expect(() => packing.generateBatch({ maxCurvature: 50 })).toThrow(
      'Only one of `maxCurvature` or `maxDepth` may be specified.',
    );
    expect(JSON.stringify(packing)).toBe(before);
  });

  it('refuses a per-call depth limit on a packing built with a curvature limit', () => {
    const packing = new ApollonianPacking(windowSeed, { maxCurvature: 15 });

    expect(() => packing.generate({ maxDepth: 2 })).toThrow(
      'Only one of `maxCurvature` or `maxDepth` may be specified.',
    );
  });

  it('gives the same disks with edge and processed-face tracking off', () => {
    const tracked = new ApollonianPacking(windowSeed, { maxDepth: 3, trackProcessedFaces: true });
    tracked.generate();
    const untracked = new ApollonianPacking(windowSeed, {
      maxDepth: 3,
      trackEdges: false,
      trackProcessedFaces: false,
    });
    untracked.generate();

    const keys = (packing: ApollonianPacking) =>
      packing.disks.map((disk) => [disk.xDot, disk.yDot, disk.beta]).sort();
    expect(untracked.numDisks).toBe(56);
    expect(keys(untracked)).toEqual(keys(tracked));
    expect(untracked.edges).toEqual([]);
    expect(untracked.processedFaces).toEqual([]);
  });

  it('accepts a very large face limit and finishes with the same count', () => {
    const packing = new ApollonianPacking(windowSeed, { maxDepth: 2 });
    // A batch takes only the faces pending when it starts, so loop to completion.
    let stats = packing.generateBatch({ faceLimit: Number.MAX_SAFE_INTEGER });
    for (let i = 0; i < 10 && !stats.done; i++) {
      stats = packing.generateBatch({ faceLimit: Number.MAX_SAFE_INTEGER });
    }

    expect(stats.done).toBe(true);
    expect(packing.numDisks).toBe(20);
  });
});
