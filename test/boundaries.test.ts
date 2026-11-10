import Fraction from 'fraction.js';
import { describe, expect, it } from 'vitest';

import { KocikDisk } from '../src/disks';
import { complexSqrt, computeDescartesCandidates, sqrtFraction } from '../src/math';
import { ApollonianPacking, processPackingFaces } from '../src/packing';
import type { KocikDiskData, PackingDisk } from '../src/types';
import {
  WINDOW_BOTTOM,
  WINDOW_LEFT,
  WINDOW_MAIN,
  WINDOW_RIGHT,
  WINDOW_TOP,
} from './data';

const windowSeed: KocikDiskData[] = [WINDOW_MAIN, WINDOW_LEFT, WINDOW_RIGHT, WINDOW_TOP];
const toPackingDisk = (data: KocikDiskData): PackingDisk => new KocikDisk(data).toPackingDisk();

// A snapshot of everything a rejected call must leave untouched.
function snapshot(packing: ApollonianPacking): string {
  return JSON.stringify({
    disks: packing.disks,
    edges: packing.edges,
    pendingFaces: packing.pendingFaces,
    processedFaces: packing.processedFaces,
  });
}

describe('exact square roots', () => {
  it('returns exact roots of perfect-square rationals', () => {
    expect(sqrtFraction(new Fraction(0)).equals(0)).toBe(true);
    expect(sqrtFraction(new Fraction(4)).equals(2)).toBe(true);
    expect(sqrtFraction(new Fraction(9, 4)).equals(new Fraction(3, 2))).toBe(true);
  });

  it('throws instead of approximating an irrational root', () => {
    expect(() => sqrtFraction(new Fraction(2))).toThrow('has no exact rational square root');
    expect(() => sqrtFraction(new Fraction(1, 2))).toThrow('has no exact rational square root');
  });

  it('still throws for negative input', () => {
    expect(() => sqrtFraction(new Fraction(-4))).toThrow('Cannot take square root of negative Fraction');
  });

  it('returns exact complex roots with nonzero real and imaginary parts', () => {
    // (2 + i)^2 = 3 + 4i and (2 - i)^2 = 3 - 4i
    const root = complexSqrt({ re: new Fraction(3), im: new Fraction(4) });
    expect(root.re.equals(2)).toBe(true);
    expect(root.im.equals(1)).toBe(true);

    const conjugate = complexSqrt({ re: new Fraction(3), im: new Fraction(-4) });
    expect(conjugate.re.equals(2)).toBe(true);
    expect(conjugate.im.equals(-1)).toBe(true);

    // (0 + 3i)^2 = -9
    const imaginary = complexSqrt({ re: new Fraction(-9), im: new Fraction(0) });
    expect(imaginary.re.equals(0)).toBe(true);
    expect(imaginary.im.equals(3)).toBe(true);
  });

  it('throws for a complex number with no exact rational root', () => {
    expect(() => complexSqrt({ re: new Fraction(1), im: new Fraction(1) })).toThrow(
      'has no exact rational square root',
    );
  });
});

describe('KocikDisk beta validation', () => {
  it('rejects NaN beta instead of treating it as a point', () => {
    expect(() => new KocikDisk({ xDot: 0, yDot: 0, beta: Number.NaN })).toThrow(
      'KocikDisk curvature (beta) must not be NaN.',
    );
  });

  it('still accepts an infinite beta as a point', () => {
    expect(new KocikDisk({ xDot: 0, yDot: 0, beta: Number.POSITIVE_INFINITY }).isPoint).toBe(true);
  });
});

describe('computeDescartesCandidates input', () => {
  it('requires exactly three disks', () => {
    const disks = windowSeed.map(toPackingDisk);

    expect(() => computeDescartesCandidates(disks.slice(0, 2))).toThrow(
      'Descartes generation requires exactly 3 disks, received 2.',
    );
    expect(() => computeDescartesCandidates(disks)).toThrow(
      'Descartes generation requires exactly 3 disks, received 4.',
    );
  });

  it('throws for a triple whose completion needs an irrational root', () => {
    // Curvatures 1, 1, 2 give a pairwise sum of 5.
    const triple: PackingDisk[] = [
      { xDot: 0, yDot: 0, beta: 1 },
      { xDot: 2, yDot: 0, beta: 1 },
      { xDot: 2, yDot: 3, beta: 2 },
    ];

    expect(() => computeDescartesCandidates(triple)).toThrow('has no exact rational square root');
  });

  it('still returns both completions for a valid triple', () => {
    const candidates = computeDescartesCandidates(
      [WINDOW_MAIN, WINDOW_LEFT, WINDOW_RIGHT].map(toPackingDisk),
    );

    expect(candidates.map((disk) => [disk.xDot, disk.yDot, disk.beta]).sort()).toEqual([
      [0, -2, 3],
      [0, 2, 3],
    ]);
  });
});

