// test/disk.test.ts

import Fraction from 'fraction.js';
import { describe, expect, it } from 'vitest';

import { KocikDisk } from '../src/disks';
import { DISK_NORM, DISK_PERPENDICULAR, DISK_POINT_CENTER, EPSILON } from '../src/settings';
import type { EuclideanDisk, KocikDiskData, Scalar } from '../src/types';
import { isFiniteBeta, isFiniteScalar, isNegativeBeta, isNonNegativeBeta, scalarEqual } from '../src/utils';
import {
  WINDOW_BOTTOM,
  WINDOW_LEFT,
  WINDOW_LEFT_RIGHT_TOP_CONJUGATE,
  WINDOW_MAIN,
  WINDOW_RIGHT,
  WINDOW_TOP,
} from './data';

// ------------------------------------------------------------------------
// CONSTANTS
// ------------------------------------------------------------------------
const WINDOW_DISKS: KocikDiskData[] = [
  WINDOW_MAIN,
  WINDOW_LEFT,
  WINDOW_RIGHT,
  WINDOW_TOP,
  WINDOW_BOTTOM,
  WINDOW_LEFT_RIGHT_TOP_CONJUGATE,
];

const UNIT_DISK: KocikDisk = new KocikDisk({
  xDot: new Fraction(0),
  yDot: new Fraction(0),
  beta: new Fraction(1),
});

type EuclideanDiskTest = {
  x: Fraction;
  y: Fraction;
  r: Fraction;
};

// ------------------------------------------------------------------------
// HELPER FUNCTIONS
// ------------------------------------------------------------------------
// Test-side conversion that, unlike the library's, accepts decimal numbers
// so approximate expectations such as 0.4 can be written directly.
const toFraction = (value: Scalar): Fraction => (value instanceof Fraction ? value : new Fraction(value));

// A random rational with three decimal places, as an exact Fraction.
const randomRational = (min: number, max: number): Fraction =>
  new Fraction(min + Math.floor(Math.random() * (max - min + 1)), 1000);

function expectClose(a: Scalar, b: Scalar, eps = EPSILON) {
  const aIsFinite = isFiniteScalar(a);
  const bIsFinite = isFiniteScalar(b);

  // Handle infinities (half-planes)
  if (!aIsFinite || !bIsFinite) {
    expect(a).toBe(b);
    return;
  }

  const aFrac = toFraction(a);
  const bFrac = toFraction(b);

  // Exact equality first
  if (aFrac.equals(bFrac)) {
    return;
  }

  // Fallback: numeric tolerance (for mixed / approximate cases)
  const diff = aFrac.sub(bFrac).abs().valueOf();
  expect(diff).toBeLessThan(eps);
}

function expectDiskClose(a: EuclideanDisk, b: EuclideanDisk) {
  expectClose(a.x, b.x);
  expectClose(a.y, b.y);
  expectClose(a.r, b.r);
}

function expectEqual(a: Scalar, b: Scalar) {
  const aIsFinite = isFiniteScalar(a);
  const bIsFinite = isFiniteScalar(b);
  if (!aIsFinite || !bIsFinite) {
    expect(a).toBe(b);
    return;
  }

  const aFrac = toFraction(a);
  const bFrac = toFraction(b);
  expect(aFrac.equals(bFrac)).toBe(true);
}

function expectKocikDiskEquivalent(a: KocikDisk, b: KocikDisk) {
  expect(a.xDot.equals(b.xDot)).toBe(true);
  expect(a.yDot.equals(b.yDot)).toBe(true);
  expect(a.geometry).toBe(b.geometry);
  expect(a.orientation).toBe(b.orientation);
  expect(a.depth).toBe(b.depth);

  if (a.isPoint || b.isPoint) {
    expect(a.isPoint).toBe(b.isPoint);
  } else {
    expect(a.vectorBeta.equals(b.vectorBeta)).toBe(true);
  }
}

function expectThrows(fn: () => void, message: string) {
  expect(fn).toThrow(message);
}

function invertEuclideanDisk(disk: EuclideanDiskTest, inversionCircle: EuclideanDiskTest): EuclideanDiskTest {
  const dx = disk.x.sub(inversionCircle.x);
  const dy = disk.y.sub(inversionCircle.y);

  const d2 = dx.mul(dx).add(dy.mul(dy));
  const r2 = disk.r.mul(disk.r);
  const R2 = inversionCircle.r.mul(inversionCircle.r);
  const denom = d2.sub(r2);
  if (denom.equals(new Fraction(0))) {
    throw new Error('Inversion resulted in a half-plane, but orientation handling is not implemented yet.');
  }
  const scale = R2.div(denom);

  return {
    x: inversionCircle.x.add(dx.mul(scale)),
    y: inversionCircle.y.add(dy.mul(scale)),
    r: disk.r.mul(scale.abs()),
  };
}

