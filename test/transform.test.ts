/**
 * `resize` changes one disk in place; `dilate` is the image of a
 * disk under a scaling of the plane, and `ApollonianPacking.dilate` applies
 * that to a whole packing. Expected values are computed in Euclidean terms
 * (center and radius), independently of the Kocik coordinates under test.
 */
import Fraction from 'fraction.js';
import { describe, expect, it } from 'vitest';

import { KocikDisk } from '../src/disks';
import { ApollonianPacking } from '../src/packing';
import type { KocikDiskData } from '../src/types';
import { WINDOW_LEFT, WINDOW_MAIN, WINDOW_RIGHT, WINDOW_TOP } from './data';

const windowSeed: KocikDiskData[] = [WINDOW_MAIN, WINDOW_LEFT, WINDOW_RIGHT, WINDOW_TOP];
const euclid = (x: Fraction | number, y: Fraction | number, r: Fraction | number) =>
  KocikDisk.fromEuclidean({ x, y, r });
const f = (n: number, d = 1) => new Fraction(n, d);

function expectEuclidean(disk: KocikDisk, x: Fraction, y: Fraction, r: Fraction) {
  expect(disk.x.equals(x)).toBe(true);
  expect(disk.y.equals(y)).toBe(true);
  expect((disk.r as Fraction).equals(r)).toBe(true);
}

function tangencies(disks: KocikDisk[]): number {
  let count = 0;
  for (let i = 0; i < disks.length; i++) {
    for (let j = i + 1; j < disks.length; j++) {
      if (disks[i].isTangentTo(disks[j])) {
        count++;
      }
    }
  }
  return count;
}

const sortedKeys = (packing: ApollonianPacking) =>
  packing.kocikDisks.map((disk) => disk.packingDiskKey).sort();

describe('KocikDisk.resize', () => {
  it('keeps the center and divides the radius by the factor', () => {
    expectEuclidean(euclid(3, 4, 2).resize(3), f(3), f(4), f(2, 3));
    expectEuclidean(euclid(3, 4, 2).resize(f(1, 2)), f(3), f(4), f(4));
    expectEuclidean(euclid(3, 4, 2).resize('1/2'), f(3), f(4), f(4));
  });

  it('keeps an outer disk outer', () => {
    expectEuclidean(euclid(1, -2, -3).resize(3), f(1), f(-2), f(-1));
  });

  it('is undone by resizing with the reciprocal', () => {
    const disk = euclid(f(1, 3), f(-2, 7), f(5, 2));

    expect(disk.resize(f(7, 3)).resize(f(3, 7)).packingDiskKey).toBe(disk.packingDiskKey);
  });

  it('does not preserve tangency, which is why it is not a plane scaling', () => {
    const seed = windowSeed.map((data) => new KocikDisk(data));

    expect(tangencies(seed)).toBe(6);
    expect(tangencies(seed.map((disk) => disk.resize(3)))).toBe(0);
  });

  it.each([0, -1, new Fraction(-5, 2), '-5/2'])('rejects the factor %s', (factor) => {
    expect(() => euclid(3, 4, 2).resize(factor)).toThrow('Resize factor must be positive.');
  });
});

