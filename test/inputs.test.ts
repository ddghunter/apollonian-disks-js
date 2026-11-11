/**
 * The input contract: a JavaScript number is accepted only when it is a safe
 * integer. Anything else must come as a Fraction or a rational string, so the
 * library never has to guess what value a binary approximation stood for.
 */
import Fraction from 'fraction.js';
import { describe, expect, it } from 'vitest';

import { KocikDisk } from '../src/disks';
import { complexScale } from '../src/math';
import { ApollonianPacking } from '../src/packing';
import type { KocikDiskData } from '../src/types';
import { WINDOW_LEFT, WINDOW_MAIN, WINDOW_RIGHT, WINDOW_TOP } from './data';

const windowSeed: KocikDiskData[] = [WINDOW_MAIN, WINDOW_LEFT, WINDOW_RIGHT, WINDOW_TOP];
const INEXACT = 'is not an exact input';
const disk = () => new KocikDisk({ xDot: 3, yDot: 4, beta: 2 });

describe('inexact numbers are rejected', () => {
  it.each([0.1, 1 / 3, -2.5, 1e-7, 2 ** 53, -(2 ** 53), 1e21, Number.MAX_VALUE, Number.MIN_VALUE])(
    'rejects %s as a coordinate',
    (value) => {
      expect(() => new KocikDisk({ xDot: value, yDot: 0, beta: 1 })).toThrow(INEXACT);
      expect(() => new KocikDisk({ xDot: 0, yDot: value, beta: 1 })).toThrow(INEXACT);
      expect(() => new KocikDisk({ xDot: 0, yDot: 0, beta: value })).toThrow(INEXACT);
    },
  );

  it('names the value and says what to pass instead', () => {
    expect(() => new KocikDisk({ xDot: 0.1, yDot: 0, beta: 1 })).toThrow(
      'The number 0.1 is not an exact input; pass a safe integer, a Fraction, or a rational string such as "1/10".',
    );
  });

  it('rejects them in fromEuclidean', () => {
    expect(() => KocikDisk.fromEuclidean({ x: 1.5, y: 0, r: 1 })).toThrow(INEXACT);
    expect(() => KocikDisk.fromEuclidean({ x: 0, y: -2.25, r: 1 })).toThrow(INEXACT);
    expect(() => KocikDisk.fromEuclidean({ x: 0, y: 0, r: 0.5 })).toThrow(INEXACT);
  });

  it('rejects them in transformations', () => {
    const circle = new KocikDisk({ xDot: 0, yDot: 0, beta: 1 });

    expect(() => disk().translate(0.1, 0)).toThrow(INEXACT);
    expect(() => disk().translate(0, 0.1)).toThrow(INEXACT);
    expect(() => disk().resize(1.5)).toThrow(INEXACT);
    expect(() => disk().dilate(1.5)).toThrow(INEXACT);
    expect(() => disk().dilate(2, { x: 0.5, y: 0 })).toThrow(INEXACT);
    expect(disk().invert(circle).isDisk).toBe(true);
  });

  it('rejects them as limits and packing arguments, changing nothing', () => {
    const packing = new ApollonianPacking(windowSeed, { maxDepth: 1 });
    const before = JSON.stringify(packing);

    expect(() => new ApollonianPacking(windowSeed, { maxCurvature: 10.5 })).toThrow(INEXACT);
    const curved = new ApollonianPacking(windowSeed, { maxCurvature: 10 });
    expect(() => curved.generate({ maxCurvature: 10.5 })).toThrow(INEXACT);
    expect(() => curved.generateBatch({ maxCurvature: 10.5 })).toThrow(INEXACT);
    expect(() => packing.dilate(1.5)).toThrow(INEXACT);
    expect(() => packing.dilate(2, { x: 0, y: 0.25 })).toThrow(INEXACT);
    expect(JSON.stringify(packing)).toBe(before);
  });

  it('rejects them in seeds', () => {
    const seed = [{ xDot: 0.5, yDot: 0, beta: 1 }, WINDOW_LEFT, WINDOW_RIGHT];

    expect(() => new ApollonianPacking(seed, { maxDepth: 1 })).toThrow(INEXACT);
  });

  it('rejects them in exported math helpers', () => {
    const z = { re: new Fraction(1), im: new Fraction(2) };

    expect(() => complexScale(z, 0.5)).toThrow(INEXACT);
    expect(complexScale(z, 2).im.equals(4)).toBe(true);
  });
});

describe('exact inputs are accepted', () => {
  it.each([0, -0, 1, -7, 2 ** 53 - 1, -(2 ** 53 - 1)])('accepts the safe integer %s', (value) => {
    const k = new KocikDisk({ xDot: value, yDot: 0, beta: 1 });

    expect(k.xDot.equals(new Fraction(BigInt(value)))).toBe(true);
  });

  it('takes the same value from a Fraction, a string and an integer', () => {
    const fromFraction = new KocikDisk({ xDot: new Fraction(1, 10), yDot: new Fraction(6, 2), beta: new Fraction(2) });
    const fromString = new KocikDisk({ xDot: '1/10', yDot: '3', beta: '2' });

    expect(fromString.packingDiskKey).toBe(fromFraction.packingDiskKey);
    expect(fromString.xDot.equals(new Fraction(1, 10))).toBe(true);
    expect(new KocikDisk({ xDot: 0, yDot: 3, beta: 2 }).yDot.equals(fromString.yDot)).toBe(true);
  });

  it('accepts strings and Fractions everywhere a number was rejected', () => {
    const packing = new ApollonianPacking(windowSeed, { maxCurvature: '21/2' });
    packing.generate({ maxCurvature: new Fraction(21, 2) });

    expect(KocikDisk.fromEuclidean({ x: '3/2', y: '-9/4', r: '1/2' }).vectorBeta.equals(2)).toBe(true);
    expect(disk().translate('1/10', new Fraction(1, 3)).isDisk).toBe(true);
    expect(disk().resize('3/2').vectorBeta.equals(3)).toBe(true);
    expect(disk().dilate('3/2', { x: '1/2', y: 0 }).vectorBeta.equals(new Fraction(4, 3))).toBe(true);
    // Curvatures up to 10.5 in the window packing: -1, 2, 2, 3, 3, 6 x4.
    expect(packing.numDisks).toBe(9);
    expect(() => packing.dilate('3/2', { x: 0, y: '1/4' })).not.toThrow();
  });

  it('still gives infinities their existing meanings', () => {
    expect(new KocikDisk({ xDot: 0, yDot: 0, beta: Number.POSITIVE_INFINITY }).isPoint).toBe(true);
    expect(KocikDisk.fromEuclidean({ x: 2, y: 3, r: Number.POSITIVE_INFINITY }).isHalfPlane).toBe(true);
    expect(KocikDisk.fromEuclidean({ x: 2, y: 3, r: 0 }).isPoint).toBe(true);
  });

  it('still rejects NaN and infinite coordinates with their own errors', () => {
    expect(() => new KocikDisk({ xDot: Number.NaN, yDot: 0, beta: 1 })).toThrow('must be a finite number');
    expect(() => new KocikDisk({ xDot: Number.POSITIVE_INFINITY, yDot: 0, beta: 1 })).toThrow(
      'must be a finite number',
    );
    expect(() => new KocikDisk({ xDot: 0, yDot: 0, beta: Number.NaN })).toThrow('must not be NaN');
    expect(() => disk().translate(Number.NaN, 0)).toThrow('cannot be converted to an exact rational');
  });
});