// ------------------------------------------------------------------------
// TESTS
// ------------------------------------------------------------------------
describe('KocikDisk basic checks', () => {
  it('throws for non-finite xDot', () => {
    expectThrows(
      () => new KocikDisk({ xDot: Number.NaN, yDot: 1, beta: 2 }),
      'KocikDisk center x-coordinate must be a finite number.',
    );
  });

  it('throws for non-finite yDot', () => {
    expectThrows(
      () => new KocikDisk({ xDot: 1, yDot: Number.NaN, beta: 2 }),
      'KocikDisk center y-coordinate must be a finite number.',
    );
  });

  it('throws for invalid orientation', () => {
    expectThrows(
      // @ts-expect-error orientation 2 is outside the type on purpose
      () => new KocikDisk({ xDot: 1, yDot: 1, beta: 0, orientation: 2 }),
      'Orientation must be either 1 or -1, passed: 2.',
    );
  });

  it('throws for mismatched orientation', () => {
    expectThrows(
      () => new KocikDisk({ xDot: 1, yDot: 1, beta: -2, orientation: 1 }),
      'Orientation passed (1) does not match the sign of β (-2).',
    );
  });

  it('throws for negative depth', () => {
    expect(() => new KocikDisk({ xDot: 1, yDot: 2, beta: 3, depth: -1 })).toThrow(
      'KocikDisk generation depth must be a non-negative integer.',
    );
  });

  it.each([Number.NaN, Number.POSITIVE_INFINITY, 1.5])('throws for a depth of %s', (depth) => {
    expect(() => new KocikDisk({ xDot: 1, yDot: 2, beta: 3, depth })).toThrow(
      'KocikDisk generation depth must be a non-negative integer.',
    );
  });

  it('accepts a non-negative depth', () => {
    const k = new KocikDisk({ xDot: 1, yDot: 2, beta: 3, depth: 0 });
    expect(k.depth).toBe(0);

    const k2 = new KocikDisk({ xDot: 1, yDot: 2, beta: 3, depth: 5 });
    expect(k2.depth).toBe(5);
  });

  it('accepts zero radius for points', () => {
    expect(() => KocikDisk.fromEuclidean({ x: 0, y: 0, r: 0 })).not.toThrow();
  });

  it('accepts infinite radius for half-planes', () => {
    expect(() => KocikDisk.fromEuclidean({ x: 0, y: 0, r: Number.POSITIVE_INFINITY })).not.toThrow();
  });

  it('accepts infinite beta for points', () => {
    expect(() => new KocikDisk({ xDot: 1, yDot: 2, beta: Number.POSITIVE_INFINITY })).not.toThrow();
  });

  it('accepts zero beta for half-planes', () => {
    expect(() => new KocikDisk({ xDot: 1, yDot: 2, beta: 0, orientation: -1 })).not.toThrow();
  });

  it('sets orientation based on beta sign for finite disks', () => {
    const inner = new KocikDisk({ xDot: 1, yDot: 2, beta: 3 });
    const outer = new KocikDisk({ xDot: 1, yDot: 2, beta: -3 });

    expect(inner.orientation).toBe(1);
    expect(outer.orientation).toBe(-1);
  });

  it('beta is positive for inner disks and negative for outer disks', () => {
    const inner = KocikDisk.fromEuclidean({ x: 0, y: 0, r: 2 });
    const outer = KocikDisk.fromEuclidean({ x: 0, y: 0, r: -2 });

    expect(isNonNegativeBeta(inner.beta)).toBe(true);
    expect(isNegativeBeta(outer.beta)).toBe(true);
  });

  it('vectorBeta is beta for ordinary disks', () => {
    const k = new KocikDisk({ xDot: 2, yDot: 3, beta: -4 });
    expect(k.vectorBeta.s).toBe(-1n);
    expect(k.vectorBeta.n).toBe(4n);
    expect(k.vectorBeta.d).toBe(1n);
  });

  it('satisfies the gamma identity for many random finite disks', () => {
    for (let i = 0; i < 100; i++) {
      const x = randomRational(-5000, 5000);
      const y = randomRational(-5000, 5000);
      const r = randomRational(100, 5100);

      const disk: EuclideanDisk = { x, y, r };

      const k = KocikDisk.fromEuclidean(disk);

      const xDot: Fraction = new Fraction(x).div(r);
      const yDot: Fraction = new Fraction(y).div(r);
      const beta: Fraction = new Fraction(1).div(r);

      const xDotSquared: Fraction = xDot.mul(xDot);
      const yDotSquared: Fraction = yDot.mul(yDot);

      const distSum: Fraction = xDotSquared.add(yDotSquared).sub(new Fraction(1));

      const expected: Fraction = distSum.div(beta);

      expect(k.gamma).toEqual(expected);
    }
  });

  it('computes zDot and tDot correctly', () => {
    const k = new KocikDisk({ xDot: 2, yDot: 3, beta: 4 });

    expectClose(k.zDot, k.vectorBeta.sub(k.gamma).div(2));
    expectClose(k.tDot, k.vectorBeta.add(k.gamma).div(2));
  });

  it('returns the expected 3-vector', () => {
    const k = new KocikDisk({ xDot: 1, yDot: 2, beta: 3 });
    const vector = k.as3Vector;
    expect(vector[0]).toEqual({ s: 1n, n: 1n, d: 1n });
    expect(vector[1]).toEqual({ s: 1n, n: 2n, d: 1n });
    expect(vector[2]).toEqual({ s: 1n, n: 3n, d: 1n });
  });

  it('returns the expected 4-vector', () => {
    const k = new KocikDisk({ xDot: 1, yDot: 2, beta: 3 });
    const vector = k.as4Vector;
    expect(vector[0]).toEqual({ s: 1n, n: 1n, d: 1n });
    expect(vector[1]).toEqual({ s: 1n, n: 2n, d: 1n });
    expect(vector[2]).toEqual({ s: 1n, n: 3n, d: 1n });
    expect(vector[3]).toEqual(k.gamma);
  });

  it('returns the expected s-t vector', () => {
    const k = new KocikDisk({ xDot: 1, yDot: 2, beta: 3 });
    const vector = k.asSTVector;
    expect(vector[0]).toEqual({ s: 1n, n: 1n, d: 1n });
    expect(vector[1]).toEqual({ s: 1n, n: 2n, d: 1n });
    expect(vector[2]).toEqual(k.zDot);
    expect(vector[3]).toEqual(k.tDot);
  });

  it('serializes to rational strings for beta != 0', () => {
    const k = new KocikDisk({ xDot: 1, yDot: 2, beta: 3 });
    const json = k.toJSON();
    expect(json.xDot).toBe('1');
    expect(json.yDot).toBe('2');
    expect(json.beta).toBe('3');
  });

  it('serializes to rational strings for beta = 0', () => {
    const k = new KocikDisk({ xDot: 1, yDot: 2, beta: 0, orientation: 1 });
    const json = k.toJSON();
    expect(json.xDot).toBe('1');
    expect(json.yDot).toBe('2');
    expect(json.beta).toBe('0');
    expect(json.orientation).toBe(1);
  });

  it('keeps orientation consistent with beta sign for finite disks', () => {
    const inner = KocikDisk.fromEuclidean({ x: 0, y: 0, r: 2 });
    const outer = KocikDisk.fromEuclidean({ x: 0, y: 0, r: -2 });

    expect(inner.orientation).toBe(1);
    expect(isNonNegativeBeta(inner.beta)).toBe(true);

    expect(outer.orientation).toBe(-1);
    expect(isNegativeBeta(outer.beta)).toBe(true);
  });
});

describe('KocikDisk conversions', () => {
  it('reconstructs Euclidean values from KocikDisk directly', () => {
    const disk: EuclideanDisk = {
      x: new Fraction(3, 2),
      y: new Fraction(-9, 4),
      r: -4,
    };

    const k = KocikDisk.fromEuclidean(disk);

    expect(k.beta).toEqual(k.effectiveBeta);

    const x = k.xDot.div(k.effectiveBeta);
    expectClose(x, disk.x);
    const y = k.yDot.div(k.effectiveBeta);
    expectClose(y, disk.y);
    const r = new Fraction(1).div(k.effectiveBeta);
    expectClose(r, disk.r);
  });

  it('round-trip with an inner disk', () => {
    const disk: EuclideanDisk = {
      x: 2,
      y: -1,
      r: 3,
    };

    const k = KocikDisk.fromEuclidean(disk);
    const result = k.toEuclideanDisk();

    expectDiskClose(result, disk);
  });

  it('round-trip with an outer disk', () => {
    const disk: EuclideanDisk = {
      x: 2,
      y: -1,
      r: -3,
    };

    const k = KocikDisk.fromEuclidean(disk);
    const result = k.toEuclideanDisk();

    expectDiskClose(result, disk);
  });

  it('handles many random disks', () => {
    for (let i = 0; i < 100; i++) {
      const isOuter: boolean = Math.random() < 0.5;
      const sign: 1 | -1 = isOuter ? -1 : 1;
      const disk: EuclideanDisk = {
        x: randomRational(-5000, 5000),
        y: randomRational(-5000, 5000),
        r: randomRational(100, 5100).mul(sign),
      };

      const k = KocikDisk.fromEuclidean(disk);
      const result = k.toEuclideanDisk();

      expectDiskClose(result, disk);
    }
  });

  it('converts a half-plane to EuclideanDisk form', () => {
    const k = new KocikDisk({ xDot: 2, yDot: 3, beta: 0, orientation: -1 });
    expect(k.effectiveBeta).toEqual({ s: 1n, n: 1n, d: 1n });
    const e = k.toEuclideanDisk();
    // A half-plane stores its coordinates multiplied by its orientation.
    expect(e.x).toEqual({ s: -1n, n: 2n, d: 1n });
    expect(e.y).toEqual({ s: -1n, n: 3n, d: 1n });
    expect(e.r).toBe(Number.NEGATIVE_INFINITY);
    expect(KocikDisk.fromEuclidean(e).packingDiskKey).toBe(k.packingDiskKey);
  });

  it('converts a point to EuclideanDisk form', () => {
    const k = new KocikDisk({ xDot: 2, yDot: 3, beta: Number.POSITIVE_INFINITY });
    expect(k.effectiveBeta).toEqual({ s: 1n, n: 1n, d: 1n });
    const e = k.toEuclideanDisk();
    expect(e.x).toEqual({ s: 1n, n: 2n, d: 1n });
    expect(e.y).toEqual({ s: 1n, n: 3n, d: 1n });
    expect(e.r).toEqual({ s: 1n, n: 0n, d: 1n });
  });

  it('maps infinite-radius Euclidean disks to half-planes', () => {
    const k = KocikDisk.fromEuclidean({
      x: 2,
      y: 3,
      r: Number.POSITIVE_INFINITY,
    });

    expect(k.beta).toEqual({ s: 1n, n: 0n, d: 1n });
    expect(k.isHalfPlane).toBe(true);
  });

  it('maps zero-radius Euclidean disks to points', () => {
    const k = KocikDisk.fromEuclidean({
      x: 2,
      y: 3,
      r: 0,
    });

    expect(isFiniteBeta(k.beta)).toBe(false);
    expect(k.isPoint).toBe(true);
  });

  it('preserves half-plane orientation from Euclidean input', () => {
    const k = KocikDisk.fromEuclidean({
      x: 2,
      y: 3,
      r: Number.NEGATIVE_INFINITY,
    });

    expect(k.isHalfPlane).toBe(true);
    expect(k.isOuter).toBe(true);
    expect(k.orientation).toBe(-1);
  });

  it('preserves inner half-plane orientation from Euclidean input', () => {
    const k = KocikDisk.fromEuclidean({
      x: 2,
      y: 3,
      r: Number.POSITIVE_INFINITY,
    });

    expect(k.isHalfPlane).toBe(true);
    expect(k.isOuter).toBe(false);
    expect(k.orientation).toBe(1);
  });

  it('preserves depth from EuclideanDisk', () => {
    const k = KocikDisk.fromEuclidean({
      x: 2,
      y: 3,
      r: 4,
      depth: 7,
    });

    expect(k.depth).toBe(7);
  });

  it('includes depth in EuclideanDisk conversion when present', () => {
    const k = new KocikDisk({ xDot: 1, yDot: 2, beta: 3, depth: 4 });

    expect(k.toEuclideanDisk().depth).toBe(4);
  });

  it('omits depth in EuclideanDisk conversion when absent', () => {
    const k = new KocikDisk({ xDot: 1, yDot: 2, beta: 3 });

    expect(k.toEuclideanDisk().depth).toBeUndefined();
  });

  it('includes orientation in JSON for half-planes', () => {
    const k = new KocikDisk({
      xDot: 1,
      yDot: 2,
      beta: 0,
      orientation: -1,
    });
    const json = k.toJSON();

    expect(json.xDot).toBe('1');
    expect(json.yDot).toBe('2');
    expect(json.beta).toBe('0');
    expect(json.orientation).toBe(-1);
  });

  it('includes depth in JSON when present', () => {
    const k = new KocikDisk({ xDot: 1, yDot: 2, beta: 3, depth: 4 });
    const json = k.toJSON();

    expect(json.xDot).toBe('1');
    expect(json.yDot).toBe('2');
    expect(json.beta).toBe('3');
    expect(json.depth).toBe(4);
  });

  it('round-trips an ordinary disk through JSON', () => {
    const original = new KocikDisk({
      xDot: new Fraction(1, 2),
      yDot: new Fraction(-3, 4),
      beta: new Fraction(2),
      depth: 5,
    });

    const restored = new KocikDisk(original.toJSON());
    expectKocikDiskEquivalent(restored, original);
  });

  it('round-trips a half-plane through JSON', () => {
    const original = new KocikDisk({
      xDot: new Fraction(2),
      yDot: new Fraction(3),
      beta: 0,
      orientation: -1,
      depth: 7,
    });

    const restored = new KocikDisk(original.toJSON());
    expectKocikDiskEquivalent(restored, original);
  });

  it('round-trips a point through JSON', () => {
    const original = new KocikDisk({
      xDot: new Fraction(5),
      yDot: new Fraction(-2),
      beta: Number.POSITIVE_INFINITY,
      depth: 9,
    });

    const restored = new KocikDisk(original.toJSON());
    expectKocikDiskEquivalent(restored, original);
  });
});

