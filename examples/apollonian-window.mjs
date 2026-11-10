// Generates three layers of the Apollonian window and prints a summary.
//
//   npm run build
//   node examples/apollonian-window.mjs
import { ApollonianPacking, KocikDisk, parseRational } from 'apollonian-disks';

// Four mutually tangent disks: an enclosing disk of curvature -1 and three
// disks inside it. Coordinates are Kocik's (xDot, yDot, beta) = (x/r, y/r, 1/r).
const seed = [
  { xDot: 0, yDot: 0, beta: -1 },
  { xDot: -1, yDot: 0, beta: 2 },
  { xDot: 1, yDot: 0, beta: 2 },
  { xDot: 0, yDot: 2, beta: 3 },
];

const packing = new ApollonianPacking(seed, { maxDepth: 3 });
packing.generate();

console.log(`${packing.numDisks} disks, ${packing.edges.length} tangencies`);

// Stored coordinates are exact rational strings such as "3" or "-7/3".
const byCurvature = new Map();
for (const disk of packing.disks) {
  byCurvature.set(disk.beta, (byCurvature.get(disk.beta) ?? 0) + 1);
}
const ascending = (a, b) => parseRational(a[0]).compare(parseRational(b[0]));
for (const [curvature, count] of [...byCurvature].sort(ascending)) {
  console.log(`  curvature ${curvature}: ${count}`);
}

// Convert a stored record back to an exact disk to ask geometric questions.
const newest = new KocikDisk(packing.disks[packing.numDisks - 1]);
console.log(
  `last disk: center (${newest.x.toFraction()}, ${newest.y.toFraction()}), radius ${newest.r.toFraction()}`,
);
