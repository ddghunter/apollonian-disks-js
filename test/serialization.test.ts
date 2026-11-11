/**
 * Every case goes through a real JSON.stringify and JSON.parse, not just a
 * call to toJSON().
 */
import Fraction from 'fraction.js';
import { describe, expect, it } from 'vitest';

import { KocikDisk } from '../src/disks';
import { ApollonianPacking } from '../src/packing';
import type { ApollonianPackingJSON, KocikDiskData } from '../src/types';
import { WINDOW_LEFT, WINDOW_MAIN, WINDOW_RIGHT, WINDOW_TOP } from './data';

const windowSeed: KocikDiskData[] = [WINDOW_MAIN, WINDOW_LEFT, WINDOW_RIGHT, WINDOW_TOP];
const threeSeed: KocikDiskData[] = [WINDOW_LEFT, WINDOW_RIGHT, WINDOW_TOP];
const movedSeed = windowSeed.map((disk) =>
  new KocikDisk(disk).translate(new Fraction(123457, 1000003), new Fraction(7, 999983)).toJSON(),
);

const throughJSON = <T>(value: T): unknown => JSON.parse(JSON.stringify(value));
const restore = (packing: ApollonianPacking) => ApollonianPacking.fromJSON(throughJSON(packing));
const state = (packing: ApollonianPacking) => JSON.stringify(packing);
const sortedDisks = (packing: ApollonianPacking) =>
  packing.disks.map((disk) => [disk.xDot, disk.yDot, disk.beta, disk.depth]).sort();

describe('KocikDisk JSON', () => {
  it.each<[string, KocikDiskData]>([
    ['a finite disk', { xDot: new Fraction(1, 2), yDot: new Fraction(-3, 4), beta: 2, depth: 5 }],
    ['an outer disk', { xDot: 0, yDot: 0, beta: -1 }],
    ['a disk beyond double precision', { xDot: '123456789/1000003', yDot: 0, beta: '9007199254740993' }],
    ['a half-plane', { xDot: 2, yDot: 3, beta: 0, orientation: -1, depth: 7 }],
    ['a point', { xDot: 5, yDot: -2, beta: Number.POSITIVE_INFINITY, depth: 9 }],
  ])('round-trips %s through stringify and parse', (_label, data) => {
    const original = new KocikDisk(data);
    const restored = KocikDisk.fromJSON(throughJSON(original));

    expect(restored.geometry).toBe(original.geometry);
    expect(restored.xDot.equals(original.xDot)).toBe(true);
    expect(restored.yDot.equals(original.yDot)).toBe(true);
    expect(restored.vectorBeta.equals(original.vectorBeta)).toBe(true);
    expect(restored.orientation).toBe(original.orientation);
    expect(restored.depth).toBe(original.depth);
    expect(restored.packingDiskKey).toBe(original.packingDiskKey);
  });

  it('writes exact strings', () => {
    const disk = new KocikDisk({ xDot: new Fraction(1, 3), yDot: 0, beta: new Fraction('9007199254740993') });

    expect(JSON.stringify(disk)).toBe('{"xDot":"1/3","yDot":"0","beta":"9007199254740993"}');
  });

  it.each<[string, unknown, string]>([
    ['null', null, 'must be an object'],
    ['an array', [], 'must be an object'],
    ['a string', '1/2', 'must be an object'],
    ['a missing coordinate', { xDot: '0', beta: '1' }, '`yDot` must be a rational string'],
    ['a numeric coordinate', { xDot: 0.5, yDot: '0', beta: '1' }, '`xDot` must be a rational string'],
    ['a decimal string', { xDot: '0.5', yDot: '0', beta: '1' }, 'is not an exact rational'],
    ['a bad orientation', { xDot: '0', yDot: '0', beta: '0', orientation: 2 }, '`orientation` must be 1 or -1'],
    ['a half-plane with no orientation', { xDot: '0', yDot: '1', beta: '0' }, 'Orientation must be specified'],
    [
      'an orientation against the sign of beta',
      { xDot: '0', yDot: '0', beta: '2', orientation: -1 },
      'does not match the sign',
    ],
    ['a fractional depth', { xDot: '0', yDot: '0', beta: '1', depth: 1.5 }, '`depth` must be a non-negative integer'],
    ['a negative depth', { xDot: '0', yDot: '0', beta: '1', depth: -1 }, '`depth` must be a non-negative integer'],
  ])('rejects %s', (_label, value, message) => {
    expect(() => KocikDisk.fromJSON(value)).toThrow(message);
  });
});

