import { computeDescartesCandidates } from '../math';
import type { PackingWorkerJob, PackingWorkerResult } from '../types';

export function processPackingFaces(job: PackingWorkerJob): PackingWorkerResult {
  return {
    jobId: job.jobId,
    proposals: job.faces.map(({ face, parents }) => ({
      face,
      candidates: computeDescartesCandidates(parents),
    })),
  };
}
