/**
 * Exact values must survive storage, identity, worker transport and JSON. Expected counts come from the closed form 4 * 3^(n-1) new disks
 * at depth n for a four-disk seed, not from this library's own output.
 */
import Fraction from 'fraction.js';
import { describe, expect, it } from 'vitest';

import { KocikDisk } from '../src/disks';
import { formatRational, parseRational } from '../src/fraction';
import { ApollonianPacking, processPackingFaces } from '../src/packing';
import type { KocikDiskData } from '../src/types';
import { WINDOW_LEFT, WINDOW_MAIN, WINDOW_RIGHT, WINDOW_TOP } from './data';

const windowSeed: KocikDiskData[] = [WINDOW_MAIN, WINDOW_LEFT, WINDOW_RIGHT, WINDOW_TOP];

function translatedSeed(dx: Fraction, dy: Fraction): KocikDiskData[] {
  return windowSeed.map((disk) => new KocikDisk(disk).translate(dx, dy).toJSON());
}

// Tangent pairs found by exact Euclidean distance, independent of the
// Kocik inner product: |c1 - c2|^2 = (r1 + r2)^2 with signed radii.
function countTangentPairs(packing: ApollonianPacking): number {
  const disks = packing.kocikDisks.map((disk) => ({
    x: disk.x,
    y: disk.y,
    r: disk.r as Fraction,
  }));
  let count = 0;

  for (let i = 0; i < disks.length; i++) {
    for (let j = i + 1; j < disks.length; j++) {
      const dx = disks[i].x.sub(disks[j].x);
      const dy = disks[i].y.sub(disks[j].y);
      const sum = disks[i].r.add(disks[j].r);
      if (dx.mul(dx).add(dy.mul(dy)).equals(sum.mul(sum))) {
        count++;
      }
    }
  }

  return count;
}

describe('rational strings', () => {
  it.each([
    ['0', 0n, 1n],
    ['5', 5n, 1n],
    ['-7/3', -7n, 3n],
    ['2/4', 1n, 2n],
    ['9007199254740993', 9007199254740993n, 1n],
    ['123456789/1000003', 123456789n, 1000003n],
  ])('parses %s exactly', (text, numerator, denominator) => {
    expect(parseRational(text).equals(new Fraction(numerator, denominator))).toBe(true);
  });

  it.each(['', '1.5', '1/0', '1/-2', ' 1', '1e3', 'NaN', 'Infinity', '--1', '1/2/3'])('rejects %j', (text) => {
    expect(() => parseRational(text)).toThrow('is not an exact rational');
  });

  it('formats in lowest terms with the sign on the numerator', () => {
    expect(formatRational(new Fraction(0))).toBe('0');
    expect(formatRational(new Fraction(-0))).toBe('0');
    expect(formatRational(new Fraction(6, 3))).toBe('2');
    expect(formatRational(new Fraction(4, -6))).toBe('-2/3');
    expect(formatRational(new Fraction('9007199254740993'))).toBe('9007199254740993');
  });

  it('round-trips format and parse', () => {
    for (const value of [new Fraction(-7, 3), new Fraction(10000019, 10000079), new Fraction(0)]) {
      expect(parseRational(formatRational(value)).equals(value)).toBe(true);
    }
  });
});

