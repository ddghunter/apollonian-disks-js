import Fraction from 'fraction.js';
import { describe, expect, it } from 'vitest';

import { KocikDisk } from '../src/disks';
import { ApollonianPacking, processPackingFaces } from '../src/packing';
import {
  WINDOW_LEFT,
  WINDOW_LEFT_RIGHT_TOP_CONJUGATE,
  WINDOW_MAIN,
  WINDOW_RIGHT,
  WINDOW_TOP,
} from './data';

function diskKey(disk: KocikDisk): string {
  return [
    disk.xDot.toFraction(),
    disk.yDot.toFraction(),
    disk.vectorBeta.toFraction(),
  ].join('|');
}

function expectPackingContains(
  packing: ApollonianPacking,
  expected: { xDot: Fraction | number; yDot: Fraction | number; beta: Fraction | number },
) {
  const expectedDisk = new KocikDisk(expected);
  const keys = new Set(packing.kocikDisks.map(diskKey));
  expect(keys.has(diskKey(expectedDisk))).toBe(true);
}

describe('ApollonianPacking', () => {
  const windowSeed = [
    WINDOW_MAIN,
    WINDOW_LEFT,
    WINDOW_RIGHT,
    WINDOW_TOP,
  ];

  it('stores compact numeric PackingDisk records rather than KocikDisk instances', () => {
    const packing = new ApollonianPacking(windowSeed, { maxDepth: 1 });

    expect(packing.disks[0]).not.toBeInstanceOf(KocikDisk);
    expect(typeof packing.disks[0].xDot).toBe('number');
    expect(packing.disks[0].beta).toBe(-1);
  });

  it('discovers tangent edges and pending triangular faces from the seed disks', () => {
    const packing = new ApollonianPacking(windowSeed, { maxDepth: 1 });

    expect(packing.edges).toHaveLength(6);
    expect(packing.pendingFaces).toHaveLength(4);
    expect(packing.pendingFaceStore.length).toBe(4);
  });

  it('generates the first layer of Descartes disks from pending faces', () => {
    const packing = new ApollonianPacking(windowSeed, { maxDepth: 1 });

    packing.generate();

    expect(packing.numDisks).toBe(8);
    expect(packing.disks.slice(4).every((disk) => typeof disk.parentFace === 'string')).toBe(true);
    expectPackingContains(packing, { xDot: 0, yDot: -2, beta: 3 });
    expectPackingContains(packing, WINDOW_LEFT_RIGHT_TOP_CONJUGATE);
  });

  it('can generate cooperatively in bounded face batches', () => {
    const packing = new ApollonianPacking(windowSeed, { maxDepth: 1 });

    const stats = packing.generateBatch({ faceLimit: 1 });

    expect(stats.processedFaces).toBe(1);
    expect(stats.addedDisks).toBe(1);
    expect(stats.madeProgress).toBe(true);
    expect(packing.numDisks).toBe(5);
    expect(packing.pendingFaces).toHaveLength(6);
  });

  it('can split worker computation from graph merging', () => {
    const packing = new ApollonianPacking(windowSeed, { maxDepth: 1 });
    const job = packing.takeWorkerJob(2);

    expect(job.faces).toHaveLength(2);
    expect(packing.pendingFaces).toHaveLength(2);

    const result = processPackingFaces(job);
    const stats = packing.mergeWorkerResult(result);

    expect(stats.processedFaces).toBe(2);
    expect(stats.addedDisks).toBe(2);
    expect(packing.numDisks).toBe(6);
    expect(packing.pendingFaces).toHaveLength(8);
  });

  it('tracks processed faces only when requested', () => {
    const packing = new ApollonianPacking(windowSeed, {
      maxDepth: 1,
      trackProcessedFaces: true,
    });

    packing.generate();

    expect(packing.processedFaces).toHaveLength(4);
  });
});
