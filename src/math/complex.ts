import { Fraction } from '../fraction';

import type { Scalar } from '../types';
import { toFraction } from '../utils';
import { sqrtFraction } from './fraction';

export type ComplexFraction = {
  re: Fraction;
  im: Fraction;
};

export function complexAdd(a: ComplexFraction, b: ComplexFraction): ComplexFraction {
  return { re: a.re.add(b.re), im: a.im.add(b.im) };
}

export function complexSub(a: ComplexFraction, b: ComplexFraction): ComplexFraction {
  return { re: a.re.sub(b.re), im: a.im.sub(b.im) };
}

export function complexScale(value: ComplexFraction, factor: Scalar): ComplexFraction {
  const fraction = toFraction(factor);
  return { re: value.re.mul(fraction), im: value.im.mul(fraction) };
}

export function complexMul(a: ComplexFraction, b: ComplexFraction): ComplexFraction {
  return {
    re: a.re.mul(b.re).sub(a.im.mul(b.im)),
    im: a.re.mul(b.im).add(a.im.mul(b.re)),
  };
}

export function complexSqrt(value: ComplexFraction): ComplexFraction {
  if (value.im.equals(0)) {
    if (value.re.compare(0) >= 0) {
      return { re: sqrtFraction(value.re), im: new Fraction(0) };
    }

    return { re: new Fraction(0), im: sqrtFraction(value.re.neg()) };
  }

  const modulus = sqrtFraction(value.re.mul(value.re).add(value.im.mul(value.im)));
  const re = sqrtFraction(modulus.add(value.re).div(2));
  const imMagnitude = sqrtFraction(modulus.sub(value.re).div(2));
  const im = value.im.compare(0) < 0 ? imMagnitude.neg() : imMagnitude;

  return { re, im };
}
