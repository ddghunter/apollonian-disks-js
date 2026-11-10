/**
 * No exact value may be longer than MAX_RATIONAL_LENGTH characters when
 * written as a rational string. The limit is checked where values are parsed
 * and where they are written, and an operation that would break it changes
 * nothing.
 */
import { describe, expect, it } from 'vitest';

import {
  ApollonianPacking,
  Fraction,
  MAX_RATIONAL_LENGTH,
  formatRational,
  parseRational,
  processPackingFaces,
} from '../src';
import { KocikDisk } from '../src/disks';
import type { KocikDiskData, PackingWorkerResult } from '../src/types';
import { WINDOW_LEFT, WINDOW_MAIN, WINDOW_RIGHT, WINDOW_TOP } from './data';

const windowSeed: KocikDiskData[] = [WINDOW_MAIN, WINDOW_LEFT, WINDOW_RIGHT, WINDOW_TOP];
const OVER_LIMIT = /limit is 1024/;
const powerOfTen = (exponent: number) => `1${'0'.repeat(exponent)}`;
const tiny = `1/${powerOfTen(600)}`;
const sortedKeys = (packing: ApollonianPacking) =>
  packing.kocikDisks.map((disk) => disk.packingDiskKey).sort();

describe('the limit on one exact value', () => {
  it('is 1024 characters', () => {
    expect(MAX_RATIONAL_LENGTH).toBe(1024);
  });

  it('parses a value exactly at the limit', () => {
    const text = '9'.repeat(1024);

    expect(formatRational(parseRational(text))).toBe(text);
  });

  it('refuses to parse a longer value', () => {
    expect(() => parseRational('9'.repeat(1025))).toThrow(OVER_LIMIT);
  });

  it('counts the sign, the slash and the denominator', () => {
    expect(() => parseRational(`-1/${powerOfTen(1020)}`)).not.toThrow();
    expect(() => parseRational(`-1/${powerOfTen(1021)}`)).toThrow(OVER_LIMIT);
  });

  it('refuses to write a longer value', () => {
    const value = new Fraction(10n ** 1024n);

    expect(() => formatRational(value)).toThrow(OVER_LIMIT);
  });
});

describe('inputs over the limit', () => {
  it('are refused as seed values', () => {
    const seed = [{ ...WINDOW_MAIN, beta: `-${powerOfTen(1100)}` }, WINDOW_LEFT, WINDOW_RIGHT];

    expect(() => new ApollonianPacking(seed)).toThrow(OVER_LIMIT);
  });

  it('are refused in a saved packing', () => {
    const saved = JSON.parse(JSON.stringify(new ApollonianPacking(windowSeed).toJSON()));
    saved.disks[0].xDot = powerOfTen(1100);

    expect(() => ApollonianPacking.fromJSON(saved)).toThrow(OVER_LIMIT);
  });

  it('are refused in a worker result, and nothing from that result is merged', () => {
    const packing = new ApollonianPacking(windowSeed, { maxDepth: 1 });
    const result: PackingWorkerResult = JSON.parse(
      JSON.stringify(processPackingFaces(packing.takeWorkerJob())),
    );
    // Only the last candidate is bad, so the earlier ones would merge first.
    const lastProposal = result.proposals[result.proposals.length - 1];
    lastProposal.candidates[lastProposal.candidates.length - 1].xDot = powerOfTen(1100);

    expect(() => packing.mergeWorkerResult(result)).toThrow(OVER_LIMIT);
    expect(packing.numDisks).toBe(4);
    expect(packing.inFlightFaces).toHaveLength(4);
  });
});

describe('a transform that would pass the limit changes nothing', () => {
  // In each case the image of the first disk is within the limit and a later
  // one is not, so replacing disks one at a time would stop halfway.
  it('translate', () => {
    const packing = new ApollonianPacking(windowSeed);
    const before = sortedKeys(packing);

    expect(() => packing.translate(tiny, 0)).toThrow(OVER_LIMIT);
    expect(sortedKeys(packing)).toEqual(before);
    expect(packing.has(WINDOW_MAIN)).toBe(true);
  });

  it('dilate', () => {
    const packing = new ApollonianPacking(windowSeed);
    const before = sortedKeys(packing);

    expect(() => packing.dilate(2, { x: tiny, y: 0 })).toThrow(OVER_LIMIT);
    expect(sortedKeys(packing)).toEqual(before);
    expect(packing.has(WINDOW_MAIN)).toBe(true);
  });

  it('invert', () => {
    const packing = new ApollonianPacking(windowSeed);
    const before = sortedKeys(packing);
    const circle = KocikDisk.fromEuclidean({ x: tiny, y: 0, r: 1 });

    expect(() => packing.invert(circle)).toThrow(OVER_LIMIT);
    expect(sortedKeys(packing)).toEqual(before);
    expect(packing.has(WINDOW_MAIN)).toBe(true);
  });
});

describe('generation that would pass the limit', () => {
  it('fails and leaves the packing as it was', () => {
    // The window scaled so its curvatures are -9, 18, 18 and 27 followed by
    // 1022 zeros: all within the limit. The first new disk has curvature
    // 135 followed by 1022 zeros, which is one character too long.
    const scale = (digits: number) => `${digits}${'0'.repeat(1022)}`;
    const packing = new ApollonianPacking([
      { xDot: 0, yDot: 0, beta: `-${scale(9)}` },
      { xDot: -1, yDot: 0, beta: scale(18) },
      { xDot: 1, yDot: 0, beta: scale(18) },
      { xDot: 0, yDot: 2, beta: scale(27) },
    ]);

    expect(() => packing.generate({ maxDepth: 1 })).toThrow(OVER_LIMIT);
    expect(packing.numDisks).toBe(4);
    expect(packing.pendingFaces).toHaveLength(4);
    expect(packing.inFlightFaces).toHaveLength(0);
  });
});
