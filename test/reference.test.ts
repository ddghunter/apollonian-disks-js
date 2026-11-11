// Packings produced by a separate program, compared disk for disk with what
// this library generates from the same seeds. See data/README.md for where
// the files come from and how they are read.
/// <reference types="vite/client" />
import { describe, expect, it } from 'vitest';

import { formatRational, parseRational } from '../src/fraction';
import { ApollonianPacking } from '../src/packing';

interface Reference {
  file: string;
  /** Every `x * bend` and `y * bend` in the file is a whole multiple of 1/denominator. */
  denominator: number;
  /** How the other program was stopped when it wrote the file. */
  limit: { maxDepth: number } | { maxCurvature: number };
}

const MAX_BEND = 999;

const FILES = import.meta.glob<string>('../data/*.csv', { query: '?raw', import: 'default', eager: true });

const REFERENCES: Reference[] = [
  { file: '2-2-3_packing.csv', denominator: 1, limit: { maxDepth: 5 } },
  { file: '11-14-15_packing.csv', denominator: 30, limit: { maxDepth: 8 } },
  { file: '18-23-27_packing.csv', denominator: 10, limit: { maxCurvature: MAX_BEND } },
];

interface Row {
  beta: number;
  xDot: string;
  yDot: string;
}

/**
 * The file holds centers as decimals. With an integer bend, center * bend is
 * a rational with a known denominator, so the exact value is the nearest
 * multiple of 1/denominator. The decimal must sit close enough to it that no
 * other multiple is possible.
 */
function exact(decimal: number, beta: number, denominator: number): string {
  const scaled = decimal * beta * denominator;
  const nearest = Math.round(scaled);
  expect(Math.abs(scaled - nearest)).toBeLessThan(1e-9);
  return formatRational(parseRational(`${nearest}/${denominator}`));
}

function readReference({ file, denominator }: Reference): Row[] {
  const lines = FILES[`../data/${file}`].trim().split('\n');
  expect(lines[0]).toBe('bend, x, y');
  return lines.slice(1).map((line) => {
    const [beta, x, y] = line.split(',').map(Number);
    return { beta, xDot: exact(x, beta, denominator), yDot: exact(y, beta, denominator) };
  });
}

const keyOf = (row: { beta: number | string; xDot: string; yDot: string }) => `${row.beta}|${row.xDot}|${row.yDot}`;

describe('packings from an independent program', () => {
  it.each(REFERENCES)('$file matches generation from its first four disks', (reference) => {
    const rows = readReference(reference);
    const expected = rows.map(keyOf).sort();
    expect(new Set(expected).size).toBe(rows.length);

    // The other program counts generations from four seed disks.
    const packing = new ApollonianPacking(rows.slice(0, 4), { ...reference.limit, trackEdges: false });
    packing.generate();

    const generated = packing.disks
      .filter((disk) => Number(disk.beta) <= MAX_BEND)
      .map(keyOf)
      .sort();
    expect(generated).toEqual(expected);
  });
});