describe('KocikDisk special-cases', () => {
  it('returns positive infinite radius for positively oriented half-planes', () => {
    const k = new KocikDisk({ xDot: 2, yDot: 3, beta: 0, orientation: 1 });
    expect(k.r).toBe(Number.POSITIVE_INFINITY);
  });

  it('returns negative infinite radius for negatively oriented half-planes', () => {
    const k = new KocikDisk({ xDot: 2, yDot: 3, beta: 0, orientation: -1 });
    expect(k.r).toBe(Number.NEGATIVE_INFINITY);
  });

  it('returns effective beta = 1 for half-planes', () => {
    const k = new KocikDisk({ xDot: 2, yDot: 3, beta: 0, orientation: -1 });
    expect(k.effectiveBeta).toEqual({ s: 1n, n: 1n, d: 1n });
  });

  it('returns zero radius for points', () => {
    const k = new KocikDisk({ xDot: 2, yDot: 3, beta: Number.POSITIVE_INFINITY });
    if (typeof k.r === 'number') {
      expect(k.r).toBe(0);
    } else if (k.r instanceof Fraction) {
      expect(k.r).toEqual({ s: 1n, n: 0n, d: 1n });
    } else {
      throw new Error('Invalid radius type.');
    }
  });

  it('returns effective beta = 1 for points', () => {
    const k = new KocikDisk({ xDot: 2, yDot: 3, beta: Number.POSITIVE_INFINITY });
    expect(k.effectiveBeta).toEqual({ s: 1n, n: 1n, d: 1n });
  });

  it('uses the special gamma rule for half-planes', () => {
    const k = new KocikDisk({ xDot: 2, yDot: 3, beta: 0, orientation: -1 });
    expect(k.gamma).toEqual({ s: 1n, n: 26n, d: 1n });
  });

  it('uses the special gamma rule for points', () => {
    const k = new KocikDisk({ xDot: 2, yDot: 3, beta: Number.POSITIVE_INFINITY });
    expect(k.gamma).toEqual({ s: 1n, n: 13n, d: 1n });
  });

  it('vectorBeta is zero for half-planes', () => {
    const k = new KocikDisk({ xDot: 2, yDot: 3, beta: 0, orientation: -1 });
    expect(k.vectorBeta).toEqual({ s: 1n, n: 0n, d: 1n });
  });

  it('vectorBeta is 1 for points', () => {
    const k = new KocikDisk({ xDot: 2, yDot: 3, beta: Number.POSITIVE_INFINITY });
    expect(k.vectorBeta).toEqual({ s: 1n, n: 1n, d: 1n });
  });

  it('throws when half-plane orientation is omitted', () => {
    expect(() => new KocikDisk({ xDot: 1, yDot: 2, beta: 0 })).toThrow(
      'Orientation must be specified for half-planes (β=0).',
    );
  });
});

describe('KocikDisk.add', () => {
  it('adds the xDot, yDot, and beta coordinates of two finite disks', () => {
    const a = new KocikDisk({
      xDot: new Fraction(1, 2),
      yDot: new Fraction(1, 3),
      beta: new Fraction(1, 4),
    });

    const b = new KocikDisk({
      xDot: new Fraction(2, 3),
      yDot: new Fraction(3, 5),
      beta: new Fraction(5, 6),
    });

    const result = a.add(b);

    expect(result.xDot.equals(new Fraction(7, 6))).toBe(true);
    expect(result.yDot.equals(new Fraction(14, 15))).toBe(true);
    expect(result.vectorBeta.equals(new Fraction(13, 12))).toBe(true);
    expect(result.isDisk).toBe(true);
  });

  it('preserves exact Fraction arithmetic', () => {
    const a = new KocikDisk({
      xDot: new Fraction(1, 3),
      yDot: new Fraction(1, 7),
      beta: new Fraction(1, 11),
    });

    const b = new KocikDisk({
      xDot: new Fraction(1, 6),
      yDot: new Fraction(2, 7),
      beta: new Fraction(3, 11),
    });

    const result = a.add(b);

    expect(result.xDot.equals(new Fraction(1, 2))).toBe(true);
    expect(result.yDot.equals(new Fraction(3, 7))).toBe(true);
    expect(result.vectorBeta.equals(new Fraction(4, 11))).toBe(true);
  });

  it('adds a finite disk and a half-plane', () => {
    const disk = new KocikDisk({
      xDot: new Fraction(1, 2),
      yDot: new Fraction(1, 3),
      beta: new Fraction(1, 4),
    });

    const halfPlane = new KocikDisk({
      xDot: new Fraction(2),
      yDot: new Fraction(3),
      beta: 0,
      orientation: 1,
    });

    const result = disk.add(halfPlane);

    expect(result.xDot.equals(new Fraction(5, 2))).toBe(true);
    expect(result.yDot.equals(new Fraction(10, 3))).toBe(true);
    expect(result.vectorBeta.equals(new Fraction(1, 4))).toBe(true);
    expect(result.isDisk).toBe(true);
  });

  it('uses vectorBeta = 1 for points during addition', () => {
    const disk = new KocikDisk({
      xDot: new Fraction(1, 2),
      yDot: new Fraction(1, 3),
      beta: new Fraction(1, 4),
    });

    const point = new KocikDisk({
      xDot: new Fraction(2),
      yDot: new Fraction(3),
      beta: Number.POSITIVE_INFINITY,
    });

    const result = disk.add(point);

    expect(result.xDot.equals(new Fraction(5, 2))).toBe(true);
    expect(result.yDot.equals(new Fraction(10, 3))).toBe(true);
    expect(result.vectorBeta.equals(new Fraction(5, 4))).toBe(true);
    expect(result.isDisk).toBe(true);
  });

  it('can produce an outer disk when beta sum is negative', () => {
    const a = new KocikDisk({
      xDot: new Fraction(1),
      yDot: new Fraction(2),
      beta: new Fraction(-3),
    });

    const b = new KocikDisk({
      xDot: new Fraction(4),
      yDot: new Fraction(5),
      beta: new Fraction(1),
    });

    const result = a.add(b);

    expect(result.xDot.equals(new Fraction(5))).toBe(true);
    expect(result.yDot.equals(new Fraction(7))).toBe(true);
    expect(result.vectorBeta.equals(new Fraction(-2))).toBe(true);
    expect(result.orientation).toBe(-1);
    expect(result.isOuter).toBe(true);
  });

  it('throws when beta sum is zero because half-plane orientation is not yet handled', () => {
    const a = new KocikDisk({
      xDot: new Fraction(1),
      yDot: new Fraction(2),
      beta: new Fraction(1),
    });

    const b = new KocikDisk({
      xDot: new Fraction(3),
      yDot: new Fraction(4),
      beta: new Fraction(-1),
    });

    expect(() => a.add(b)).toThrow('Orientation must be specified for half-planes (β=0).');
  });
});

