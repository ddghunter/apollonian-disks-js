import { describe, it, expect } from 'vitest';

import { KocikDisk } from '../src/disks';
import { isDescartesConfiguration } from '../src/math';
import {
  WINDOW_MAIN as WINDOW_MAIN_INIT,
  WINDOW_LEFT as WINDOW_LEFT_INIT,
  WINDOW_RIGHT as WINDOW_RIGHT_INIT,
  WINDOW_TOP as WINDOW_TOP_INIT,
  WINDOW_BOTTOM as WINDOW_BOTTOM_INIT,
  WINDOW_LEFT_RIGHT_TOP_CONJUGATE as WINDOW_LEFT_RIGHT_TOP_CONJUGATE_INIT,
} from './data';


// ------------------------------------------------------------------------
// CONSTANTS
// ------------------------------------------------------------------------
const WINDOW_MAIN = new KocikDisk(WINDOW_MAIN_INIT);
const WINDOW_LEFT = new KocikDisk(WINDOW_LEFT_INIT);
const WINDOW_RIGHT = new KocikDisk(WINDOW_RIGHT_INIT);
const WINDOW_TOP = new KocikDisk(WINDOW_TOP_INIT);
const WINDOW_BOTTOM = new KocikDisk(WINDOW_BOTTOM_INIT);
const WINDOW_LEFT_RIGHT_TOP_CONJUGATE = new KocikDisk(WINDOW_LEFT_RIGHT_TOP_CONJUGATE_INIT);

// ------------------------------------------------------------------------
// TESTS
// ------------------------------------------------------------------------
describe('isDescartesConfiguration', () => {
  it('returns true for a valid Descartes configuration of 4 tangent disks', () => {
    const disks = [
      WINDOW_MAIN,
      WINDOW_LEFT,
      WINDOW_RIGHT,
      WINDOW_TOP,
    ];

    expect(isDescartesConfiguration(disks)).toBe(true);
  });

  it('returns true for a valid Descartes configuration of 3 tangent disks', () => {
    const disks = [
      WINDOW_MAIN,
      WINDOW_LEFT,
      WINDOW_TOP,
    ];

    expect(isDescartesConfiguration(disks)).toBe(true);
  });

  it('returns false when one pair is not tangent', () => {
    const disks = [
      WINDOW_MAIN,
      WINDOW_TOP,
      WINDOW_BOTTOM,
    ];

    expect(isDescartesConfiguration(disks)).toBe(false);
  });

  it('returns false for a 4-disk list containing a non-tangent pair', () => {
    const disks = [
      WINDOW_MAIN,
      WINDOW_LEFT,
      WINDOW_TOP,
      WINDOW_BOTTOM,
    ];

    expect(isDescartesConfiguration(disks)).toBe(false);
  });

  it('throws when fewer than 3 disks are provided', () => {
    const disks = [
      WINDOW_MAIN,
      WINDOW_LEFT,
    ];

    expect(() => isDescartesConfiguration(disks)).toThrow(
      'Descartes configuration must consist of only 3 or 4 disks.'
    );
  });

  it('throws when more than 4 disks are provided', () => {
    const disks = [
      WINDOW_MAIN,
      WINDOW_LEFT,
      WINDOW_RIGHT,
      WINDOW_TOP,
      WINDOW_BOTTOM,
    ];

    expect(() => isDescartesConfiguration(disks)).toThrow(
      'Descartes configuration must consist of only 3 or 4 disks.'
    );
  });

  it('returns true for another valid 4-disk Descartes configuration', () => {
    const disks = [
      WINDOW_LEFT,
      WINDOW_RIGHT,
      WINDOW_TOP,
      WINDOW_LEFT_RIGHT_TOP_CONJUGATE,
    ];

    expect(isDescartesConfiguration(disks)).toBe(true);
  });
});