describe('KocikDisk.dilate', () => {
  it('scales center and radius about the origin', () => {
    expectEuclidean(euclid(3, 4, 2).dilate(3), f(9), f(12), f(6));
    expectEuclidean(euclid(3, 4, 2).dilate(f(1, 2)), f(3, 2), f(2), f(1));
    expectEuclidean(euclid(3, 4, 2).dilate('1/2'), f(3, 2), f(2), f(1));
  });

  it('keeps an outer disk outer', () => {
    expectEuclidean(euclid(0, 0, -1).dilate(5), f(0), f(0), f(-5));
  });

  it('scales about another center', () => {
    // c + k * (p - c) with c = (1, 1), k = 3, p = (3, 4): (7, 10).
    expectEuclidean(euclid(3, 4, 2).dilate(3, { x: 1, y: 1 }), f(7), f(10), f(6));
  });

  it('leaves a disk centered on the dilation center where it is', () => {
    expectEuclidean(euclid(1, 1, 2).dilate(4, { x: 1, y: 1 }), f(1), f(1), f(8));
  });

  it('is undone by the reciprocal factor about the same center', () => {
    const disk = euclid(f(1, 3), f(-2, 7), f(5, 2));
    const center = { x: f(4, 9), y: '-11/5' };

    expect(disk.dilate(f(7, 3), center).dilate(f(3, 7), center).packingDiskKey).toBe(disk.packingDiskKey);
  });

  it('composes: factors multiply', () => {
    const disk = euclid(3, 4, 2);

    expect(disk.dilate(2).dilate(5).packingDiskKey).toBe(disk.dilate(10).packingDiskKey);
  });

  it('preserves every tangency and adds none', () => {
    const packing = new ApollonianPacking(windowSeed, { maxDepth: 2 });
    packing.generate();
    const before = packing.kocikDisks;
    const center = { x: f(3, 7), y: f(-5, 11) };
    const after = before.map((disk) => disk.dilate(f(13, 4), center));

    for (let i = 0; i < before.length; i++) {
      for (let j = i + 1; j < before.length; j++) {
        expect(after[i].isTangentTo(after[j])).toBe(before[i].isTangentTo(before[j]));
      }
    }
  });

  it('keeps depth', () => {
    expect(new KocikDisk({ xDot: 1, yDot: 2, beta: 3, depth: 4 }).dilate(2).depth).toBe(4);
  });

  it('moves a point without giving it a radius', () => {
    const point = KocikDisk.fromEuclidean({ x: 2, y: -3, r: 0 }).dilate(3, { x: 1, y: 0 });

    expect(point.isPoint).toBe(true);
    expect(point.x.equals(4)).toBe(true);
    expect(point.y.equals(-9)).toBe(true);
  });

  it('rejects a zero factor', () => {
    expect(() => euclid(3, 4, 2).dilate(0)).toThrow('Dilation factor must not be zero.');
  });

  it('takes a negative factor as a scaling combined with a half-turn', () => {
    // c + k * (p - c), and |k| * r.
    expectEuclidean(euclid(3, 4, 2).dilate(-3), f(-9), f(-12), f(6));
    expectEuclidean(euclid(3, 4, 2).dilate(-3, { x: 1, y: 1 }), f(-5), f(-8), f(6));
    expectEuclidean(euclid(0, 0, -1).dilate(-5), f(0), f(0), f(-5));
  });

  it('composes negative factors like positive ones', () => {
    const disk = euclid(f(1, 3), f(-2, 7), f(5, 2));
    const center = { x: f(4, 9), y: '-11/5' };

    expect(disk.dilate(-1, center).dilate(-1, center).packingDiskKey).toBe(disk.packingDiskKey);
    expect(disk.dilate(-2).dilate(-5).packingDiskKey).toBe(disk.dilate(10).packingDiskKey);
  });

  it('preserves every tangency under a negative factor', () => {
    const seed = windowSeed.map((data) => new KocikDisk(data));

    expect(tangencies(seed.map((disk) => disk.dilate(f(-7, 3), { x: f(1, 5), y: 2 })))).toBe(6);
  });

  it('moves a point through the center under a negative factor', () => {
    const point = KocikDisk.fromEuclidean({ x: 2, y: -3, r: 0 }).dilate(-3, { x: 1, y: 0 });

    expect(point.isPoint).toBe(true);
    expect(point.x.equals(-2)).toBe(true);
    expect(point.y.equals(9)).toBe(true);
  });

  it('rejects a half-plane', () => {
    const halfPlane = new KocikDisk({ xDot: 0, yDot: 1, beta: 0, orientation: 1 });

    expect(() => halfPlane.dilate(2)).toThrow('Dilation of a half-plane is not implemented yet.');
  });
});