describe('KocikDisk.innerProduct', () => {
  it('inner product has correct signature', () => {
    const k1 = new KocikDisk(WINDOW_LEFT);
    const k2 = new KocikDisk(WINDOW_RIGHT);

    expectClose(
      k1.innerProduct(k2),
      k1.xDot.mul(k2.xDot).add(k1.yDot.mul(k2.yDot)).add(k1.zDot.mul(k2.zDot)).sub(k1.tDot.mul(k2.tDot)),
    );
  });

  it('norm of any disk = DISK_NORM', () => {
    for (const diskInit of WINDOW_DISKS) {
      const k = new KocikDisk(diskInit);
      expectClose(k.innerProduct(k), DISK_NORM);
    }
  });
});

describe('KocikDisk.invert', () => {
  it('inverts an disk (d^2 > 1) in the unit circle', () => {
    const disk = new KocikDisk({
      xDot: new Fraction(2),
      yDot: new Fraction(3),
      beta: new Fraction(4),
    });

    const inversionCircle = UNIT_DISK;

    const inverted = disk.invert(inversionCircle);

    const expectedBeta = disk.gamma.mul(inversionCircle.vectorBeta).mul(inversionCircle.vectorBeta);

    expect(inverted.xDot.equals(disk.xDot)).toBe(true);
    expect(inverted.yDot.equals(disk.yDot)).toBe(true);
    expect(inverted.vectorBeta.equals(expectedBeta)).toBe(true);
    expect(inverted.orientation).toBe(disk.orientation);

    const eDisk = disk.toEuclideanDisk() as EuclideanDiskTest;
    const eInversionCircle = inversionCircle.toEuclideanDisk() as EuclideanDiskTest;
    const expectedEuclidean = invertEuclideanDisk(eDisk, eInversionCircle);

    expect(inverted.x.equals(expectedEuclidean.x)).toBe(true);
    expect(inverted.y.equals(expectedEuclidean.y)).toBe(true);
    expect(scalarEqual(inverted.r, expectedEuclidean.r)).toBe(true);
  });

  it('inverts an disk (d^2 = 1) in the unit circle', () => {
    const disk = new KocikDisk({
      xDot: new Fraction(1),
      yDot: new Fraction(1),
      beta: new Fraction(4),
    });

    const inversionCircle = UNIT_DISK;

    const inverted = disk.invert(inversionCircle);

    const expectedBeta = disk.gamma.mul(inversionCircle.vectorBeta).mul(inversionCircle.vectorBeta);

    expect(inverted.xDot.equals(disk.xDot)).toBe(true);
    expect(inverted.yDot.equals(disk.yDot)).toBe(true);
    expect(inverted.vectorBeta.equals(expectedBeta)).toBe(true);
    expect(inverted.orientation).toBe(disk.orientation);

    const eDisk = disk.toEuclideanDisk() as EuclideanDiskTest;
    const eInversionCircle = inversionCircle.toEuclideanDisk() as EuclideanDiskTest;
    const expectedEuclidean = invertEuclideanDisk(eDisk, eInversionCircle);

    expect(inverted.x.equals(expectedEuclidean.x)).toBe(true);
    expect(inverted.y.equals(expectedEuclidean.y)).toBe(true);
    expect(scalarEqual(inverted.r, expectedEuclidean.r)).toBe(true);
  });

  it('inverts a disk (d^2 < 1) in the unit circle', () => {
    const disk = new KocikDisk({
      xDot: new Fraction(1, 2),
      yDot: new Fraction(2, 3),
      beta: new Fraction(4),
    });

    const inversionCircle = UNIT_DISK;

    const inverted = disk.invert(inversionCircle);

    const expectedBeta = disk.gamma.mul(inversionCircle.vectorBeta).mul(inversionCircle.vectorBeta);

    expect(inverted.xDot.equals(disk.xDot)).toBe(true);
    expect(inverted.yDot.equals(disk.yDot)).toBe(true);
    expect(inverted.vectorBeta.equals(expectedBeta)).toBe(true);
    expect(inverted.orientation).toBe(disk.orientation * -1);

    const eDisk = disk.toEuclideanDisk() as EuclideanDiskTest;
    const eInversionCircle = inversionCircle.toEuclideanDisk() as EuclideanDiskTest;
    const expectedEuclidean = invertEuclideanDisk(eDisk, eInversionCircle);

    expect(inverted.x.equals(expectedEuclidean.x)).toBe(true);
    expect(inverted.y.equals(expectedEuclidean.y)).toBe(true);
    expect(scalarEqual(inverted.r, expectedEuclidean.r, true)).toBe(true);
  });

  it('inverts a disk (d^2 >= 1) through another finite, non-unit, disk centered at the origin', () => {
    const disk = new KocikDisk({
      xDot: new Fraction(2),
      yDot: new Fraction(3),
      beta: new Fraction(4),
    });

    const inversionCircle = UNIT_DISK.resize(2);

    const inverted = disk.invert(inversionCircle);

    const expectedBeta = disk.gamma.mul(inversionCircle.vectorBeta).mul(inversionCircle.vectorBeta);

    expect(inverted.xDot.equals(disk.xDot)).toBe(true);
    expect(inverted.yDot.equals(disk.yDot)).toBe(true);
    expect(inverted.vectorBeta.equals(expectedBeta)).toBe(true);
    expect(inverted.orientation).toBe(disk.orientation);

    const eDisk = disk.toEuclideanDisk() as EuclideanDiskTest;
    const eInversionCircle = inversionCircle.toEuclideanDisk() as EuclideanDiskTest;
    const expectedEuclidean = invertEuclideanDisk(eDisk, eInversionCircle);

    expect(inverted.x.equals(expectedEuclidean.x)).toBe(true);
    expect(inverted.y.equals(expectedEuclidean.y)).toBe(true);
    expect(scalarEqual(inverted.r, expectedEuclidean.r)).toBe(true);
  });

  it('inverts a disk (d^2 < 1) through another finite, non-unit, disk centered at the origin', () => {
    const disk = new KocikDisk({
      xDot: new Fraction(1, 2),
      yDot: new Fraction(1, 3),
      beta: new Fraction(4),
    });

    const inversionCircle = UNIT_DISK.resize(2);

    const inverted = disk.invert(inversionCircle);

    const expectedBeta = disk.gamma.mul(inversionCircle.vectorBeta).mul(inversionCircle.vectorBeta);

    expect(inverted.xDot.equals(disk.xDot)).toBe(true);
    expect(inverted.yDot.equals(disk.yDot)).toBe(true);
    expect(inverted.vectorBeta.equals(expectedBeta)).toBe(true);
    expect(inverted.orientation).toBe(disk.orientation * -1);

    const eDisk = disk.toEuclideanDisk() as EuclideanDiskTest;
    const eInversionCircle = inversionCircle.toEuclideanDisk() as EuclideanDiskTest;
    const expectedEuclidean = invertEuclideanDisk(eDisk, eInversionCircle);

    expect(inverted.x.equals(expectedEuclidean.x)).toBe(true);
    expect(inverted.y.equals(expectedEuclidean.y)).toBe(true);
    expect(scalarEqual(inverted.r, expectedEuclidean.r, true)).toBe(true);
  });

  it('can invert using a negative-beta inversion disk (d^2 >= 1) centered at the origin', () => {
    const disk = new KocikDisk({
      xDot: new Fraction(2),
      yDot: new Fraction(1),
      beta: new Fraction(3),
    });

    const inversionCircle = new KocikDisk({
      xDot: new Fraction(0),
      yDot: new Fraction(0),
      beta: new Fraction(-2),
    });

    const inverted = disk.invert(inversionCircle);

    const expectedBeta = disk.gamma.mul(inversionCircle.vectorBeta).mul(inversionCircle.vectorBeta);

    expect(inverted.xDot.equals(disk.xDot)).toBe(true);
    expect(inverted.yDot.equals(disk.yDot)).toBe(true);
    expect(inverted.vectorBeta.equals(expectedBeta)).toBe(true);
    expect(inverted.orientation).toBe(disk.orientation);

    const eDisk = disk.toEuclideanDisk() as EuclideanDiskTest;
    const eInversionCircle = inversionCircle.toEuclideanDisk() as EuclideanDiskTest;
    const expectedEuclidean = invertEuclideanDisk(eDisk, eInversionCircle);

    expect(inverted.x.equals(expectedEuclidean.x)).toBe(true);
    expect(inverted.y.equals(expectedEuclidean.y)).toBe(true);
    expect(scalarEqual(inverted.r, expectedEuclidean.r)).toBe(true);
  });

  it('can invert using a negative-beta inversion disk (d^2 < 1) centered at the origin', () => {
    const disk = new KocikDisk({
      xDot: new Fraction(2, 3),
      yDot: new Fraction(1, 2),
      beta: new Fraction(3),
    });

    const inversionCircle = new KocikDisk({
      xDot: new Fraction(0),
      yDot: new Fraction(0),
      beta: new Fraction(-2),
    });

    const inverted = disk.invert(inversionCircle);

    const expectedBeta = disk.gamma.mul(inversionCircle.vectorBeta).mul(inversionCircle.vectorBeta);

    expect(inverted.xDot.equals(disk.xDot)).toBe(true);
    expect(inverted.yDot.equals(disk.yDot)).toBe(true);
    expect(inverted.vectorBeta.equals(expectedBeta)).toBe(true);
    expect(inverted.orientation).toBe(disk.orientation * -1);

    const eDisk = disk.toEuclideanDisk() as EuclideanDiskTest;
    const eInversionCircle = inversionCircle.toEuclideanDisk() as EuclideanDiskTest;
    const expectedEuclidean = invertEuclideanDisk(eDisk, eInversionCircle);

    expect(inverted.x.equals(expectedEuclidean.x)).toBe(true);
    expect(inverted.y.equals(expectedEuclidean.y)).toBe(true);
    expect(scalarEqual(inverted.r, expectedEuclidean.r, true)).toBe(true);
  });

  it('inverts a disk (d^2 >= 1) through another finite, non-unit, disk not centered at the origin', () => {
    const disk = new KocikDisk({
      xDot: new Fraction(8),
      yDot: new Fraction(2),
      beta: new Fraction(10),
    });

    const inversionCircle = new KocikDisk({
      xDot: new Fraction(1),
      yDot: new Fraction(1),
      beta: new Fraction(1),
    });

    const inverted = disk.invert(inversionCircle);

    const expectedBeta = disk.gamma.mul(inversionCircle.vectorBeta).mul(inversionCircle.vectorBeta);

    expect(inverted.xDot.equals(disk.xDot)).toBe(false);
    expect(inverted.yDot.equals(disk.yDot)).toBe(false);
    expect(inverted.vectorBeta.equals(expectedBeta)).toBe(true);
    expect(inverted.orientation).toBe(disk.orientation);

    const eDisk = disk.toEuclideanDisk() as EuclideanDiskTest;
    const eInversionCircle = inversionCircle.toEuclideanDisk() as EuclideanDiskTest;
    const expectedEuclidean = invertEuclideanDisk(eDisk, eInversionCircle);

    expect(inverted.x.equals(expectedEuclidean.x)).toBe(true);
    expect(inverted.y.equals(expectedEuclidean.y)).toBe(true);
    expect(scalarEqual(inverted.r, expectedEuclidean.r)).toBe(true);
  });

  // it('compares with Euclidean inversion for many random disks and inversion circles', () => {
  //   for (let i = 0; i < 100; i++) {
  //     const disk: EuclideanDisk = {
  //       x: new Fraction((Math.random() - 0.5) * 10,),
  //       y: new Fraction((Math.random() - 0.5) * 10,),
  //       r: new Fraction((Math.random() * 5 + 0.1) * (Math.random() < 0.5 ? -1 : 1)),
  //     };

  //     const inversionCircle: EuclideanDisk = {
  //       x: new Fraction((Math.random() - 0.5) * 10,),
  //       y: new Fraction((Math.random() - 0.5) * 10,),
  //       r: new Fraction((Math.random() * 5 + 0.1) * (Math.random() < 0.5 ? -1 : 1)),
  //     };

  //     const k = KocikDisk.fromEuclidean(disk);
  //     const c = KocikDisk.fromEuclidean(inversionCircle);

  //     // Skip cases where inversion produces a half-plane, since orientation handling is not implemented yet.
  //     if (k.gamma.mul(c.vectorBeta).mul(c.vectorBeta).equals(0)) {
  //       continue;
  //     }

  //     const inverted = k.invert(c).toEuclideanDisk() as EuclideanDiskTest;
  //     const expected = invertEuclideanDisk(
  //       disk as EuclideanDiskTest,
  //       inversionCircle as EuclideanDiskTest
  //     );

  //     expect(inverted.x).equals(expected.x);
  //     // expect(inverted.y).equals(expected.y);
  //     expect(inverted.r).equals(expected.r);

  //     // expectDiskClose(inverted, expected);
  //   }
  // });

  it('throws when inversion produces a half-plane', () => {
    const disk = new KocikDisk({
      xDot: new Fraction(1),
      yDot: new Fraction(0),
      beta: new Fraction(1),
    });

    // gamma = (1^2 + 0^2 - 1) / 1 = 0,
    // so newBeta = 0.
    const inversionCircle = new KocikDisk({
      xDot: new Fraction(0),
      yDot: new Fraction(0),
      beta: new Fraction(1),
    });

    expect(() => disk.invert(inversionCircle)).toThrow(
      'Inversion resulted in a half-plane, but orientation handling is not implemented yet.',
    );
  });
});

