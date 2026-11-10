import { Fraction } from '../fraction';

export function sqrtFraction(value: Fraction): Fraction {
  if (value.compare(0) < 0) {
    throw new Error(`Cannot take square root of negative Fraction ${value.toFraction()}.`);
  }

  const numeratorRoot = bigintSqrt(value.n);
  const denominatorRoot = bigintSqrt(value.d);

  if (numeratorRoot * numeratorRoot === value.n && denominatorRoot * denominatorRoot === value.d) {
    return new Fraction(value.s < 0 ? -numeratorRoot : numeratorRoot, denominatorRoot);
  }

  // No floating-point fallback: an approximate root would be rejected later by
  // the exact tangency checks, silently dropping geometry.
  throw new Error(
    `${value.toFraction()} has no exact rational square root; irrational values are not supported.`,
  );
}

export function bigintSqrt(value: bigint): bigint {
  if (value < 0n) {
    throw new Error('Cannot take square root of a negative bigint.');
  }

  if (value < 2n) {
    return value;
  }

  let low = 1n;
  let high = value;
  let result = 1n;

  while (low <= high) {
    const mid = (low + high) / 2n;
    const square = mid * mid;

    if (square === value) {
      return mid;
    }

    if (square < value) {
      result = mid;
      low = mid + 1n;
    } else {
      high = mid - 1n;
    }
  }

  return result;
}
