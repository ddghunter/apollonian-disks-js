// src/validation.ts
import { Fraction } from '../fraction';

import type { Scalar } from '../types';


export function scalarEqual(a: Scalar, b: Scalar, negative: boolean = false): boolean {
  if (typeof a === 'number' && typeof b === 'number') {
    if (negative) {
      return a === -b;
    }
    return a === b;
  }

  if (a instanceof Fraction && b instanceof Fraction) {
    if (negative) {
      return a.equals(b.neg());
    }
    return a.equals(b);
  }

  throw new Error('Cannot compare Scalars of different types.');
}


export function assertFinite(value: Scalar, name: string): void {
  if (!isFiniteScalar(value)) {
    throw new Error(`${name} must be a finite number.`);
  }
};

export function assertNonZero(value: Scalar, name: string): void {
  if (isZeroScalar(value)) {
    throw new Error(`${name} must be non-zero.`);
  }
};

export function assertPositive(value: Scalar, name: string): void {
  if (isNonPositiveScalar(value)) {
    throw new Error(`${name} must be positive.`);
  }
};

export function assertNonNegative(value: Scalar, name: string): void {
  if (isNegativeScalar(value)) {
    throw new Error(`${name} must be non-negative.`);
  }
};

export function assertNegative(value: Scalar, name: string): void {
  if (isNonNegativeScalar(value)) {
    throw new Error(`${name} must be negative.`);
  }
};

export function isFiniteScalar(value: Scalar): boolean {
  if (typeof value === 'number') {
    return Number.isFinite(value);
  }

  if (value instanceof Fraction) {
    return true; // Fractions are always finite (no NaN/Infinity)
  }

  throw new Error('Invalid Scalar type.');
}

export function isFiniteBeta(value: Scalar | null): boolean {
  if (value === null) {
    return false; // Treat null beta as non-finite for normalization purposes
  }

  return isFiniteScalar(value);
}

export function isZeroBeta(value: Scalar | null): boolean {
  if (value === null) {
    return false; // Treat null beta as non-zero for orientation purposes
  }

  return isZeroScalar(value);
}

export function isZeroScalar(value: Scalar): boolean {
  if (typeof value === 'number') {
    return value === 0;
  }

  if (value instanceof Fraction) {
    return value.n === 0n; // A fraction is zero if its numerator is zero
  }

  throw new Error('Invalid Scalar type.');
}

export function isNonPositiveScalar(value: Scalar): boolean {
  if (typeof value === 'number') {
    return value <= 0;
  }

  if (value instanceof Fraction) {
    return value.s < 0 || (value.s > 0 && value.n === 0n); // Negative or zero
  }

  throw new Error('Invalid Scalar type.');
}

export function isNegativeBeta(value: Scalar | null): boolean {
  if (value === null) {
    return false; // Treat null beta as non-negative for orientation purposes
  }

  return isNegativeScalar(value);
}

export function isNegativeScalar(value: Scalar): boolean {
  if (typeof value === 'number') {
    return value < 0;
  }

  if (value instanceof Fraction) {
    return value.s < 0; // Negative
  }

  throw new Error('Invalid Scalar type.');
}

export function isNonNegativeBeta(value: Scalar | null): boolean {
  if (value === null) {
    return false; // Treat null beta as negative for orientation purposes
  }

  return isNonNegativeScalar(value);
}

export function isNonNegativeScalar(value: Scalar): boolean {
  if (typeof value === 'number') {
    return value >= 0;
  }

  if (value instanceof Fraction) {
    return value.s > 0 || (value.s < 0 && value.n === 0n); // Positive or zero
  }

  throw new Error('Invalid Scalar type.');
}