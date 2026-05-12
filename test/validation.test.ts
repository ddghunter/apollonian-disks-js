import { describe, it, expect } from 'vitest';
import Fraction from 'fraction.js';
import {
  assertFinite,
  assertNonZero,
  assertPositive,
  assertNonNegative,
  assertNegative,
  isFiniteScalar,
  isFiniteBeta,
  isZeroBeta,
  isZeroScalar,
  isNonPositiveScalar,
  isNegativeBeta,
  isNegativeScalar,
  isNonNegativeBeta,
  isNonNegativeScalar,
} from '../src/utils';

describe('assertFinite', () => {
  it('does not throw for finite numbers', () => {
    expect(() => assertFinite(1, 'value')).not.toThrow();
    expect(() => assertFinite(0, 'value')).not.toThrow();
    expect(() => assertFinite(-3.14, 'value')).not.toThrow();
  });

  it('does not throw for Fractions', () => {
    expect(() => assertFinite(new Fraction(1, 2), 'value')).not.toThrow();
    expect(() => assertFinite(new Fraction(0), 'value')).not.toThrow();
    expect(() => assertFinite(new Fraction(-3, 4), 'value')).not.toThrow();
  });

  it('throws for NaN', () => {
    expect(() => assertFinite(Number.NaN, 'value')).toThrow(
      'value must be a finite number.'
    );
  });

  it('throws for positive infinity', () => {
    expect(() => assertFinite(Number.POSITIVE_INFINITY, 'value')).toThrow(
      'value must be a finite number.'
    );
  });

  it('throws for negative infinity', () => {
    expect(() => assertFinite(Number.NEGATIVE_INFINITY, 'value')).toThrow(
      'value must be a finite number.'
    );
  });
});

describe('assertNonZero', () => {
  it('does not throw for positive or negative nonzero numbers', () => {
    expect(() => assertNonZero(1, 'value')).not.toThrow();
    expect(() => assertNonZero(-1, 'value')).not.toThrow();
    expect(() => assertNonZero(0.0001, 'value')).not.toThrow();
  });

  it('does not throw for positive or negative nonzero Fractions', () => {
    expect(() => assertNonZero(new Fraction(1, 2), 'value')).not.toThrow();
    expect(() => assertNonZero(new Fraction(-1, 2), 'value')).not.toThrow();
  });

  it('throws for zero number', () => {
    expect(() => assertNonZero(0, 'value')).toThrow(
      'value must be non-zero.'
    );
  });

  it('throws for zero Fraction', () => {
    expect(() => assertNonZero(new Fraction(0), 'value')).toThrow(
      'value must be non-zero.'
    );
  });
});

describe('assertPositive', () => {
  it('does not throw for positive numbers', () => {
    expect(() => assertPositive(1, 'value')).not.toThrow();
    expect(() => assertPositive(0.0001, 'value')).not.toThrow();
  });

  it('does not throw for positive Fractions', () => {
    expect(() => assertPositive(new Fraction(1, 2), 'value')).not.toThrow();
    expect(() => assertPositive(new Fraction(5, 7), 'value')).not.toThrow();
  });

  it('throws for zero number', () => {
    expect(() => assertPositive(0, 'value')).toThrow(
      'value must be positive.'
    );
  });

  it('throws for zero Fraction', () => {
    expect(() => assertPositive(new Fraction(0), 'value')).toThrow(
      'value must be positive.'
    );
  });

  it('throws for negative numbers', () => {
    expect(() => assertPositive(-1, 'value')).toThrow(
      'value must be positive.'
    );
  });

  it('throws for negative Fractions', () => {
    expect(() => assertPositive(new Fraction(-1, 2), 'value')).toThrow(
      'value must be positive.'
    );
  });
});

describe('assertNonNegative', () => {
  it('does not throw for zero or positive numbers', () => {
    expect(() => assertNonNegative(0, 'value')).not.toThrow();
    expect(() => assertNonNegative(1, 'value')).not.toThrow();
    expect(() => assertNonNegative(0.0001, 'value')).not.toThrow();
  });

  it('does not throw for zero or positive Fractions', () => {
    expect(() => assertNonNegative(new Fraction(0), 'value')).not.toThrow();
    expect(() => assertNonNegative(new Fraction(1, 2), 'value')).not.toThrow();
  });

  it('throws for negative numbers', () => {
    expect(() => assertNonNegative(-1, 'value')).toThrow(
      'value must be non-negative.'
    );
  });

  it('throws for negative Fractions', () => {
    expect(() => assertNonNegative(new Fraction(-1, 2), 'value')).toThrow(
      'value must be non-negative.'
    );
  });
});