// Reference: Kocik, "Geometry of inversions" (Chapter 8).
//   Definition (1.1):      |OP| |OP'| = R^2, with O the center of the inversion circle.
//   Proposition 12 (2.1):  d' = d R^2 / (d^2 - r^2),  r' = r R^2 / (d^2 - r^2),
//                          with d measured from O. r' keeps its sign, so the
//                          orientation flips when the center O lies inside the disk.
describe('KocikDisk.invert (Kocik Chapter 8)', () => {
  const euclid = (x: Scalar, y: Scalar, r: Scalar) => KocikDisk.fromEuclidean({ x, y, r });

  function expectSameDisk(actual: KocikDisk, expected: KocikDisk) {
    expect(actual.xDot.equals(expected.xDot)).toBe(true);
    expect(actual.yDot.equals(expected.yDot)).toBe(true);
    expect(actual.vectorBeta.equals(expected.vectorBeta)).toBe(true);
    expect(actual.orientation).toBe(expected.orientation);
  }

  // Formula (2.1), signed, written directly in Euclidean terms.
  function invertByProposition12(disk: KocikDisk, circle: KocikDisk): KocikDisk {
    const dx = disk.x.sub(circle.x);
    const dy = disk.y.sub(circle.y);
    const r = toFraction(disk.r);
    const R = toFraction(circle.r);
    const scale = R.mul(R).div(dx.mul(dx).add(dy.mul(dy)).sub(r.mul(r)));

    return euclid(circle.x.add(dx.mul(scale)), circle.y.add(dy.mul(scale)), r.mul(scale));
  }

  function countTangentPairs(disks: KocikDisk[]): number {
    let count = 0;
    for (let i = 0; i < disks.length; i++) {
      for (let j = i + 1; j < disks.length; j++) {
        if (disks[i].isTangentTo(disks[j])) count++;
      }
    }
    return count;
  }

  const windowSeed = [WINDOW_MAIN, WINDOW_LEFT, WINDOW_RIGHT, WINDOW_TOP].map((data) => new KocikDisk(data));

  it('solves Problem 5: two tangent unit circles inverted through each other', () => {
    // A: center (1, 1), r = 1.  B: center (3, 1), r = 1.
    // By (2.1) with d = 2, r = R = 1: d' = 2/3 and r' = 1/3.
    const a = euclid(1, 1, 1);
    const b = euclid(3, 1, 1);

    expectSameDisk(b.invert(a), euclid(new Fraction(5, 3), 1, new Fraction(1, 3)));
    expectSameDisk(a.invert(b), euclid(new Fraction(7, 3), 1, new Fraction(1, 3)));
  });

  it('leaves a circle perpendicular to the inversion circle unchanged (Proposition 6)', () => {
    // d^2 = R^2 + r^2 with d = 5, R = 3, r = 4.
    const inversionCircle = euclid(2, 3, 3);
    const disk = euclid(7, 3, 4);

    expect(disk.isPerpendicularTo(inversionCircle)).toBe(true);
    expectSameDisk(disk.invert(inversionCircle), disk);
  });

  it('preserves tangency through an off-origin inversion circle (Corollary 11)', () => {
    const inversionCircle = new KocikDisk({
      xDot: new Fraction(7, 2),
      yDot: new Fraction(1, 3),
      beta: new Fraction(5, 4),
    });

    expect(countTangentPairs(windowSeed)).toBe(6);
    expect(countTangentPairs(windowSeed.map((disk) => disk.invert(inversionCircle)))).toBe(6);
  });

  it('is an involution: inverting twice returns the original disk', () => {
    const inversionCircle = euclid(new Fraction(-3, 2), new Fraction(5, 7), new Fraction(4, 3));
    const disks = [
      euclid(8, 2, 1),
      euclid(new Fraction(1, 3), new Fraction(-2, 5), new Fraction(7, 4)),
      euclid(-1, 1, -6),
    ];

    for (const disk of disks) {
      expectSameDisk(disk.invert(inversionCircle).invert(inversionCircle), disk);
    }
  });

  it('flips the orientation of a disk inverted through itself', () => {
    // Same circle, negated signed radius. The quandle axiom A∘A = A of
    // Problem 7 therefore holds for circles, not for oriented disks.
    const disk = euclid(1, 1, 1);
    const inverted = disk.invert(disk);

    expect(inverted.x.equals(disk.x)).toBe(true);
    expect(inverted.y.equals(disk.y)).toBe(true);
    expect(scalarEqual(inverted.r, disk.r, true)).toBe(true);
    expect(inverted.orientation).toBe(-1);
  });

  it('throws when the disk passes through an off-origin inversion center', () => {
    // Center (5, 2), r = 3 passes through (2, 2), the center of the inversion circle.
    const inversionCircle = euclid(2, 2, 1);
    const disk = euclid(5, 2, 3);

    expect(() => disk.invert(inversionCircle)).toThrow(
      'Inversion resulted in a half-plane, but orientation handling is not implemented yet.',
    );
  });

  it('matches formula (2.1) on a fixed corpus of rational disks and inversion circles', () => {
    // Deterministic generator, so a failure is reproducible.
    let state = 20261109;
    const next = () => {
      state = (state * 1103515245 + 12345) % 2147483648;
      return state / 2147483648;
    };
    const rational = () => new Fraction(Math.floor(next() * 41) - 20, 1 + Math.floor(next() * 6));

    let compared = 0;
    for (let i = 0; i < 300; i++) {
      const r = rational();
      const R = rational();
      if (r.equals(0) || R.equals(0)) continue;

      const disk = euclid(rational(), rational(), r);
      const inversionCircle = euclid(rational(), rational(), R);

      // Skip disks through the inversion center: their image is a half-plane.
      const dx = disk.x.sub(inversionCircle.x);
      const dy = disk.y.sub(inversionCircle.y);
      if (dx.mul(dx).add(dy.mul(dy)).equals(r.mul(r))) continue;

      expectSameDisk(disk.invert(inversionCircle), invertByProposition12(disk, inversionCircle));
      compared++;
    }

    expect(compared).toBeGreaterThan(250);
  });
});

