// Loads the built package by name through the `require` entry of the exports
// map. Run `npm run build` first.
const assert = require('node:assert/strict');
const { ApollonianPacking, Fraction, KocikDisk } = require('apollonian-disks');

const seed = [
  { xDot: 0, yDot: 0, beta: -1 },
  { xDot: -1, yDot: 0, beta: 2 },
  { xDot: 1, yDot: 0, beta: 2 },
  { xDot: 0, yDot: 2, beta: 3 },
];

const packing = new ApollonianPacking(seed, { maxDepth: 2 });
packing.generate();

assert.equal(packing.numDisks, 20);
assert.equal(ApollonianPacking.fromJSON(JSON.parse(JSON.stringify(packing))).numDisks, 20);
assert.equal(new KocikDisk(seed[1]).isTangentTo(new KocikDisk(seed[2])), true);
assert.equal(new KocikDisk({ xDot: 0, yDot: 0, beta: new Fraction(7, 2) }).vectorBeta.equals('7/2'), true);

console.log('CommonJS consumer: ok');