describe('assertNegative', () => {
  it('does not throw for negative numbers', () => {
    expect(() => assertNegative(-1, 'value')).not.toThrow();
    expect(() => assertNegative(-0.0001, 'value')).not.toThrow();
  });

  it('does not throw for negative Fractions', () => {
    expect(() => assertNegative(new Fraction(-1, 2), 'value')).not.toThrow();
    expect(() => assertNegative(new Fraction(-5, 7), 'value')).not.toThrow();
  });

  it('throws for zero number', () => {
    expect(() => assertNegative(0, 'value')).toThrow(
      'value must be negative.'
    );
  });

  it('throws for zero Fraction', () => {
    expect(() => assertNegative(new Fraction(0), 'value')).toThrow(
      'value must be negative.'
    );
  });

  it('throws for positive numbers', () => {
    expect(() => assertNegative(1, 'value')).toThrow(
      'value must be negative.'
    );
  });

  it('throws for positive Fractions', () => {
    expect(() => assertNegative(new Fraction(1, 2), 'value')).toThrow(
      'value must be negative.'
    );
  });
});

describe('scalar predicate helpers', () => {
  it('isFiniteScalar works for numbers and Fractions', () => {
    expect(isFiniteScalar(1)).toBe(true);
    expect(isFiniteScalar(-3.14)).toBe(true);
    expect(isFiniteScalar(Number.NaN)).toBe(false);
    expect(isFiniteScalar(Number.POSITIVE_INFINITY)).toBe(false);
    expect(isFiniteScalar(Number.NEGATIVE_INFINITY)).toBe(false);

    expect(isFiniteScalar(new Fraction(0))).toBe(true);
    expect(isFiniteScalar(new Fraction(1, 2))).toBe(true);
    expect(isFiniteScalar(new Fraction(-1, 2))).toBe(true);
  });

  it('isFiniteScalar throws for invalid scalar types', () => {
    expect(() => isFiniteScalar('string' as any)).toThrow('Invalid Scalar type.');
    expect(() => isFiniteScalar({} as any)).toThrow('Invalid Scalar type.');
    expect(() => isFiniteScalar(null as any)).toThrow('Invalid Scalar type.');
    expect(() => isFiniteScalar(undefined as any)).toThrow('Invalid Scalar type.');
  });

  it('isZeroScalar works for numbers and Fractions', () => {
    expect(isZeroScalar(0)).toBe(true);
    expect(isZeroScalar(1)).toBe(false);
    expect(isZeroScalar(-1)).toBe(false);

    expect(isZeroScalar(new Fraction(0))).toBe(true);
    expect(isZeroScalar(new Fraction(1, 2))).toBe(false);
    expect(isZeroScalar(new Fraction(-1, 2))).toBe(false);
  });

  it('isZeroScalar throws for invalid scalar types', () => {
    expect(() => isZeroScalar('string' as any)).toThrow('Invalid Scalar type.');
    expect(() => isZeroScalar({} as any)).toThrow('Invalid Scalar type.');
    expect(() => isZeroScalar(null as any)).toThrow('Invalid Scalar type.');
    expect(() => isZeroScalar(undefined as any)).toThrow('Invalid Scalar type.');
  });

  it('isNonPositiveScalar works for numbers and Fractions', () => {
    expect(isNonPositiveScalar(-1)).toBe(true);
    expect(isNonPositiveScalar(0)).toBe(true);
    expect(isNonPositiveScalar(1)).toBe(false);

    expect(isNonPositiveScalar(new Fraction(-1, 2))).toBe(true);
    expect(isNonPositiveScalar(new Fraction(0))).toBe(true);
    expect(isNonPositiveScalar(new Fraction(1, 2))).toBe(false);
  });

  it('isNonPositiveScalar throws for invalid scalar types', () => {
    expect(() => isNonPositiveScalar('string' as any)).toThrow('Invalid Scalar type.');
    expect(() => isNonPositiveScalar({} as any)).toThrow('Invalid Scalar type.');
    expect(() => isNonPositiveScalar(null as any)).toThrow('Invalid Scalar type.');
    expect(() => isNonPositiveScalar(undefined as any)).toThrow('Invalid Scalar type.');
  });

  it('isNegativeScalar works for numbers and Fractions', () => {
    expect(isNegativeScalar(-1)).toBe(true);
    expect(isNegativeScalar(0)).toBe(false);
    expect(isNegativeScalar(1)).toBe(false);

    expect(isNegativeScalar(new Fraction(-1, 2))).toBe(true);
    expect(isNegativeScalar(new Fraction(0))).toBe(false);
    expect(isNegativeScalar(new Fraction(1, 2))).toBe(false);
  });

  it('isNegativeScalar throws for invalid scalar types', () => {
    expect(() => isNegativeScalar('string' as any)).toThrow('Invalid Scalar type.');
    expect(() => isNegativeScalar({} as any)).toThrow('Invalid Scalar type.');
    expect(() => isNegativeScalar(null as any)).toThrow('Invalid Scalar type.');
    expect(() => isNegativeScalar(undefined as any)).toThrow('Invalid Scalar type.');
  });

  it('isNonNegativeScalar works for numbers and Fractions', () => {
    expect(isNonNegativeScalar(-1)).toBe(false);
    expect(isNonNegativeScalar(0)).toBe(true);
    expect(isNonNegativeScalar(1)).toBe(true);

    expect(isNonNegativeScalar(new Fraction(-1, 2))).toBe(false);
    expect(isNonNegativeScalar(new Fraction(0))).toBe(true);
    expect(isNonNegativeScalar(new Fraction(1, 2))).toBe(true);
  });

  it('isNonNegativeScalar throws for invalid scalar types', () => {
    expect(() => isNonNegativeScalar('string' as any)).toThrow('Invalid Scalar type.');
    expect(() => isNonNegativeScalar({} as any)).toThrow('Invalid Scalar type.');
    expect(() => isNonNegativeScalar(null as any)).toThrow('Invalid Scalar type.');
    expect(() => isNonNegativeScalar(undefined as any)).toThrow('Invalid Scalar type.');
  });
});