describe('KocikDisk.invert of a point', () => {
  const point = (x: number | string, y: number | string, depth?: number) =>
    new KocikDisk({ xDot: x, yDot: y, beta: Number.POSITIVE_INFINITY, depth });

  it('moves a point to r²/d on the ray from the center', () => {
    const image = point(2, 0).invert(UNIT_DISK);
    expect(image.isPoint).toBe(true);
    expectEqual(image.x, new Fraction(1, 2));
    expectEqual(image.y, new Fraction(0));

    const circle = KocikDisk.fromEuclidean({ x: 3, y: 1, r: 2 });
    const off = point(5, -2, 4).invert(circle);
    expectEqual(off.x, new Fraction(47, 13));
    expectEqual(off.y, new Fraction(1, 13));
    expect(off.depth).toBe(4);
    expect(off.invert(circle).packingDiskKey).toBe(point(5, -2).packingDiskKey);
  });

  it('leaves a point on the circle where it is', () => {
    expect(point(0, 1).invert(UNIT_DISK).packingDiskKey).toBe(point(0, 1).packingDiskKey);
  });

  it('refuses the center of inversion', () => {
    const circle = KocikDisk.fromEuclidean({ x: 3, y: 1, r: 2 });
    expect(() => point(3, 1).invert(circle)).toThrow('center of inversion');
  });
});

describe('KocikDisk.resize', () => {
  it('scales an ordinary disk by a number', () => {
    const disk = KocikDisk.fromEuclidean({
      x: 2,
      y: -3,
      r: 4,
      depth: 5,
    });

    const scaled = disk.resize(2);

    expectEqual(scaled.xDot, disk.xDot.mul(2));
    expectEqual(scaled.yDot, disk.yDot.mul(2));
    expectEqual(scaled.vectorBeta, disk.vectorBeta.mul(2));
    expect(scaled.orientation).toBe(disk.orientation);
    expect(scaled.depth).toBe(disk.depth);
    expect(scaled.isDisk).toBe(true);
    expect(scaled.isHalfPlane).toBe(false);
    expect(scaled.isPoint).toBe(false);
  });

  it('scales an ordinary disk by a Fraction', () => {
    const disk = KocikDisk.fromEuclidean({
      x: 2,
      y: 4,
      r: -6,
    });

    const factor = new Fraction(3, 2);
    const scaled = disk.resize(factor);

    expectEqual(scaled.xDot, disk.xDot.mul(factor));
    expectEqual(scaled.yDot, disk.yDot.mul(factor));
    expectEqual(scaled.vectorBeta, disk.vectorBeta.mul(factor));
    expect(scaled.orientation).toBe(disk.orientation);
    expect(scaled.isOuter).toBe(disk.isOuter);
  });

  it('preserves Euclidean center and scales Euclidean radius for ordinary disks', () => {
    const originalEuclidean: EuclideanDisk = {
      x: 3,
      y: -2,
      r: 5,
    };

    const disk = KocikDisk.fromEuclidean(originalEuclidean);
    const scaled = disk.resize(2);
    const scaledEuclidean = scaled.toEuclideanDisk();

    expectClose(scaledEuclidean.x, originalEuclidean.x);
    expectClose(scaledEuclidean.y, originalEuclidean.y);
    expectClose(scaledEuclidean.r, new Fraction(originalEuclidean.r).div(2));
  });

  it('keeps a half-plane a half-plane under scaling', () => {
    const halfPlane = new KocikDisk({
      xDot: 2,
      yDot: 3,
      beta: 0,
      orientation: -1,
      depth: 7,
    });

    const scaled = halfPlane.resize(5);

    expect(scaled.isHalfPlane).toBe(true);
    expect(scaled.isDisk).toBe(false);
    expect(scaled.isPoint).toBe(false);

    // A half-plane has no curvature to change, so it stays where it is.
    expectEqual(scaled.xDot, halfPlane.xDot);
    expectEqual(scaled.yDot, halfPlane.yDot);
    expectEqual(scaled.vectorBeta, new Fraction(0));
    expect(scaled.orientation).toBe(halfPlane.orientation);
    expect(scaled.depth).toBe(halfPlane.depth);
  });

  it('keeps a point a point under scaling', () => {
    const point = KocikDisk.fromEuclidean({
      x: 2,
      y: 3,
      r: 0,
      depth: 9,
    });

    const scaled = point.resize(new Fraction(4, 3));

    expect(scaled.isPoint).toBe(true);
    expect(scaled.isDisk).toBe(false);
    expect(scaled.isHalfPlane).toBe(false);

    // resize keeps the center, and a point is only a center.
    expectEqual(scaled.xDot, point.xDot);
    expectEqual(scaled.yDot, point.yDot);
    expect(scaled.beta).toBe(null);
    expect(scaled.orientation).toBe(point.orientation);
    expect(scaled.depth).toBe(point.depth);
  });

  it('preserves outer orientation when scaling an outer disk', () => {
    const disk = KocikDisk.fromEuclidean({
      x: 1,
      y: 1,
      r: -2,
    });

    const scaled = disk.resize(3);

    expect(scaled.isOuter).toBe(true);
    expect(scaled.orientation).toBe(-1);
  });
});

