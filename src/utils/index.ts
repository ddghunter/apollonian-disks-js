// src/utils.ts
import { Fraction, parseRational } from '../fraction';

import type { Scalar, ScalarInput } from '../types';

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

export function toFraction(value: ScalarInput): Fraction {
  const scalar = toScalar(value);
  if (scalar instanceof Fraction) {
    return scalar;
  }

  if (!Number.isFinite(scalar)) {
    throw new Error(`${scalar} cannot be converted to an exact rational.`);
  }

  return new Fraction(scalar);
}

/**
 * Checks an input value and parses it if it is a rational string.
 *
 * A JavaScript number is accepted only when it is certain to be the value
 * the caller meant: a safe integer, or an infinity or NaN for the callers
 * that give those a meaning or their own error. A number such as 0.1 is a
 * binary approximation, not one tenth, and an integer beyond 2^53 may
 * already have been rounded, so both are rejected rather than guessed at.
 */
export function toScalar(value: ScalarInput): Scalar {
  if (typeof value === 'string') {
    return parseRational(value);
  }

  if (typeof value === 'number' && Number.isFinite(value) && !Number.isSafeInteger(value)) {
    throw new Error(
      `The number ${value} is not an exact input; pass a safe integer, a Fraction, `
      + 'or a rational string such as "1/10".',
    );
  }

  return value;
}