describe('beta predicate helpers', () => {
  it('isFiniteBeta returns false for null', () => {
    expect(isFiniteBeta(null)).toBe(false);
  });

  it('isFiniteBeta delegates to isFiniteScalar otherwise', () => {
    expect(isFiniteBeta(1)).toBe(true);
    expect(isFiniteBeta(Number.NaN)).toBe(false);
    expect(isFiniteBeta(Number.POSITIVE_INFINITY)).toBe(false);
    expect(isFiniteBeta(new Fraction(0))).toBe(true);
    expect(isFiniteBeta(new Fraction(1, 2))).toBe(true);
  });

  it('isZeroBeta returns false for null', () => {
    expect(isZeroBeta(null)).toBe(false);
  });

  it('isZeroBeta delegates to isZeroScalar otherwise', () => {
    expect(isZeroBeta(0)).toBe(true);
    expect(isZeroBeta(1)).toBe(false);
    expect(isZeroBeta(new Fraction(0))).toBe(true);
    expect(isZeroBeta(new Fraction(1, 2))).toBe(false);
  });

  it('isNegativeBeta returns false for null', () => {
    expect(isNegativeBeta(null)).toBe(false);
  });

  it('isNegativeBeta delegates to isNegativeScalar otherwise', () => {
    expect(isNegativeBeta(-1)).toBe(true);
    expect(isNegativeBeta(0)).toBe(false);
    expect(isNegativeBeta(1)).toBe(false);
    expect(isNegativeBeta(new Fraction(-1, 2))).toBe(true);
    expect(isNegativeBeta(new Fraction(0))).toBe(false);
    expect(isNegativeBeta(new Fraction(1, 2))).toBe(false);
  });

  it('isNonNegativeBeta returns false for null', () => {
    expect(isNonNegativeBeta(null)).toBe(false);
  });

  it('isNonNegativeBeta delegates to isNonNegativeScalar otherwise', () => {
    expect(isNonNegativeBeta(-1)).toBe(false);
    expect(isNonNegativeBeta(0)).toBe(true);
    expect(isNonNegativeBeta(1)).toBe(true);
    expect(isNonNegativeBeta(new Fraction(-1, 2))).toBe(false);
    expect(isNonNegativeBeta(new Fraction(0))).toBe(true);
    expect(isNonNegativeBeta(new Fraction(1, 2))).toBe(true);
  });
});