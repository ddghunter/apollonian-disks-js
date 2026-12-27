# Reference Packings

These files were not produced by this library. They were downloaded from
"Apollonian gasket drawing" at <https://aldenbradford.com/Apollo/>, a separate
program, and `test/reference.test.ts` checks that this library generates the
same disks from the same seeds.

Each file is named after three of its seed bends. The columns are:

- `bend`: the curvature, 1/radius. The enclosing circle has a negative bend.
- `x`, `y`: the center, as decimals.

| File | Seed bends | Disks | How the program was stopped |
|---|---|---|---|
| `2-2-3_packing.csv` | -1, 2, 2, 3 | 488 | 5 generations |
| `11-14-15_packing.csv` | -6, 11, 14, 15 | 307 | 8 generations, bends up to 999 |
| `18-23-27_packing.csv` | -10, 18, 23, 27 | 158 | bends up to 999 |

Generations are counted from the four seed disks, so the test seeds the
library with the first four rows of each file.

## Reading The Decimals Exactly

The bends are integers, so `x * bend` and `y * bend` are rationals whose
denominator is fixed by the seeds: 1, 30 and 10 for the three files. The test
rounds each product to the nearest such fraction and requires the decimal to
be within 1e-9 of it, then compares exact values. Nothing is compared within
a tolerance.
