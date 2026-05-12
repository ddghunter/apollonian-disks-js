// test/data.ts

import type { KocikDiskData } from '../src/types';

// ------------------------------------------------------------------------
// APOLLONIAN WINDOW DATA
// ------------------------------------------------------------------------
export const WINDOW_MAIN: KocikDiskData = { xDot: 0, yDot: 0, beta: -1 };
export const WINDOW_LEFT: KocikDiskData = { xDot: -1, yDot: 0, beta: 2 };
export const WINDOW_RIGHT: KocikDiskData = { xDot: 1, yDot: 0, beta: 2 };
export const WINDOW_TOP: KocikDiskData = { xDot: 0, yDot: 2, beta: 3 };
export const WINDOW_BOTTOM: KocikDiskData = { xDot: 0, yDot: -2, beta: 3 };
export const WINDOW_LEFT_RIGHT_TOP_CONJUGATE: KocikDiskData = { xDot: 0, yDot: 4, beta: 15 };
