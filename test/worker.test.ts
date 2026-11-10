/**
 * Work handed to a worker stays in the packing's accounting until it is
 * merged or put back. Results are trusted: faces are validated, but candidate
 * geometry is not re-checked against its parents.
 */
import { describe, expect, it } from 'vitest';

import { KocikDisk } from '../src/disks';
import { ApollonianPacking, processPackingFaces } from '../src/packing';
import type { KocikDiskData, PackingWorkerJob, PackingWorkerResult } from '../src/types';
import {
  WINDOW_BOTTOM,
  WINDOW_LEFT,
  WINDOW_MAIN,
  WINDOW_RIGHT,
  WINDOW_TOP,
} from './data';

const windowSeed: KocikDiskData[] = [WINDOW_MAIN, WINDOW_LEFT, WINDOW_RIGHT, WINDOW_TOP];
const sortedDisks = (packing: ApollonianPacking) =>
  packing.disks.map((disk) => [disk.xDot, disk.yDot, disk.beta, disk.depth]).sort();

describe('in-flight accounting', () => {
  it('does not report done while a taken job has not been merged', () => {
    const packing = new ApollonianPacking(windowSeed, { maxDepth: 1 });

    const job = packing.takeWorkerJob();
    const idle = packing.generateBatch();

    expect(packing.pendingFaces).toHaveLength(0);
    expect(packing.inFlightFaces).toHaveLength(4);
    expect(idle).toMatchObject({ processedFaces: 0, pendingFaces: 0, inFlightFaces: 4, done: false });

    const merged = packing.mergeWorkerResult(processPackingFaces(job));

    expect(merged.inFlightFaces).toBe(0);
    expect(packing.inFlightFaces).toHaveLength(0);
    expect(packing.numDisks).toBe(8);
  });

  it('tracks several jobs and reports done only after the last is merged', () => {
    const packing = new ApollonianPacking(windowSeed, { maxDepth: 1 });
    const first = packing.takeWorkerJob(1);
    const second = packing.takeWorkerJob(3);

    expect(packing.inFlightFaces).toHaveLength(4);

    // Results may come back in any order.
    const afterSecond = packing.mergeWorkerResult(processPackingFaces(second));
    expect(afterSecond.inFlightFaces).toBe(1);
    expect(afterSecond.done).toBe(false);

    packing.mergeWorkerResult(processPackingFaces(first));
    expect(packing.inFlightFaces).toHaveLength(0);

    // Drain: the remaining faces all lead to depth 2 and are deferred.
    let stats = packing.generateBatch();
    while (!stats.done) {
      stats = packing.generateBatch();
    }
    expect(packing.numDisks).toBe(8);
  });

  it('gives the same packing whether work runs through jobs or directly', () => {
    const direct = new ApollonianPacking(windowSeed, { maxDepth: 4 });
    direct.generate();

    const viaJobs = new ApollonianPacking(windowSeed, { maxDepth: 4 });
    let stats;
    for (let i = 0; i < 1000 && !stats?.done; i++) {
      const jobs = [viaJobs.takeWorkerJob(5), viaJobs.takeWorkerJob(5), viaJobs.takeWorkerJob(5)];
      for (const job of jobs.reverse()) {
        stats = viaJobs.mergeWorkerResult(processPackingFaces(job));
      }
    }

    expect(stats?.done).toBe(true);
    expect(direct.numDisks).toBe(164);
    expect(sortedDisks(viaJobs)).toEqual(sortedDisks(direct));
  });

  it('treats a result delivered twice as duplicates', () => {
    const packing = new ApollonianPacking(windowSeed, { maxDepth: 1 });
    const result = processPackingFaces(packing.takeWorkerJob());

    packing.mergeWorkerResult(result);
    const before = JSON.stringify(packing);
    const again = packing.mergeWorkerResult(result);

    expect(again).toMatchObject({ addedDisks: 0, duplicateDisks: 8, inFlightFaces: 0 });
    expect(JSON.stringify(packing)).toBe(before);
  });
});

