import { describe, expect, it } from 'vitest';

import { KocikDisk } from '../src/disks';
import { ApollonianPacking, PackingEdgeStore, PendingFaceStore, ProcessedFaceStore } from '../src/packing';
import type { KocikDiskData, PackingDisk } from '../src/types';
import { WINDOW_LEFT, WINDOW_MAIN, WINDOW_RIGHT, WINDOW_TOP } from './data';

const windowSeed: KocikDiskData[] = [WINDOW_MAIN, WINDOW_LEFT, WINDOW_RIGHT, WINDOW_TOP];
const threeSeed: KocikDiskData[] = [WINDOW_LEFT, WINDOW_RIGHT, WINDOW_TOP];

// Writes go through `any` because the types already forbid them; these tests
// cover callers who are not using TypeScript.
const writable = (value: unknown) => value as any;

describe('stored records cannot be changed by readers', () => {
  it('rejects writes to a disk and keeps its key valid', () => {
    const packing = new ApollonianPacking(windowSeed, { maxDepth: 1 });
    const original: PackingDisk = { ...packing.disks[0] };

    expect(() => {
      writable(packing.disks[0]).beta = '99';
    }).toThrow(TypeError);
    expect(() => {
      writable(packing.disks[0]).xDot = '99';
    }).toThrow(TypeError);

    expect(packing.disks[0]).toEqual(original);
    expect(packing.has(original)).toBe(true);
  });

  it('does not freeze or alias the seed objects the caller passed in', () => {
    const seed = windowSeed.map((disk) => ({ ...disk }));
    const packing = new ApollonianPacking(seed, { maxDepth: 1 });

    seed[0].beta = 99;

    expect(packing.disks[0].beta).toBe('-1');
  });

  it('rejects writes to edge, pending-face and processed-face tuples', () => {
    const packing = new ApollonianPacking(windowSeed, {
      maxDepth: 1,
      trackProcessedFaces: true,
    });
    packing.generateBatch({ faceLimit: 1 });

    expect(() => {
      writable(packing.edges[0])[0] = 99;
    }).toThrow(TypeError);
    expect(() => {
      writable(packing.pendingFaces[0])[0] = 99;
    }).toThrow(TypeError);
    expect(() => {
      writable(packing.processedFaces[0])[3] = 99;
    }).toThrow(TypeError);

    expect(packing.edges).toContainEqual([0, 1]);
  });

  it('lets a reader reorder the returned arrays without affecting the store', () => {
    const packing = new ApollonianPacking(windowSeed, { maxDepth: 1 });

    packing.disks.reverse();
    packing.edges.length = 0;
    packing.pendingFaces.pop();

    expect(packing.disks[0].beta).toBe('-1');
    expect(packing.edges).toHaveLength(6);
    expect(packing.pendingFaces).toHaveLength(4);
  });

  it('copies tuples passed to a store constructor instead of freezing them', () => {
    const face: [number, number, number] = [2, 0, 1];
    const edge: [number, number] = [1, 0];
    const faces = new PendingFaceStore([face]);
    const edges = new PackingEdgeStore([edge]);

    face[0] = 7;
    edge[0] = 7;

    expect(faces.has(0, 1, 2)).toBe(true);
    expect(edges.all).toEqual([[0, 1]]);
  });

  it('still generates the same packing from frozen records', () => {
    const packing = new ApollonianPacking(windowSeed, { maxDepth: 3 });
    packing.generate();

    // 4 * 3^(n-1) new disks at depth n: 4 + 4 + 12 + 36.
    expect(packing.numDisks).toBe(56);
  });
});

describe('ProcessedFaceStore', () => {
  it('records both children of a face', () => {
    const store = new ProcessedFaceStore();

    expect(store.add(2, 0, 1, 3)).toBe(true);
    expect(store.add(0, 1, 2, 4)).toBe(true);
    expect(store.add(1, 2, 0, 3)).toBe(false);

    expect(store.all).toEqual([
      [0, 1, 2, 3],
      [0, 1, 2, 4],
    ]);
    expect(store.childrenOf(1, 0, 2)).toEqual([3, 4]);
    expect(store.has(2, 1, 0)).toBe(true);
    expect(store.has(0, 1, 3)).toBe(false);
    expect(store.childrenOf(0, 1, 3)).toEqual([]);
  });

  it('records one entry per generated disk for a three-disk seed', () => {
    // The single seed face has two completions, so depth 1 adds two disks.
    const shallow = new ApollonianPacking(threeSeed, { maxDepth: 1, trackProcessedFaces: true });
    shallow.generate();

    expect(shallow.numDisks).toBe(5);
    expect(shallow.processedFaces).toEqual([
      [0, 1, 2, 3],
      [0, 1, 2, 4],
    ]);

    // 2 * 3^(n-1) new disks at depth n: 2 + 6 + 18 + 54 + 162 = 242.
    const deep = new ApollonianPacking(threeSeed, { maxDepth: 5, trackProcessedFaces: true });
    deep.generate();

    expect(deep.numDisks).toBe(245);
    expect(deep.processedFaces).toHaveLength(242);
  });

  it('names a child that is tangent to all three disks of its face', () => {
    const packing = new ApollonianPacking(threeSeed, { maxDepth: 3, trackProcessedFaces: true });
    packing.generate();
    const disks = packing.disks.map((disk) => new KocikDisk(disk));

    for (const [i, j, k, child] of packing.processedFaces) {
      expect([i, j, k].every((parent) => disks[child].isTangentTo(disks[parent]))).toBe(true);
      expect(packing.disks[child].parentFace).toBe(`${i}:${j}:${k}`);
    }
  });
});
