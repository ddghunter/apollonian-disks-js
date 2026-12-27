// Type-checks the published CommonJS declarations (dist/index.d.ts).

import type { KocikDiskData, PackingDisk, PackingEdge } from 'apollonian-disks';
import { ApollonianPacking, Fraction, KocikDisk } from 'apollonian-disks';

const seed: KocikDiskData[] = [
  { xDot: 0, yDot: 0, beta: -1 },
  { xDot: -1, yDot: 0, beta: 2 },
  { xDot: 1, yDot: 0, beta: 2 },
];

const packing = new ApollonianPacking(seed, { maxDepth: 1 });
const disk: Readonly<PackingDisk> = packing.disks[0];
const edge: PackingEdge = packing.edges[0];
const beta: string = disk.beta;
const exact = new KocikDisk({ xDot: '1/3', yDot: '0', beta: '2' });
const restored: ApollonianPacking = ApollonianPacking.fromJSON(JSON.parse(JSON.stringify(packing)));
const decoded: KocikDisk = KocikDisk.fromJSON(exact.toJSON());
// Fraction is exported as a value and as a type.
const half: Fraction = new Fraction(1, 2);
const halved: KocikDisk = exact.dilate(half);
const tangent: boolean = new KocikDisk(seed[1]).isTangentTo(new KocikDisk(seed[2]));

// Stored records are read-only.
// @ts-expect-error
packing.disks[0].beta = '1';
// @ts-expect-error
packing.edges[0][0] = 1;

export { beta, decoded, disk, edge, exact, half, halved, restored, tangent };