describe('requeueWorkerJob', () => {
  it('puts an abandoned job back so it can be taken again', () => {
    const packing = new ApollonianPacking(windowSeed, { maxDepth: 1 });
    const before = JSON.stringify(packing);
    const job = packing.takeWorkerJob(3);

    expect(packing.requeueWorkerJob(job)).toBe(3);

    expect(packing.inFlightFaces).toHaveLength(0);
    expect([...packing.pendingFaces].sort()).toEqual([...JSON.parse(before).pendingFaces].sort());

    packing.generate();
    expect(packing.numDisks).toBe(8);
  });

  it('ignores faces that are no longer in flight', () => {
    const packing = new ApollonianPacking(windowSeed, { maxDepth: 1 });
    const job = packing.takeWorkerJob(2);
    packing.mergeWorkerResult(processPackingFaces(job));
    const before = JSON.stringify(packing);

    expect(packing.requeueWorkerJob(job)).toBe(0);
    expect(packing.requeueWorkerJob(job)).toBe(0);
    expect(JSON.stringify(packing)).toBe(before);
  });

  it('rejects a job naming a face that does not exist', () => {
    const packing = new ApollonianPacking(windowSeed, { maxDepth: 1 });
    const job = packing.takeWorkerJob(1);
    const bad: PackingWorkerJob = { jobId: job.jobId, faces: [{ ...job.faces[0], face: [0, 1, 99] }] };

    expect(() => packing.requeueWorkerJob(bad)).toThrow('is not a valid face');
    expect(packing.inFlightFaces).toHaveLength(1);
  });
});

describe('recovery when computation throws', () => {
  // TOP and BOTTOM are not tangent, so this is not a real face; its Descartes
  // completion needs sqrt(3) and throws. A valid rational face cannot do this.
  const brokenPacking = () => {
    // Only restored state can name such a face: fromJSON trusts its geometry.
    return ApollonianPacking.fromJSON({
      version: 1,
      disks: [WINDOW_MAIN, WINDOW_TOP, WINDOW_BOTTOM].map((disk) => new KocikDisk(disk).toJSON()),
      edges: [],
      pendingFaces: [[0, 1, 2]],
      deferredFaces: [],
      processedFaces: null,
      maxDepth: 2,
    });
  };

  it('keeps the face pending after generateBatch throws', () => {
    const packing = brokenPacking();

    expect(() => packing.generateBatch()).toThrow('has no exact rational square root');
    expect(packing.pendingFaces).toEqual([[0, 1, 2]]);
    expect(packing.inFlightFaces).toHaveLength(0);
  });

  it('keeps the face pending after generate throws', () => {
    const packing = brokenPacking();

    expect(() => packing.generate()).toThrow('has no exact rational square root');
    expect(packing.pendingFaces).toEqual([[0, 1, 2]]);
    expect(packing.numDisks).toBe(3);
  });
});

describe('saving with work in flight', () => {
  it('saves in-flight faces as pending so a restored packing finishes the work', () => {
    const packing = new ApollonianPacking(windowSeed, { maxDepth: 3 });
    packing.generateBatch({ faceLimit: 2 });
    packing.takeWorkerJob(3);

    const restored = ApollonianPacking.fromJSON(JSON.parse(JSON.stringify(packing)));

    expect(restored.inFlightFaces).toHaveLength(0);
    expect(restored.pendingFaces).toHaveLength(packing.pendingFaces.length + 3);

    restored.generate();
    expect(restored.numDisks).toBe(56);
  });
});

describe('provenance of results', () => {
  const refusal = 'does not come from a job issued by this packing';

  it('refuses a result from another packing and leaves the graph unchanged', () => {
    const source = new ApollonianPacking(windowSeed, { maxDepth: 1 });
    const other = new ApollonianPacking(windowSeed, { maxDepth: 1 });
    const result = processPackingFaces(source.takeWorkerJob());
    const before = JSON.stringify(other);

    expect(() => other.mergeWorkerResult(result)).toThrow(refusal);
    expect(JSON.stringify(other)).toBe(before);
  });

  it('refuses a result taken before the packing was saved and restored', () => {
    const packing = new ApollonianPacking(windowSeed, { maxDepth: 1 });
    const result = processPackingFaces(packing.takeWorkerJob());
    const restored = ApollonianPacking.fromJSON(JSON.parse(JSON.stringify(packing)));

    expect(() => restored.mergeWorkerResult(result)).toThrow(refusal);
    expect(restored.numDisks).toBe(4);
  });

  it('refuses a hand-written result that no job produced', () => {
    const packing = new ApollonianPacking(windowSeed, { maxDepth: 1 });

    expect(() =>
      packing.mergeWorkerResult({
        proposals: [{ face: [1, 2, 3], candidates: [{ xDot: '50', yDot: '50', beta: '9', depth: 1 }] }],
      } as unknown as PackingWorkerResult),
    ).toThrow(refusal);
  });

  it('accepts candidate geometry without re-checking tangency', () => {
    const packing = new ApollonianPacking(windowSeed, { maxDepth: 1 });
    const job = packing.takeWorkerJob(1);
    // Face [0, 1, 2] is taken; the candidate is not tangent to its parents,
    // and is merged anyway because results are trusted.
    const result = {
      jobId: job.jobId,
      proposals: [{ face: job.faces[0].face, candidates: [{ xDot: '50', yDot: '50', beta: '9', depth: 1 }] }],
    };

    expect(packing.mergeWorkerResult(result).addedDisks).toBe(1);
  });
});