describe('KocikDisk.sub', () => {
  it('subtracts the xDot, yDot, and beta coordinates of two finite disks', () => {
    const a = new KocikDisk({
      xDot: new Fraction(5, 6),
      yDot: new Fraction(7, 8),
      beta: new Fraction(3, 4),
    });

    const b = new KocikDisk({
      xDot: new Fraction(1, 3),
      yDot: new Fraction(1, 4),
      beta: new Fraction(1, 2),
    });

    const result = a.sub(b);

    expect(result.xDot.equals(new Fraction(1, 2))).toBe(true);
    expect(result.yDot.equals(new Fraction(5, 8))).toBe(true);
    expect(result.vectorBeta.equals(new Fraction(1, 4))).toBe(true);
    expect(result.isDisk).toBe(true);
  });

  it('preserves exact Fraction arithmetic', () => {
    const a = new KocikDisk({
      xDot: new Fraction(5, 6),
      yDot: new Fraction(5, 7),
      beta: new Fraction(8, 11),
    });

    const b = new KocikDisk({
      xDot: new Fraction(1, 6),
      yDot: new Fraction(2, 7),
      beta: new Fraction(3, 11),
    });

    const result = a.sub(b);

    expect(result.xDot.equals(new Fraction(2, 3))).toBe(true);
    expect(result.yDot.equals(new Fraction(3, 7))).toBe(true);
    expect(result.vectorBeta.equals(new Fraction(5, 11))).toBe(true);
  });

  it('subtracts a half-plane using β = 0', () => {
    const disk = new KocikDisk({
      xDot: new Fraction(5),
      yDot: new Fraction(7),
      beta: new Fraction(3),
    });

    const halfPlane = new KocikDisk({
      xDot: new Fraction(2),
      yDot: new Fraction(4),
      beta: 0,
      orientation: 1,
    });

    const result = disk.sub(halfPlane);

    expect(result.xDot.equals(new Fraction(3))).toBe(true);
    expect(result.yDot.equals(new Fraction(3))).toBe(true);
    expect(result.vectorBeta.equals(new Fraction(3))).toBe(true);
    expect(result.isDisk).toBe(true);
  });

  it('uses vectorBeta = 1 for points during subtraction', () => {
    const disk = new KocikDisk({
      xDot: new Fraction(5),
      yDot: new Fraction(7),
      beta: new Fraction(3),
    });

    const point = new KocikDisk({
      xDot: new Fraction(2),
      yDot: new Fraction(4),
      beta: Number.POSITIVE_INFINITY,
    });

    const result = disk.sub(point);

    expect(result.xDot.equals(new Fraction(3))).toBe(true);
    expect(result.yDot.equals(new Fraction(3))).toBe(true);
    expect(result.vectorBeta.equals(new Fraction(2))).toBe(true);
    expect(result.isDisk).toBe(true);
  });

  it('can produce an outer disk when beta difference is negative', () => {
    const a = new KocikDisk({
      xDot: new Fraction(1),
      yDot: new Fraction(2),
      beta: new Fraction(1),
    });

    const b = new KocikDisk({
      xDot: new Fraction(4),
      yDot: new Fraction(5),
      beta: new Fraction(3),
    });

    const result = a.sub(b);

    expect(result.xDot.equals(new Fraction(-3))).toBe(true);
    expect(result.yDot.equals(new Fraction(-3))).toBe(true);
    expect(result.vectorBeta.equals(new Fraction(-2))).toBe(true);
    expect(result.orientation).toBe(-1);
    expect(result.isOuter).toBe(true);
  });

  it('throws when beta difference is zero because half-plane orientation is not yet handled', () => {
    const a = new KocikDisk({
      xDot: new Fraction(1),
      yDot: new Fraction(2),
      beta: new Fraction(3),
    });

    const b = new KocikDisk({
      xDot: new Fraction(4),
      yDot: new Fraction(5),
      beta: new Fraction(3),
    });

    expect(() => a.sub(b)).toThrow('Orientation must be specified for half-planes (β=0).');
  });
});

describe('KocikDisk.translate', () => {
  it('translates a finite disk by numeric offsets', () => {
    const disk = KocikDisk.fromEuclidean({
      x: 2,
      y: 3,
      r: 4,
    });

    const translated = disk.translate(5, -2);

    expect(translated.x.equals(new Fraction(7))).toBe(true);
    expect(translated.y.equals(new Fraction(1))).toBe(true);
    expect(translated.r instanceof Fraction && translated.r.equals(4)).toBe(true);
    expect(translated.orientation).toBe(disk.orientation);
    expect(translated.isDisk).toBe(true);
  });

  it('translates a finite disk by Fraction offsets exactly', () => {
    const disk = KocikDisk.fromEuclidean({
      x: new Fraction(1, 2),
      y: new Fraction(3, 4),
      r: new Fraction(5, 6),
    });

    const translated = disk.translate(new Fraction(2, 3), new Fraction(-1, 4));

    expect(translated.x.equals(new Fraction(7, 6))).toBe(true);
    expect(translated.y.equals(new Fraction(1, 2))).toBe(true);
    expect(translated.r instanceof Fraction && translated.r.equals(new Fraction(5, 6))).toBe(true);
  });

  it('updates xDot and yDot using effectiveBeta', () => {
    const disk = new KocikDisk({
      xDot: new Fraction(1, 2),
      yDot: new Fraction(1, 3),
      beta: new Fraction(1, 4),
    });

    const translated = disk.translate(2, 3);

    expect(translated.xDot.equals(new Fraction(1))).toBe(true); // 1/2 + 2*(1/4)
    expect(translated.yDot.equals(new Fraction(13, 12))).toBe(true); // 1/3 + 3*(1/4)
    expect(translated.vectorBeta.equals(disk.vectorBeta)).toBe(true);
  });

  it('preserves negative orientation for outer disks', () => {
    const disk = KocikDisk.fromEuclidean({
      x: 2,
      y: 3,
      r: -4,
    });

    const translated = disk.translate(1, 1);

    expect(translated.orientation).toBe(-1);
    expect(translated.isOuter).toBe(true);
    expect(translated.r instanceof Fraction && translated.r.equals(new Fraction(-4))).toBe(true);
    expect(translated.x.equals(new Fraction(3))).toBe(true);
    expect(translated.y.equals(new Fraction(4))).toBe(true);
  });

  it('keeps a half-plane a half-plane under translation', () => {
    const halfPlane = KocikDisk.fromEuclidean({
      x: 2,
      y: 3,
      r: Number.POSITIVE_INFINITY,
    });

    const translated = halfPlane.translate(5, -2);

    expect(translated.isHalfPlane).toBe(true);
    expect(translated.orientation).toBe(1);
    expect(translated.x.equals(new Fraction(7))).toBe(true);
    expect(translated.y.equals(new Fraction(1))).toBe(true);
    expect(translated.r).toBe(Number.POSITIVE_INFINITY);
  });

  it('keeps a negatively oriented half-plane negative under translation', () => {
    const halfPlane = KocikDisk.fromEuclidean({
      x: 2,
      y: 3,
      r: Number.NEGATIVE_INFINITY,
    });

    expect(halfPlane.isHalfPlane).toBe(true);

    const translated = halfPlane.translate(5, -2);

    expect(translated.isHalfPlane).toBe(true);
    expect(translated.orientation).toBe(-1);
    expect(translated.x.equals(new Fraction(7))).toBe(true);
    expect(translated.y.equals(new Fraction(1))).toBe(true);
    expect(translated.r).toBe(Number.NEGATIVE_INFINITY);
  });

  it.each([Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY])(
    'moves a half-plane of radius %s and comes back',
    (r) => {
      const halfPlane = KocikDisk.fromEuclidean({ x: 2, y: 3, r });

      expectEqual(halfPlane.x, new Fraction(2));
      expectEqual(halfPlane.y, new Fraction(3));
      expect(halfPlane.translate(0, 0).packingDiskKey).toBe(halfPlane.packingDiskKey);

      const moved = halfPlane.translate(5, -2);
      expectEqual(moved.x, new Fraction(7));
      expectEqual(moved.y, new Fraction(1));
      expect(moved.r).toBe(r);
      expect(moved.translate(-5, 2).packingDiskKey).toBe(halfPlane.packingDiskKey);
      expect(halfPlane.translate(1, 1).translate(4, -3).packingDiskKey).toBe(moved.packingDiskKey);
    },
  );

  it('keeps a point a point under translation', () => {
    const point = KocikDisk.fromEuclidean({
      x: 2,
      y: 3,
      r: 0,
    });

    const translated = point.translate(5, -2);

    expect(translated.isPoint).toBe(true);
    expect(translated.x.equals(new Fraction(7))).toBe(true);
    expect(translated.y.equals(new Fraction(1))).toBe(true);
    expect(translated.r instanceof Fraction && translated.r.equals(0)).toBe(true);
  });

  it('preserves depth under translation', () => {
    const disk = KocikDisk.fromEuclidean({ x: 1, y: 2, r: 3, depth: 4 });
    expect(disk.translate(1, 1).depth).toBe(4);
  });
});