describe('ApollonianPacking.dilate', () => {
  it('scales every disk and leaves the graph as it was', () => {
    const packing = new ApollonianPacking(windowSeed, { maxDepth: 3, trackProcessedFaces: true });
    packing.generate();
    const before = {
      disks: packing.kocikDisks,
      records: packing.disks,
      edges: JSON.stringify(packing.edges),
      deferred: JSON.stringify(packing.deferredFaces),
      processed: JSON.stringify(packing.processedFaces),
    };

    packing.dilate(f(5, 2), { x: 1, y: f(-1, 3) });

    expect(packing.numDisks).toBe(56);
    expect(JSON.stringify(packing.edges)).toBe(before.edges);
    expect(JSON.stringify(packing.deferredFaces)).toBe(before.deferred);
    expect(JSON.stringify(packing.processedFaces)).toBe(before.processed);

    packing.kocikDisks.forEach((disk, index) => {
      const original = before.disks[index];
      // c + k * (p - c), and k * r.
      expectEuclidean(
        disk,
        f(1).add(original.x.sub(1).mul(f(5, 2))),
        f(-1, 3).add(original.y.add(f(1, 3)).mul(f(5, 2))),
        (original.r as Fraction).mul(f(5, 2)),
      );
      expect(packing.disks[index].depth).toBe(before.records[index].depth);
      expect(packing.disks[index].parentFace).toBe(before.records[index].parentFace);
    });
  });

  it('keeps every stored edge a tangency', () => {
    const packing = new ApollonianPacking(windowSeed, { maxDepth: 3 });
    packing.generate();
    packing.dilate(f(7, 3), { x: f(2, 5), y: 9 });
    const disks = packing.kocikDisks;

    expect(packing.edges.every(([i, j]) => disks[i].isTangentTo(disks[j]))).toBe(true);
    expect(tangencies(disks)).toBe(packing.edges.length);
  });

  it('updates duplicate detection to the new coordinates', () => {
    const packing = new ApollonianPacking(windowSeed, { maxDepth: 1 });
    packing.dilate(2);

    expect(packing.has(WINDOW_LEFT)).toBe(false);
    expect(packing.has(new KocikDisk(WINDOW_LEFT).dilate(2))).toBe(true);
    expect(Object.isFrozen(packing.disks[0])).toBe(true);
  });

  it('gives the same packing whether it is scaled before, during or after generation', () => {
    const factor = f(9, 4);
    const center = { x: f(1, 2), y: f(-3, 5) };
    const options = { maxDepth: 4 };

    const before = new ApollonianPacking(
      windowSeed.map((data) => new KocikDisk(data).dilate(factor, center).toJSON()),
      options,
    );
    before.generate();

    const during = new ApollonianPacking(windowSeed, options);
    during.generateBatch({ faceLimit: 9 });
    during.generateBatch({ faceLimit: 9 });
    during.dilate(factor, center);
    during.generate();

    const after = new ApollonianPacking(windowSeed, options);
    after.generate();
    after.dilate(factor, center);

    expect(before.numDisks).toBe(164);
    expect(sortedKeys(during)).toEqual(sortedKeys(before));
    expect(sortedKeys(after)).toEqual(sortedKeys(before));
  });

  it('returns to the original packing with the reciprocal factor', () => {
    const packing = new ApollonianPacking(windowSeed, { maxDepth: 3 });
    packing.generate();
    const original = JSON.stringify(packing.disks);

    packing.dilate(f(7, 3), { x: 2, y: -1 });
    expect(JSON.stringify(packing.disks)).not.toBe(original);
    packing.dilate(f(3, 7), { x: 2, y: -1 });

    expect(JSON.stringify(packing.disks)).toBe(original);
  });

  it('keeps maxCurvature absolute, so scaling up lets generation continue', () => {
    const packing = new ApollonianPacking(windowSeed, { maxCurvature: 15 });
    packing.generate();
    expect(packing.numDisks).toBe(19);
    expect(packing.generateBatch().done).toBe(true);

    // Doubling every radius halves every curvature: old curvatures up to 30
    // now fit under the limit of 15.
    packing.dilate(2);
    packing.generate();

    const direct = new ApollonianPacking(windowSeed, { maxCurvature: 30 });
    direct.generate();
    direct.dilate(2);

    expect(packing.numDisks).toBe(direct.numDisks);
    expect(sortedKeys(packing)).toEqual(sortedKeys(direct));
    expect(packing.kocikDisks.every((disk) => disk.vectorBeta.abs().compare(15) <= 0)).toBe(true);
    expect(packing.numDisks).toBeGreaterThan(19);
  });

  it('survives a save and restore', () => {
    const packing = new ApollonianPacking(windowSeed, { maxDepth: 3 });
    packing.generateBatch({ faceLimit: 6 });
    packing.dilate(f(11, 7), { x: f(1, 3), y: 0 });

    const restored = ApollonianPacking.fromJSON(JSON.parse(JSON.stringify(packing)));
    restored.generate();
    packing.generate();

    expect(restored.numDisks).toBe(56);
    expect(sortedKeys(restored)).toEqual(sortedKeys(packing));
  });

  it('gives the same packing whether a negative scaling comes before or after generation', () => {
    const center = { x: f(1, 2), y: f(-3, 5) };
    const before = new ApollonianPacking(
      windowSeed.map((data) => new KocikDisk(data).dilate(f(-9, 4), center).toJSON()),
      { maxDepth: 3 },
    );
    before.generate();

    const after = new ApollonianPacking(windowSeed, { maxDepth: 3 });
    after.generate();
    after.dilate(f(-9, 4), center);

    expect(after.numDisks).toBe(56);
    expect(sortedKeys(after)).toEqual(sortedKeys(before));
    expect(tangencies(after.kocikDisks)).toBe(after.edges.length);
  });

  it('rejects a zero factor and changes nothing', () => {
    const packing = new ApollonianPacking(windowSeed, { maxDepth: 1 });
    const before = JSON.stringify(packing);

    expect(() => packing.dilate(0)).toThrow('Dilation factor must not be zero.');
    expect(() => packing.dilate(2, { x: 'abc', y: 0 })).toThrow('is not an exact rational');
    expect(JSON.stringify(packing)).toBe(before);
    expect(packing.has(WINDOW_MAIN)).toBe(true);
  });

  it('refuses while a worker job is in flight', () => {
    const packing = new ApollonianPacking(windowSeed, { maxDepth: 1 });
    const job = packing.takeWorkerJob(1);

    expect(() => packing.dilate(2)).toThrow('while worker jobs are in flight');

    packing.requeueWorkerJob(job);
    expect(() => packing.dilate(2)).not.toThrow();
  });
});

