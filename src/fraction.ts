import FractionJs from 'fraction.js';

/**
 * The exact rational class from fraction.js, re-exported as both a value and
 * a type.
 *
 * The CommonJS declarations shipped by fraction.js export the class as a
 * value only, so a declaration file that writes `Fraction` as a type fails to
 * compile for CommonJS TypeScript consumers. Deriving the type from the
 * value works under both its CommonJS and ESM declarations.
 */
export const Fraction = FractionJs;
export type Fraction = InstanceType<typeof FractionJs>;

/**
 * An exact rational written as an integer or as numerator/denominator, for
 * example "5" or "-7/3". This is how exact values are stored in packing
 * records and sent to workers: unlike a Fraction it survives `postMessage`
 * and JSON unchanged, and unlike a number it never rounds.
 */
export type RationalString = string;

/**
 * The longest rational string the library reads or writes, counting the
 * sign, the slash and the denominator. Generation keeps values far below
 * this; applying many transforms in a row is what reaches it.
 */
export const MAX_RATIONAL_LENGTH = 1024;

const RATIONAL_PATTERN = /^(-?\d+)(?:\/(\d+))?$/;

function assertWithinLimit(length: number): void {
  if (length > MAX_RATIONAL_LENGTH) {
    throw new Error(
      `An exact value is ${length} characters long; the limit is ${MAX_RATIONAL_LENGTH}. `
      + 'Values this long usually come from applying many transforms in a row.',
    );
  }
}

export function parseRational(text: string): Fraction {
  // Checked first, so an oversized input is never converted to a BigInt.
  assertWithinLimit(text.length);

  const match = RATIONAL_PATTERN.exec(text);
  const denominator = match?.[2] === undefined ? 1n : BigInt(match[2]);

  if (!match || denominator === 0n) {
    throw new Error(
      `"${text}" is not an exact rational; expected an integer or numerator/denominator such as "-7/3".`,
    );
  }

  return new Fraction(BigInt(match[1]), denominator);
}

/** The canonical form: lowest terms, sign on the numerator, no "/1". */
export function formatRational(value: Fraction): RationalString {
  const numerator = value.s < 0n ? -value.n : value.n;
  const text = value.d === 1n ? `${numerator}` : `${numerator}/${value.d}`;
  assertWithinLimit(text.length);
  return text;
}