describe('ApollonianPacking JSON', () => {
  it('restores an identical state', () => {
    const packing = new ApollonianPacking(movedSeed, { maxDepth: 3, trackProcessedFaces: true });
    packing.generateBatch({ faceLimit: 3 });
    packing.generateBatch({ faceLimit: 5 });

    const restored = restore(packing);

    expect(state(restored)).toBe(state(packing));
    expect(restored.disks).toEqual(packing.disks);
    expect(restored.trackEdges).toBe(true);
    expect(restored.trackProcessedFaces).toBe(true);
  });

  it('keeps tracking switched off when it was off', () => {
    const packing = new ApollonianPacking(windowSeed, { maxDepth: 2, trackEdges: false });
    packing.generate();

    const saved = throughJSON(packing) as ApollonianPackingJSON;
    const restored = ApollonianPacking.fromJSON(saved);

    expect(saved.edges).toBeNull();
    expect(saved.processedFaces).toBeNull();
    expect(restored.trackEdges).toBe(false);
    expect(restored.trackProcessedFaces).toBe(false);
    expect(restored.numDisks).toBe(20);
  });

  it.each([
    ['the window seed', windowSeed],
    ['a three-disk seed', threeSeed],
    ['a seed with large denominators', movedSeed],
  ])('resumes %s after a save part-way through and matches an uninterrupted run', (_label, seed) => {
    const direct = new ApollonianPacking(seed, { maxDepth: 4, trackProcessedFaces: true });
    direct.generate();

    // Save and restore after every small batch.
    let resumed = new ApollonianPacking(seed, { maxDepth: 4, trackProcessedFaces: true });
    for (let i = 0; i < 200; i++) {
      const stats = resumed.generateBatch({ faceLimit: 7 });
      resumed = restore(resumed);
      if (!stats.madeProgress) {
        break;
      }
    }

    // 4 * 3^(n-1) new disks per depth for four seeds, 2 * 3^(n-1) for three.
    expect(direct.numDisks).toBe(seed.length === 4 ? 4 + 4 + 12 + 36 + 108 : 3 + 2 + 6 + 18 + 54);
    expect(sortedDisks(resumed)).toEqual(sortedDisks(direct));
    expect(resumed.edges.length).toBe(direct.edges.length);
    expect(resumed.processedFaces.length).toBe(direct.processedFaces.length);
  });

  it('keeps an exact maxCurvature limit', () => {
    const limit = new Fraction('149999999999999999999/10000000000000000000');
    const packing = new ApollonianPacking(windowSeed, { maxCurvature: limit });

    const saved = throughJSON(packing) as ApollonianPackingJSON;
    const restored = ApollonianPacking.fromJSON(saved);
    restored.generate();

    expect(saved.maxCurvature).toBe('149999999999999999999/10000000000000000000');
    // Curvature 15 is just above the limit, so its two disks are excluded.
    expect(restored.numDisks).toBe(17);
  });

  it('does not share records with the object it was restored from', () => {
    const packing = new ApollonianPacking(windowSeed, { maxDepth: 1 });
    const saved = packing.toJSON();
    const restored = ApollonianPacking.fromJSON(saved);

    saved.disks[0].beta = '99';
    (saved.pendingFaces[0] as unknown as number[])[0] = 3;

    expect(restored.disks[0].beta).toBe('-1');
    expect(state(restored)).toBe(state(packing));
  });

  describe('rejects', () => {
    const valid = (): ApollonianPackingJSON => {
      const packing = new ApollonianPacking(windowSeed, { maxDepth: 2, trackProcessedFaces: true });
      packing.generateBatch({ faceLimit: 2 });
      return throughJSON(packing) as ApollonianPackingJSON;
    };
    const mutable = (saved: ApollonianPackingJSON) => saved as any;

    it.each<[string, (saved: any) => unknown, string]>([
      ['a non-object', () => 'packing', 'must be an object'],
      ['an unknown version', (s) => ({ ...s, version: 2 }), 'Unsupported ApollonianPacking format version: 2'],
      ['a missing disk list', (s) => ({ ...s, disks: undefined }), '`disks` must be an array'],
      ['a null pending list', (s) => ({ ...s, pendingFaces: null }), '`pendingFaces` must be an array'],
      [
        'a disk with numeric coordinates',
        (s) => {
          s.disks[1].xDot = -1;
          return s;
        },
        '`xDot` must be a rational string',
      ],
      [
        'a repeated disk',
        (s) => {
          s.disks[1] = { ...s.disks[0] };
          return s;
        },
        'Cannot add duplicate disk',
      ],
      [
        'a non-string parentFace',
        (s) => {
          s.disks[4].parentFace = 7;
          return s;
        },
        '`parentFace` that is not a string',
      ],
      [
        'an edge out of range',
        (s) => {
          s.edges[0] = [0, 99];
          return s;
        },
        'Serialized edge [0,99] must be 2 disk indexes',
      ],
      [
        'a self-loop edge',
        (s) => {
          s.edges[0] = [2, 2];
          return s;
        },
        'is a self-loop or a duplicate',
      ],
      [
        'a repeated edge',
        (s) => {
          s.edges[1] = [...s.edges[0]].reverse();
          return s;
        },
        'is a self-loop or a duplicate',
      ],
      [
        'a pending face out of range',
        (s) => {
          s.pendingFaces[0] = [0, 1, 99];
          return s;
        },
        'Serialized pending face [0,1,99]',
      ],
      [
        'a pending face with a repeated index',
        (s) => {
          s.pendingFaces[0] = [0, 1, 1];
          return s;
        },
        'is not a valid face',
      ],
      ['a missing deferred list', (s) => ({ ...s, deferredFaces: undefined }), '`deferredFaces` must be an array'],
      [
        'a deferred face that is also pending',
        (s) => {
          s.deferredFaces.push([...s.pendingFaces[0]]);
          return s;
        },
        'Serialized deferred face',
      ],
      ['a non-string deferredLimit', (s) => ({ ...s, deferredLimit: 1 }), '`deferredLimit` must be a string'],
      [
        'a repeated pending face',
        (s) => {
          s.pendingFaces[1] = [...s.pendingFaces[0]].reverse();
          return s;
        },
        'is a duplicate',
      ],
      [
        'a processed face with a fractional child',
        (s) => {
          s.processedFaces[0][3] = 1.5;
          return s;
        },
        'Serialized processed face',
      ],
      ['both limits', (s) => ({ ...s, maxCurvature: '10' }), 'Only one of `maxCurvature` or `maxDepth`'],
      ['a fractional maxDepth', (s) => ({ ...s, maxDepth: 1.5 }), '`maxDepth` must be a positive integer'],
      [
        'a numeric maxCurvature',
        (s) => ({ ...s, maxDepth: undefined, maxCurvature: 10 }),
        '`maxCurvature` must be a rational string',
      ],
      [
        'a non-finite seed',
        (s) => {
          s.disks[0].beta = 'Infinity';
          return s;
        },
        'only finite disks are supported',
      ],
    ])('%s', (_label, corrupt, message) => {
      expect(() => ApollonianPacking.fromJSON(corrupt(mutable(valid())))).toThrow(message);
    });
  });
});

