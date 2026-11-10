import { Fraction } from '../fraction';

import { KocikDisk } from '../disks';
import type { KocikDiskLike, PackingDisk } from '../types';
import { isFiniteScalar, isZeroScalar } from '../utils/validation';
import {
  complexAdd,
  complexMul,
  complexScale,
  complexSqrt,
  complexSub,
} from './complex';
import { sqrtFraction } from './fraction';


export function computeDescartesCandidates(disks: PackingDisk[]): PackingDisk[] {
  if (disks.length !== 3) {
    throw new Error(`Descartes generation requires exactly 3 disks, received ${disks.length}.`);
  }

  const kocikDisks = disks.map((disk) => new KocikDisk(disk));

  for (const disk of kocikDisks) {
    if (!disk.isDisk || !isFiniteScalar(disk.r) || isZeroScalar(disk.r)) {
      throw new Error('Descartes generation currently supports only finite disks.');
    }
  }

  const betaSum = kocikDisks.reduce(
    (sum, disk) => sum.add(disk.vectorBeta),
    new Fraction(0),
  );
  const betaPairSum = kocikDisks[0].vectorBeta.mul(kocikDisks[1].vectorBeta)
    .add(kocikDisks[1].vectorBeta.mul(kocikDisks[2].vectorBeta))
    .add(kocikDisks[2].vectorBeta.mul(kocikDisks[0].vectorBeta));
  const betaRoot = sqrtFraction(betaPairSum);
  const betaCandidates = [
    betaSum.add(betaRoot.mul(2)),
    betaSum.sub(betaRoot.mul(2)),
  ];

  const centers = kocikDisks.map((disk) => ({ re: disk.xDot, im: disk.yDot }));
  const centerSum = centers.reduce(
    (sum, center) => complexAdd(sum, center),
    { re: new Fraction(0), im: new Fraction(0) },
  );
  const centerPairSum = complexAdd(
    complexAdd(
      complexMul(centers[0], centers[1]),
      complexMul(centers[1], centers[2]),
    ),
    complexMul(centers[2], centers[0]),
  );
  const centerRoot = complexSqrt(centerPairSum);
  const centerCandidates = [
    complexAdd(centerSum, complexScale(centerRoot, 2)),
    complexSub(centerSum, complexScale(centerRoot, 2)),
  ];

  const depth = Math.max(...kocikDisks.map((disk) => disk.depth ?? 0)) + 1;
  const candidates: PackingDisk[] = [];
  const candidateKeys = new Set<string>();

  for (const beta of betaCandidates) {
    if (beta.equals(0)) {
      continue;
    }

    for (const center of centerCandidates) {
      const candidate = new KocikDisk({
        xDot: center.re,
        yDot: center.im,
        beta,
        depth,
      });

      if (!kocikDisks.every((disk) => candidate.isTangentTo(disk))) {
        continue;
      }

      const key = candidate.packingDiskKey;
      if (!candidateKeys.has(key)) {
        candidateKeys.add(key);
        candidates.push(candidate.toPackingDisk());
      }
    }
  }

  return candidates;
}

export function isDescartesConfiguration(disks: KocikDiskLike[]): boolean {
  if (disks.length < 3 || disks.length > 4) {
    throw new Error('Descartes configuration must consist of only 3 or 4 disks.');
  }

  for (let i = 0; i < disks.length; i++) {
    const diskA = disks[i];
    for (let j = i + 1; j < disks.length; j++) {
      const diskB = disks[j];
      if (!diskA.isTangentTo(diskB)) {
        return false;
      }
    }
  }

  return true;
}

export function arePackingDisksTangent(a: PackingDisk, b: PackingDisk): boolean {
  return new KocikDisk(a).isTangentTo(new KocikDisk(b));
}

export function isPackingDescartesConfiguration(disks: PackingDisk[]): boolean {
  return isDescartesConfiguration(disks.map((disk) => new KocikDisk(disk)));
}