describe('KocikDisk accepts rational strings', () => {
  it('reads string coordinates exactly', () => {
    const disk = new KocikDisk({ xDot: '1/3', yDot: '-2/7', beta: '5/2' });

    expect(disk.xDot.equals(new Fraction(1, 3))).toBe(true);
    expect(disk.yDot.equals(new Fraction(-2, 7))).toBe(true);
    expect(disk.vectorBeta.equals(new Fraction(5, 2))).toBe(true);
  });

  it('treats the beta string "Infinity" as a point', () => {
    const point = new KocikDisk({ xDot: '1', yDot: '2', beta: 'Infinity' });

    expect(point.isPoint).toBe(true);
    expect(point.toPackingDisk().beta).toBe('Infinity');
  });

  it('rejects strings that are not exact rationals', () => {
    expect(() => new KocikDisk({ xDot: '0.5', yDot: '0', beta: '1' })).toThrow('is not an exact rational');
    expect(() => new KocikDisk({ xDot: '0', yDot: '0', beta: 'abc' })).toThrow('is not an exact rational');
  });

  it('gives equal disks written differently the same key', () => {
    const a = new KocikDisk({ xDot: '2/4', yDot: '0', beta: '3' });
    const b = new KocikDisk({ xDot: new Fraction(1, 2), yDot: 0, beta: 3 });

    expect(a.packingDiskKey).toBe(b.packingDiskKey);
    expect(a.toPackingDisk()).toEqual(b.toPackingDisk());
  });
});

describe('exact identity and storage', () => {
  it('gives distinct keys to curvatures 2^53 and 2^53 + 1', () => {
    const a = new KocikDisk({ xDot: 0, yDot: 0, beta: new Fraction('9007199254740992') });
    const b = new KocikDisk({ xDot: 0, yDot: 0, beta: new Fraction('9007199254740993') });

    expect(a.packingDiskKey).not.toBe(b.packingDiskKey);
  });

  it('gives distinct keys to rationals that are the same double', () => {
    // Both are 1/3 to the precision of a double.
    const a = new KocikDisk({ xDot: '333333333333333333333/1000000000000000000000', yDot: 0, beta: 1 });
    const b = new KocikDisk({ xDot: '1/3', yDot: 0, beta: 1 });

    expect(a.xDot.valueOf()).toBe(b.xDot.valueOf());
    expect(a.packingDiskKey).not.toBe(b.packingDiskKey);
  });

  it('round-trips curvature 2^53 + 1 through a PackingDisk', () => {
    const beta = new Fraction('9007199254740993');
    const disk = new KocikDisk({ xDot: 0, yDot: 0, beta });

    expect(disk.toPackingDisk().beta).toBe('9007199254740993');
    expect(new KocikDisk(disk.toPackingDisk()).vectorBeta.equals(beta)).toBe(true);
  });

  it.each([
    [123456789, 1000003],
    [10000019, 10000079],
  ])('round-trips the coordinate %i/%i through a PackingDisk', (n, d) => {
    const xDot = new Fraction(n, d);
    const disk = new KocikDisk({ xDot, yDot: 0, beta: 1 });

    expect(disk.toPackingDisk().xDot).toBe(`${n}/${d}`);
    expect(new KocikDisk(disk.toPackingDisk()).xDot.equals(xDot)).toBe(true);
  });

  it('keeps depth, orientation and parentFace on the record', () => {
    const halfPlane = new KocikDisk({ xDot: 0, yDot: 1, beta: 0, orientation: -1, depth: 2 });

    expect(halfPlane.toPackingDisk('0:1:2')).toEqual({
      xDot: '0',
      yDot: '1',
      beta: '0',
      orientation: -1,
      depth: 2,
      parentFace: '0:1:2',
    });
  });
});