describe('ApollonianPacking.fromJSON with verify', () => {
  const saved = () => {
    const packing = new ApollonianPacking(windowSeed, { maxDepth: 2, trackProcessedFaces: true });
    packing.generateBatch({ faceLimit: 7 });
    packing.generateBatch({ faceLimit: 7 });
    return throughJSON(packing) as {
      disks: Array<Record<string, unknown>>;
      edges: number[][];
      pendingFaces: number[][];
      deferredFaces: number[][];
      processedFaces: number[][];
    };
  };
  // Disks 1 and 2 are tangent; 3 and 4 (top and bottom) are not.
  const notTangent = [3, 4];

  it('accepts a real saved packing and carries on from it', () => {
    const restored = ApollonianPacking.fromJSON(saved(), { verify: true });
    restored.generate();

    expect(restored.numDisks).toBe(20);
  });

  it.each<[string, (state: ReturnType<typeof saved>) => void, string]>([
    [
      'an edge between disks that are not tangent',
      (s) => {
        s.edges.push(notTangent);
      },
      'Serialized edge [3,4] joins disks that are not tangent.',
    ],
    [
      'a pending face that is not mutually tangent',
      (s) => {
        s.pendingFaces.push([0, 3, 4]);
      },
      'Serialized pending face [0,3,4] is not three mutually tangent disks.',
    ],
    [
      'a deferred face that is not mutually tangent',
      (s) => {
        s.deferredFaces.push([0, 3, 4]);
      },
      'Serialized deferred face [0,3,4] is not three mutually tangent disks.',
    ],
    [
      'a processed face whose child does not touch it',
      (s) => {
        // A face that includes the top disk cannot have the bottom disk as its child.
        s.processedFaces.find((face) => face.slice(0, 3).includes(3))![3] = 4;
      },
      'is not tangent to its face',
    ],
    [
      'a disk that does not touch its parent face',
      (s) => {
        s.disks[4].parentFace = '0:1:3';
      },
      'Serialized disk 4 is not tangent to its parent face 0:1:3.',
    ],
    [
      'a parent face that is not a face',
      (s) => {
        s.disks[4].parentFace = 'abc';
      },
      'Serialized disk 4 has a `parentFace` that is not a valid face.',
    ],
    [
      'a moved disk',
      (s) => {
        s.disks[5].xDot = '7';
      },
      'not tangent',
    ],
  ])('rejects %s', (_label, corrupt, message) => {
    const state = saved();
    corrupt(state);

    expect(() => ApollonianPacking.fromJSON(state, { verify: true })).toThrow(message);
  });

  it('still trusts the geometry when verify is not asked for', () => {
    const state = saved();
    state.edges.push(notTangent);

    expect(ApollonianPacking.fromJSON(state).edges).toContainEqual(notTangent);
  });
});