describe('ApollonianPacking.translate', () => {
  const offset = [f(1, 7), f(2)] as const;

  it('moves every disk and keeps every edge and face', () => {
    const packing = new ApollonianPacking(windowSeed, { maxDepth: 3 });
    packing.generate();
    const edgeCount = packing.edges.length;

    packing.translate(offset[0], offset[1]);

    const reference = new ApollonianPacking(windowSeed, { maxDepth: 3 });
    reference.generate();
    expect(packing.numDisks).toBe(56);
    expect(packing.edges).toHaveLength(edgeCount);
    packing.disks.forEach((disk, index) => {
      const moved = new KocikDisk(reference.disks[index]).translate(offset[0], offset[1]);
      expect([disk.xDot, disk.yDot, disk.beta]).toEqual([
        moved.toPackingDisk().xDot,
        moved.toPackingDisk().yDot,
        moved.toPackingDisk().beta,
      ]);
      expect(disk.depth).toBe(reference.disks[index].depth);
    });
  });

  it('refuses while a worker job is in flight and leaves the packing unchanged', () => {
    const packing = new ApollonianPacking(windowSeed, { maxDepth: 1 });
    packing.takeWorkerJob();
    const before = JSON.stringify(packing.disks);

    expect(() => packing.translate(1, 0)).toThrow('in flight');
    expect(JSON.stringify(packing.disks)).toBe(before);
  });
});