describe('KocikDisk geometric consistency', () => {
  it('classifies a finite disk', () => {
    const k = new KocikDisk({ xDot: 1, yDot: 2, beta: 3 });
    expect(k.isDisk).toBe(true);
    expect(k.isHalfPlane).toBe(false);
    expect(k.isPoint).toBe(false);
    expect(k.geometry).toBe('disk');
  });

  it('classifies a half-plane', () => {
    const k = new KocikDisk({ xDot: 1, yDot: 2, beta: 0, orientation: -1 });
    expect(k.isDisk).toBe(false);
    expect(k.isHalfPlane).toBe(true);
    expect(k.isPoint).toBe(false);
    expect(k.geometry).toBe('half-plane');
  });

  it('classifies a point', () => {
    const k = new KocikDisk({ xDot: 1, yDot: 2, beta: Number.POSITIVE_INFINITY });
    expect(k.isDisk).toBe(false);
    expect(k.isHalfPlane).toBe(false);
    expect(k.isPoint).toBe(true);
    expect(k.geometry).toBe('point');
  });

  it('perpendicular disks', () => {
    const k1 = new KocikDisk({ xDot: 0, yDot: 0, beta: 1 });
    const k2 = new KocikDisk({ xDot: 1, yDot: 1, beta: 1 });

    expect(k1.isPerpendicularTo(k2)).toBe(true);
  });

  it('tangent disks indentified correctly', () => {
    const k1 = new KocikDisk(WINDOW_LEFT);
    const k2 = new KocikDisk(WINDOW_BOTTOM);

    expect(k1.isTangentTo(k2)).toBe(true);
  });

  it('tangent half-plane & disk indentified correctly', () => {
    const halfPlane = new KocikDisk({ xDot: 0, yDot: 1, beta: 0, orientation: -1 });
    const disk = new KocikDisk({ xDot: 0, yDot: 0, beta: 1 });

    expect(halfPlane.isTangentTo(disk)).toBe(true);
  });

  it('tangent point & disk indentified correctly', () => {
    let point = new KocikDisk({ xDot: 1, yDot: 0, beta: Number.POSITIVE_INFINITY });
    const disk = new KocikDisk({ xDot: 0, yDot: 0, beta: 1 });

    expect(point.isPerpendicularTo(disk)).toBe(true);
    expect(point.isTangentTo(disk)).toBe(true);
    expect(disk.isTangentTo(point)).toBe(true);

    point = new KocikDisk({ xDot: -1, yDot: 0, beta: Number.POSITIVE_INFINITY });
    expect(point.isPerpendicularTo(disk)).toBe(true);
    expect(point.isTangentTo(disk)).toBe(true);
    expect(disk.isTangentTo(point)).toBe(true);

    point = new KocikDisk({ xDot: 0, yDot: 1, beta: Number.POSITIVE_INFINITY });
    expect(point.isPerpendicularTo(disk)).toBe(true);
    expect(point.isTangentTo(disk)).toBe(true);
    expect(disk.isTangentTo(point)).toBe(true);

    point = new KocikDisk({ xDot: 0, yDot: -1, beta: Number.POSITIVE_INFINITY });
    expect(point.isPerpendicularTo(disk)).toBe(true);
    expect(point.isTangentTo(disk)).toBe(true);
    expect(disk.isTangentTo(point)).toBe(true);
  });

  it('center point & disk indentified correctly', () => {
    const point = new KocikDisk({ xDot: 1, yDot: 1, beta: Number.POSITIVE_INFINITY });
    const disk = new KocikDisk({ xDot: 1, yDot: 1, beta: 1 });

    expect(disk.innerProduct(point)).toEqual(DISK_POINT_CENTER);
  });

  it('point inside disk has inner product > DISK_PERPENDICULAR', () => {
    const point = new KocikDisk({ xDot: '1/2', yDot: '1/2', beta: Number.POSITIVE_INFINITY });
    const disk = new KocikDisk({ xDot: 1, yDot: 1, beta: 1 });

    expect(disk.innerProduct(point).valueOf()).toBeGreaterThan(DISK_PERPENDICULAR.valueOf());
  });

  it('point outside disk has inner product < DISK_PERPENDICULAR', () => {
    const point = new KocikDisk({ xDot: 2, yDot: 2, beta: Number.POSITIVE_INFINITY });
    const disk = new KocikDisk({ xDot: 1, yDot: 1, beta: 1 });

    expect(disk.innerProduct(point).valueOf()).toBeLessThan(DISK_PERPENDICULAR.valueOf());
  });

  it('conjugate disks indentified correctly', () => {
    const k1 = new KocikDisk(WINDOW_MAIN);
    const k2 = new KocikDisk(WINDOW_LEFT_RIGHT_TOP_CONJUGATE);

    expect(k1.isDescartesConjugateOf(k2)).toBe(true);
  });

  it('point of tangency is correct for tangent disks', () => {
    const k1 = new KocikDisk({ xDot: 3, yDot: 4, beta: 6 });
    const k2 = new KocikDisk({ xDot: 5, yDot: 12, beta: 14 });

    expect(k1.isTangentTo(k2)).toBe(true);

    const point = k1.pointOfTangencyWith(k2);

    expect(point).not.toBeNull();
    expectClose(point!.x, 0.4);
    expectClose(point!.y, 0.8);
  });

  it('point of tangency is null for non-tangent disks', () => {
    const k1 = new KocikDisk(WINDOW_MAIN);
    const k2 = new KocikDisk(WINDOW_LEFT_RIGHT_TOP_CONJUGATE);

    expect(k1.isTangentTo(k2)).toBe(false);

    const point = k1.pointOfTangencyWith(k2);

    expect(point).toBeNull();
  });

  it('point of tangency for tangent disks when one is a point', () => {
    const point = new KocikDisk({ xDot: 0, yDot: 0, beta: Number.POSITIVE_INFINITY });
    const disk = new KocikDisk(WINDOW_LEFT);

    let pointOfTangency = point.pointOfTangencyWith(disk);

    let x = pointOfTangency?.x;
    let y = pointOfTangency?.y;

    expect(pointOfTangency).not.toBeNull();
    expect(x!.equals(point.x)).toBe(true);
    expect(y!.equals(point.y)).toBe(true);

    pointOfTangency = disk.pointOfTangencyWith(point);

    x = pointOfTangency?.x;
    y = pointOfTangency?.y;

    expect(pointOfTangency).not.toBeNull();
    expect(x!.equals(point.x)).toBe(true);
    expect(y!.equals(point.y)).toBe(true);
  });

  it('point of tangency is null for tangent disks when one is a half-plane', () => {
    const k1 = new KocikDisk({ xDot: 0, yDot: 0, beta: 0, orientation: -1 });
    const k2 = new KocikDisk(WINDOW_LEFT);

    const point = k1.pointOfTangencyWith(k2);

    expect(point).toBeNull();
  });
});