describe('ApollonianPacking construction', () => {
  it.each([Number.NaN, 0, -1, 1.5, Number.POSITIVE_INFINITY])(
    'rejects maxDepth %s',
    (maxDepth) => {
      expect(() => new ApollonianPacking(windowSeed, { maxDepth })).toThrow(
        '`maxDepth` must be a positive integer.',
      );
    },
  );

  it.each([Number.NaN, Number.POSITIVE_INFINITY, 0, new Fraction(1, 2)])(
    'rejects maxCurvature %s',
    (maxCurvature) => {
      expect(() => new ApollonianPacking(windowSeed, { maxCurvature })).toThrow(
        '`maxCurvature` must be a finite number or Fraction that is at least 1.',
      );
    },
  );

  it('accepts a Fraction maxCurvature', () => {
    const packing = new ApollonianPacking(windowSeed, { maxCurvature: new Fraction(15) });
    packing.generate();

    // Curvatures up to 15 in this packing: -1, 2, 2, 3, 3, 6x4, 11x4, 14x4, 15x2.
    expect(packing.numDisks).toBe(19);
  });

  it('rejects half-plane and point seeds before generation', () => {
    const halfPlane: KocikDiskData = { xDot: 0, yDot: 1, beta: 0, orientation: 1 };
    const point: KocikDiskData = { xDot: 0, yDot: 0, beta: Number.POSITIVE_INFINITY };

    expect(() => new ApollonianPacking([halfPlane, WINDOW_LEFT, WINDOW_RIGHT], { maxDepth: 1 })).toThrow(
      'Seed disk 0 is a half-plane; only finite disks are supported.',
    );
    expect(() => new ApollonianPacking([WINDOW_LEFT, point, WINDOW_RIGHT], { maxDepth: 1 })).toThrow(
      'Seed disk 1 is a point; only finite disks are supported.',
    );
  });

  it('rejects seeds that contain no mutually tangent triple', () => {
    expect(() => new ApollonianPacking([WINDOW_MAIN, WINDOW_TOP, WINDOW_BOTTOM], { maxDepth: 1 })).toThrow(
      'Seed disks contain no three mutually tangent disks, so nothing can be generated.',
    );
  });

  it('does not require a tangent triple when skipChecks is set', () => {
    const packing = new ApollonianPacking([WINDOW_MAIN, WINDOW_TOP, WINDOW_BOTTOM], {
      maxDepth: 1,
      skipChecks: true,
    });

    expect(packing.pendingFaces).toHaveLength(0);
  });
});

describe('ApollonianPacking per-call limits', () => {
  it.each([Number.NaN, 0, -1, 1.5, Number.POSITIVE_INFINITY])(
    'rejects maxDepth %s without changing the graph',
    (maxDepth) => {
      const packing = new ApollonianPacking(windowSeed, { maxDepth: 1 });
      const before = snapshot(packing);

      expect(() => packing.generate({ maxDepth })).toThrow('`maxDepth` must be a positive integer.');
      expect(() => packing.generateBatch({ maxDepth })).toThrow('`maxDepth` must be a positive integer.');
      expect(snapshot(packing)).toBe(before);
    },
  );

  it('rejects an invalid per-call maxCurvature without changing the graph', () => {
    const packing = new ApollonianPacking(windowSeed, { maxCurvature: 10 });
    const before = snapshot(packing);

    for (const maxCurvature of [Number.NaN, Number.POSITIVE_INFINITY, 0]) {
      expect(() => packing.generateBatch({ maxCurvature })).toThrow(
        '`maxCurvature` must be a finite number or Fraction that is at least 1.',
      );
    }
    expect(snapshot(packing)).toBe(before);
  });

  it.each([Number.NaN, 0, -1, 0.5, 2.5])(
    'rejects faceLimit %s without removing pending faces',
    (faceLimit) => {
      const packing = new ApollonianPacking(windowSeed, { maxDepth: 1 });
      const before = snapshot(packing);

      expect(() => packing.generateBatch({ faceLimit })).toThrow(
        '`faceLimit` must be a positive integer or Infinity.',
      );
      expect(() => packing.takeWorkerJob(faceLimit)).toThrow(
        '`faceLimit` must be a positive integer or Infinity.',
      );
      expect(snapshot(packing)).toBe(before);
    },
  );

  it('still accepts an infinite faceLimit', () => {
    const packing = new ApollonianPacking(windowSeed, { maxDepth: 1 });

    expect(packing.takeWorkerJob(Number.POSITIVE_INFINITY).faces).toHaveLength(4);
  });
});

describe('ApollonianPacking.mergeWorkerResult face validation', () => {
  const candidate: PackingDisk = { xDot: 50, yDot: 50, beta: 9, depth: 1 };

  it.each([
    ['an out-of-range index', [0, 1, 99]],
    ['a negative index', [-1, 1, 2]],
    ['a fractional index', [0, 1.5, 2]],
    ['a repeated index', [0, 1, 1]],
    ['too few indexes', [0, 1]],
  ])('rejects a face with %s and leaves the graph unchanged', (_label, face) => {
    const packing = new ApollonianPacking(windowSeed, { maxDepth: 1 });
    const before = snapshot(packing);

    expect(() =>
      packing.mergeWorkerResult({
        proposals: [{ face: face as [number, number, number], candidates: [candidate] }],
      }),
    ).toThrow('is not a valid face');
    expect(snapshot(packing)).toBe(before);
  });

  it('rejects the whole result when a later proposal is invalid', () => {
    const packing = new ApollonianPacking(windowSeed, { maxDepth: 1 });
    const job = packing.takeWorkerJob(1);
    const valid = processPackingFaces(job).proposals[0];
    const before = snapshot(packing);

    expect(() =>
      packing.mergeWorkerResult({
        proposals: [valid, { face: [0, 1, 99], candidates: [candidate] }],
      }),
    ).toThrow('is not a valid face');
    expect(snapshot(packing)).toBe(before);
  });
});