describe('ApollonianPacking.invert', () => {
  // Center chosen off every circle of the depth-3 window packing.
  const circle = euclid(f(1, 3), f(1, 5), f(2, 3));

  it('inverts every disk and leaves the graph as it was', () => {
    const packing = new ApollonianPacking(windowSeed, { maxDepth: 3, trackProcessedFaces: true });
    packing.generate();
    const before = {
      disks: packing.kocikDisks,
      records: packing.disks,
      edges: JSON.stringify(packing.edges),
      deferred: JSON.stringify(packing.deferredFaces),
      processed: JSON.stringify(packing.processedFaces),
    };

    packing.invert(circle);

    expect(packing.numDisks).toBe(56);
    expect(JSON.stringify(packing.edges)).toBe(before.edges);
    expect(JSON.stringify(packing.deferredFaces)).toBe(before.deferred);
    expect(JSON.stringify(packing.processedFaces)).toBe(before.processed);
    packing.kocikDisks.forEach((disk, index) => {
      expect(disk.packingDiskKey).toBe(before.disks[index].invert(circle).packingDiskKey);
      expect(packing.disks[index].depth).toBe(before.records[index].depth);
      expect(packing.disks[index].parentFace).toBe(before.records[index].parentFace);
    });
  });

  it('keeps every stored edge a tangency and adds none', () => {
    const packing = new ApollonianPacking(windowSeed, { maxDepth: 3 });
    packing.generate();
    packing.invert(circle);
    const disks = packing.kocikDisks;

    expect(packing.edges.every(([i, j]) => disks[i].isTangentTo(disks[j]))).toBe(true);
    expect(tangencies(disks)).toBe(packing.edges.length);
  });

  it('gives the same packing whether it is inverted before, during or after generation', () => {
    const before = new ApollonianPacking(
      windowSeed.map((data) => new KocikDisk(data).invert(circle).toJSON()),
      { maxDepth: 3 },
    );
    before.generate();

    const during = new ApollonianPacking(windowSeed, { maxDepth: 3 });
    during.generateBatch({ faceLimit: 9 });
    during.invert(circle);
    during.generate();

    const after = new ApollonianPacking(windowSeed, { maxDepth: 3 });
    after.generate();
    after.invert(circle);

    expect(before.numDisks).toBe(56);
    expect(sortedKeys(during)).toEqual(sortedKeys(before));
    expect(sortedKeys(after)).toEqual(sortedKeys(before));
  });

  it('returns to the original packing when inverted twice', () => {
    const packing = new ApollonianPacking(windowSeed, { maxDepth: 3 });
    packing.generate();
    const original = JSON.stringify(packing.disks);

    packing.invert(circle);
    expect(JSON.stringify(packing.disks)).not.toBe(original);
    packing.invert(circle.toJSON());

    expect(JSON.stringify(packing.disks)).toBe(original);
  });

  it('re-examines deferred faces under a curvature limit', () => {
    const packing = new ApollonianPacking(windowSeed, { maxCurvature: 15 });
    packing.generate();
    packing.invert(circle);
    packing.generate();

    const direct = new ApollonianPacking(
      windowSeed.map((data) => new KocikDisk(data).invert(circle).toJSON()),
      { maxCurvature: 15 },
    );
    direct.generate();

    expect(packing.kocikDisks.filter((disk) => disk.vectorBeta.abs().compare(15) <= 0).length)
      .toBe(direct.numDisks);
  });

  it('refuses, changing nothing, when a disk passes through the center of inversion', () => {
    // The left and right disks of the window touch at the origin.
    const packing = new ApollonianPacking(windowSeed, { maxDepth: 2 });
    packing.generate();
    const before = JSON.stringify(packing);

    expect(() => packing.invert(euclid(0, 0, 1))).toThrow('half-plane');
    expect(JSON.stringify(packing)).toBe(before);
    expect(packing.has(WINDOW_MAIN)).toBe(true);
  });

  it('refuses a circle that is not a finite disk', () => {
    const packing = new ApollonianPacking(windowSeed, { maxDepth: 1 });
    const before = JSON.stringify(packing);

    expect(() => packing.invert({ xDot: 0, yDot: 1, beta: 0, orientation: 1 })).toThrow(
      'The inversion circle must be a finite disk.',
    );
    expect(JSON.stringify(packing)).toBe(before);
  });

  it('refuses while a worker job is in flight', () => {
    const packing = new ApollonianPacking(windowSeed, { maxDepth: 1 });
    packing.takeWorkerJob(1);

    expect(() => packing.invert(circle)).toThrow('while worker jobs are in flight');
  });
});
