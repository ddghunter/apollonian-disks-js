import { bench, describe } from 'vitest';

import { KocikDisk } from '../src/disks';
import type { 
  BetaLike,
  EuclideanDisk,
  KocikDiskLike,
  Point,
  Scalar,
} from '../src/types';
import { toFraction } from '../src/utils';


// Example helpers (you'll replace these)
function collideSqrt(a: EuclideanDisk, b: EuclideanDisk) {
  const dx = toFraction(a.x).sub(toFraction(b.x));
  const dy = toFraction(a.y).sub(toFraction(b.y));
  return Math.sqrt(dx.mul(dx).add(dy.mul(dy)).valueOf()) <= (toFraction(a.r).add(toFraction(b.r))).valueOf();
}

function collideSquared(a: EuclideanDisk, b: EuclideanDisk) {
  const dx = toFraction(a.x).sub(toFraction(b.x));
  const dy = toFraction(a.y).sub(toFraction(b.y));
  return dx.mul(dx).add(dy.mul(dy)).lte((toFraction(a.r).add(toFraction(b.r))).pow(2));
}

function collideKocik(a: KocikDisk, b: KocikDisk) {
  return a.innerProduct(b).valueOf() <= 1; // adjust based on your convention
}

function randomDisk() {
  return {
    x: Math.random() * 100,
    y: Math.random() * 100,
    r: Math.random() * 10 + 0.1,
  };
}

const pairs = Array.from({ length: 10000 }, () => [
  randomDisk(),
  randomDisk(),
]);

const kocikPairs = pairs.map(([a, b]) => [
  KocikDisk.fromEuclidean(a),
  KocikDisk.fromEuclidean(b),
]);


describe('collision benchmarks', () => {
  bench('sqrt method', () => {
    for (const [a, b] of pairs) {
      collideSqrt(a, b);
    }
  });

  bench('squared distance', () => {
    for (const [a, b] of pairs) {
      collideSquared(a, b);
    }
  });

  bench('kocik inner product', () => {
    for (const [a, b] of kocikPairs) {
      // Precomputed beforehand for fairness
      collideKocik(a, b);
    }
  });
});