describe('packings from seeds with large denominators', () => {
  it.each([
    ['(1/1000003, 0)', new Fraction(1, 1000003), new Fraction(0)],
    ['(123457/1000003, 7/999983)', new Fraction(123457, 1000003), new Fraction(7, 999983)],
  ])('generates the full window packing translated by %s', (_label, dx, dy) => {
    const packing = new ApollonianPacking(translatedSeed(dx, dy), { maxDepth: 3 });

    expect(packing.edges).toHaveLength(6);
    expect(packing.pendingFaces).toHaveLength(4);

    packing.generate();

    // 4 seeds + 4 + 12 + 36.
    expect(packing.numDisks).toBe(56);
    expect(countTangentPairs(packing)).toBe(packing.edges.length);
  });

  it('matches the untranslated packing disk for disk', () => {
    const dx = new Fraction(123457, 1000003);
    const dy = new Fraction(7, 999983);
    const plain = new ApollonianPacking(windowSeed, { maxDepth: 3 });
    const moved = new ApollonianPacking(translatedSeed(dx, dy), { maxDepth: 3 });
    plain.generate();
    moved.generate();

    const expected = plain.kocikDisks.map((disk) => disk.translate(dx, dy).packingDiskKey).sort();

    expect(moved.kocikDisks.map((disk) => disk.packingDiskKey).sort()).toEqual(expected);
  });

  it('applies maxCurvature exactly', () => {
    // 15 is a curvature in this packing; a limit just below it must exclude
    // those two disks, which a rounded comparison could not guarantee.
    const at = new ApollonianPacking(windowSeed, { maxCurvature: 15 });
    const below = new ApollonianPacking(windowSeed, {
      maxCurvature: new Fraction('149999999999999999999/10000000000000000000'),
    });
    at.generate();
    below.generate();

    expect(at.numDisks).toBe(19);
    expect(below.numDisks).toBe(17);
  });
});

describe('records survive transport', () => {
  const seed = translatedSeed(new Fraction(123457, 1000003), new Fraction(7, 999983));

  it('round-trips every stored disk through JSON', () => {
    const packing = new ApollonianPacking(seed, { maxDepth: 2 });
    packing.generate();

    const revived = JSON.parse(JSON.stringify(packing.disks));

    expect(revived).toEqual(packing.disks);
    expect(revived.map((disk: KocikDiskData) => new KocikDisk(disk).packingDiskKey)).toEqual(
      packing.kocikDisks.map((disk) => disk.packingDiskKey),
    );
  });

  it('produces the same packing when jobs and results cross a structured clone', () => {
    const direct = new ApollonianPacking(seed, { maxDepth: 3 });
    direct.generate();

    // structuredClone is what postMessage does to a worker message.
    const viaWorker = new ApollonianPacking(seed, { maxDepth: 3 });
    for (let depth = 0; depth < 3; depth++) {
      const job = JSON.parse(JSON.stringify(structuredClone(viaWorker.takeWorkerJob())));
      const result = structuredClone(processPackingFaces(job));
      viaWorker.mergeWorkerResult(result);
    }

    expect(viaWorker.numDisks).toBe(56);
    expect(viaWorker.disks.map((disk) => [disk.xDot, disk.yDot, disk.beta]).sort()).toEqual(
      direct.disks.map((disk) => [disk.xDot, disk.yDot, disk.beta]).sort(),
    );
  });

  it('canonicalizes a worker candidate written in a non-reduced form', () => {
    const packing = new ApollonianPacking(windowSeed, { maxDepth: 1 });
    const job = packing.takeWorkerJob(1);
    const result = processPackingFaces(job);
    const candidate = result.proposals[0].candidates.find((disk) => !packing.has(disk))!;
    const doubled = (text: string) => {
      const value = parseRational(text);
      return `${value.s * value.n * 2n}/${value.d * 2n}`;
    };

    packing.mergeWorkerResult({
      jobId: result.jobId,
      proposals: [
        {
          face: result.proposals[0].face,
          candidates: [{ ...candidate, xDot: doubled(candidate.xDot), beta: doubled(candidate.beta) }],
        },
      ],
    });

    expect(packing.disks[4].xDot).toBe(candidate.xDot);
    expect(packing.disks[4].beta).toBe(candidate.beta);
  });

  it('rejects a worker candidate with a malformed coordinate', () => {
    const packing = new ApollonianPacking(windowSeed, { maxDepth: 1 });

    const { jobId } = packing.takeWorkerJob(1);
    expect(() =>
      packing.mergeWorkerResult({
        jobId,
        proposals: [{ face: [0, 1, 2], candidates: [{ xDot: '0.5', yDot: '0', beta: '3', depth: 1 }] }],
      }),
    ).toThrow('is not an exact rational');
    expect(packing.numDisks).toBe(4);
  });
});
