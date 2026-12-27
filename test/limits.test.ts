/**
 * Two limits keep a packing from growing without bound.
 *
 * No exact value may be longer than MAX_RATIONAL_LENGTH characters when
 * written as a rational string. The limit is checked where values are parsed
 * and where they are written, and an operation that would break it changes
 * nothing.
 *
 * Generation may not take a packing past `maxDisks` disks. Reaching the
 * ceiling throws, and the packing stays valid so generation can continue
 * under a higher ceiling.
 */
import { describe, expect, it } from 'vitest';

import {
  ApollonianPacking,
  DEFAULT_MAX_DISKS,
  Fraction,
  formatRational,
  MAX_RATIONAL_LENGTH,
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
const sortedKeys = (packing: ApollonianPacking) => packing.kocikDisks.map((disk) => disk.packingDiskKey).sort();
const sortedDisks = (packing: ApollonianPacking) =>
  packing.disks.map((disk) => [disk.xDot, disk.yDot, disk.beta, disk.depth].join(' ')).sort();
const AT_CEILING = /limit of 10 disks/;
// The window has 8 disks at depth 1, 20 at depth 2 and 56 at depth 3.
const depthThree = () => {
  const packing = new ApollonianPacking(windowSeed, { maxDisks: Infinity });
  packing.generate({ maxDepth: 3 });
  return packing;
};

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
    const result: PackingWorkerResult = JSON.parse(JSON.stringify(processPackingFaces(packing.takeWorkerJob())));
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

describe('the ceiling on the number of disks', () => {
  it('is 200,000 unless the packing is given another', () => {
    expect(DEFAULT_MAX_DISKS).toBe(200_000);
  });

  it('stops generate with an error and leaves a valid packing', () => {
    const packing = new ApollonianPacking(windowSeed, { maxDisks: 10 });

    expect(() => packing.generate({ maxDepth: 3 })).toThrow(AT_CEILING);
    expect(packing.numDisks).toBe(10);
    expect(packing.inFlightFaces).toHaveLength(0);
    expect(packing.pendingFaces.length).toBeGreaterThan(0);
    expect(() => ApollonianPacking.fromJSON(packing.toJSON(), { verify: true })).not.toThrow();
  });

  it('loses no work: generation continues under a higher ceiling', () => {
    const packing = new ApollonianPacking(windowSeed, { maxDisks: 10 });
    expect(() => packing.generate({ maxDepth: 3 })).toThrow(AT_CEILING);

    packing.generate({ maxDepth: 3, maxDisks: Infinity });

    expect(sortedDisks(packing)).toEqual(sortedDisks(depthThree()));
  });

  it('can be saved and loaded when one completion of a face was deferred and the other met the ceiling', () => {
    // The first completion of the face has curvature 15, beyond the limit;
    // the second meets the ceiling, so the face is put back. It must not
    // also stay deferred, or the saved state lists it twice.
    const options = { maxCurvature: 10, maxDisks: 3 };
    const packing = new ApollonianPacking([WINDOW_LEFT, WINDOW_RIGHT, WINDOW_TOP], options);

    expect(() => packing.generate()).toThrow(/limit of 3 disks/);
    expect(packing.pendingFaces).toEqual([[0, 1, 2]]);
    expect(packing.deferredFaces).toEqual([]);

    const restored = ApollonianPacking.fromJSON(JSON.parse(JSON.stringify(packing.toJSON())));
    restored.generate({ maxDisks: 100 });
    packing.generate({ maxDisks: 100 });

    expect(restored.toJSON()).toEqual(packing.toJSON());
    expect(packing.deferredFaces).toContainEqual([0, 1, 2]);
  });

  it('is not an error to finish exactly at the ceiling', () => {
    const packing = new ApollonianPacking(windowSeed, { maxDisks: 8 });

    packing.generate({ maxDepth: 1 });

    expect(packing.numDisks).toBe(8);
  });

  it('stops generateBatch the same way', () => {
    const packing = new ApollonianPacking(windowSeed, { maxDepth: 3, maxDisks: 10 });
    packing.generateBatch();

    expect(() => packing.generateBatch()).toThrow(AT_CEILING);
    expect(packing.numDisks).toBe(10);
    expect(packing.inFlightFaces).toHaveLength(0);

    while (!packing.generateBatch({ maxDisks: 100 }).done) {
      // Keep going until every face has been processed.
    }
    expect(sortedDisks(packing)).toEqual(sortedDisks(depthThree()));
  });

  it('stops mergeWorkerResult and puts the unmerged faces back in the queue', () => {
    const packing = new ApollonianPacking(windowSeed, { maxDepth: 3, maxDisks: 10 });
    packing.generateBatch();
    const result = processPackingFaces(packing.takeWorkerJob());

    expect(() => packing.mergeWorkerResult(result)).toThrow(AT_CEILING);
    expect(packing.numDisks).toBe(10);
    expect(packing.inFlightFaces).toHaveLength(0);

    packing.generate({ maxDisks: Infinity });
    expect(sortedDisks(packing)).toEqual(sortedDisks(depthThree()));
  });

  it('refuses more seed disks than the ceiling', () => {
    expect(() => new ApollonianPacking(windowSeed, { maxDisks: 3 })).toThrow(
      /4 seed disks is more than the limit of 3/,
    );
  });

  it.each([0, -1, 1.5, Number.NaN])('rejects a ceiling of %s', (maxDisks) => {
    const message = /`maxDisks` must be a positive integer or Infinity/;

    expect(() => new ApollonianPacking(windowSeed, { maxDisks })).toThrow(message);
    expect(() => new ApollonianPacking(windowSeed).generate({ maxDepth: 1, maxDisks })).toThrow(message);
    expect(() => ApollonianPacking.fromJSON(new ApollonianPacking(windowSeed).toJSON(), { maxDisks })).toThrow(message);
  });
});

describe('restoring a packing larger than the ceiling', () => {
  const edgeKeys = (packing: ApollonianPacking) => packing.edges.map((edge) => edge.join(':')).sort();
  const saved = (options: { maxDepth?: number; maxCurvature?: number }) => {
    const source = new ApollonianPacking(windowSeed, {
      ...options,
      maxDisks: Infinity,
      trackProcessedFaces: true,
    });
    source.generate();
    return source;
  };

  it('is refused, because the ceiling is not saved with the packing', () => {
    const source = saved({ maxDepth: 2 });

    expect(source.toJSON()).not.toHaveProperty('maxDisks');
    expect(() => ApollonianPacking.fromJSON(source.toJSON(), { maxDisks: 10 })).toThrow(
      /has 20 disks, more than the limit of 10/,
    );
    expect(ApollonianPacking.fromJSON(source.toJSON(), { maxDisks: 20 }).numDisks).toBe(20);
  });

  it('loads the first disks when asked to truncate', () => {
    const source = saved({ maxDepth: 3 });

    const restored = ApollonianPacking.fromJSON(source.toJSON(), {
      maxDisks: 20,
      truncate: true,
      verify: true,
    });

    expect(restored.disks).toEqual(source.disks.slice(0, 20));
    expect(restored.edges.every(([i, j]) => i < 20 && j < 20)).toBe(true);
    expect(restored.processedFaces.every((record) => record.every((index) => index < 20))).toBe(true);
    expect(restored.pendingFaces.length).toBeGreaterThan(0);
  });

  // Cutting anywhere, including in the middle of a level, must leave every
  // face of a dropped disk pending, so regenerating gives the packing back.
  it.each([4, 5, 10, 20, 33, 55])('keeps a depth-limited packing resumable when cut to %i disks', (maxDisks) => {
    const source = saved({ maxDepth: 3 });
    const restored = ApollonianPacking.fromJSON(source.toJSON(), { maxDisks, truncate: true });
    expect(restored.numDisks).toBe(maxDisks);

    restored.generate({ maxDisks: Infinity });

    expect(sortedDisks(restored)).toEqual(sortedDisks(source));
    expect(edgeKeys(restored)).toHaveLength(source.edges.length);
    expect(restored.processedFaces).toHaveLength(source.processedFaces.length);
    expect(restored.deferredFaces).toHaveLength(source.deferredFaces.length);
  });

  // Under a curvature limit one face can have a kept child and a deferred
  // one, so a face may need to move from deferred back to pending.
  it.each([4, 7, 15, 40])('keeps a curvature-limited packing resumable when cut to %i disks', (maxDisks) => {
    const source = saved({ maxCurvature: 60 });
    expect(source.numDisks).toBeGreaterThan(40);
    const restored = ApollonianPacking.fromJSON(source.toJSON(), { maxDisks, truncate: true });
    expect(restored.numDisks).toBe(maxDisks);

    restored.generate({ maxDisks: Infinity });

    expect(sortedDisks(restored)).toEqual(sortedDisks(source));
    expect(edgeKeys(restored)).toHaveLength(source.edges.length);
    expect(restored.deferredFaces).toHaveLength(source.deferredFaces.length);
  });

  it('reopens a face that is deferred but also produced a disk that was left out', () => {
    // From three seeds the first face has two new disks: the outer disk,
    // which is added, and one of curvature 15, which is beyond the limit.
    const source = new ApollonianPacking([WINDOW_LEFT, WINDOW_RIGHT, WINDOW_TOP], { maxCurvature: 10 });
    source.generate();
    expect(source.deferredFaces).toContainEqual([0, 1, 2]);

    const restored = ApollonianPacking.fromJSON(source.toJSON(), { maxDisks: 3, truncate: true });
    expect(restored.pendingFaces).toEqual([[0, 1, 2]]);
    expect(restored.deferredFaces).toEqual([]);

    restored.generate({ maxDisks: Infinity });
    expect(sortedDisks(restored)).toEqual(sortedDisks(source));
    expect(restored.deferredFaces).toHaveLength(source.deferredFaces.length);
  });

  it('changes nothing when the packing is already within the ceiling', () => {
    const source = saved({ maxDepth: 2 });

    const restored = ApollonianPacking.fromJSON(source.toJSON(), { maxDisks: 100, truncate: true });

    expect(restored.toJSON()).toEqual(source.toJSON());
  });

  it('will not cut into the seed disks', () => {
    const source = saved({ maxDepth: 2 });

    expect(() => ApollonianPacking.fromJSON(source.toJSON(), { maxDisks: 3, truncate: true })).toThrow(/seed disk/);
  });
});
