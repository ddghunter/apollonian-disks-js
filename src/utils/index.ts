// src/utils.ts
import Fraction from 'fraction.js';

import type { Scalar } from '../types';

export { 
  scalarEqual, 
  assertFinite, 
  assertNonZero, 
  assertPositive, 
  assertNonNegative, 
  assertNegative,
  isFiniteBeta,
  isFiniteScalar,
  isNegativeBeta,
  isNegativeScalar,
  isNonNegativeBeta,
  isNonNegativeScalar,
  isNonPositiveScalar,
  isZeroBeta,
  isZeroScalar,
} from './validation';

export function toFraction(value: Scalar): Fraction {
  return value instanceof Fraction ? value : new Fraction(value);
}
