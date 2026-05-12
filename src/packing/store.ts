import { KocikDisk } from '../disks';
import type {
  KocikDiskData,
  PackingDisk,
  PackingEdge,
  PackingFace,
  ProcessedPackingFace,
} from '../types';

// ------------------------------------------------------------------------
// HELPER FUNCTIONS
// ------------------------------------------------------------------------
export function canonicalFace(i: number, j: number, k: number): PackingFace {
  return [i, j, k].sort((a, b) => a - b) as PackingFace;
}

export function packingFaceKey(face: PackingFace): string {
  return face.join(':');
}

// ------------------------------------------------------------------------
// ABSTRACT CLASSES
// ------------------------------------------------------------------------
abstract class KeyedStore {
  protected readonly keys = new Set<string>();

  protected hasKey(key: string): boolean {
    return this.keys.has(key);
  }

  protected registerKey(key: string): boolean {
    if (this.keys.has(key)) {
      return false;
    }

    this.keys.add(key);
    return true;
  }

  protected clearKeys(): void {
    this.keys.clear();
  }
}

abstract class FaceStoreBase<T> extends KeyedStore {
  protected readonly faces: T[];

  constructor(faces: T[] = []) {
    super();
    this.faces = [];

    for (const face of faces) {
      this.addFaceItem(face);
    }
  }

  get length(): number {
    return this.faces.length;
  }

  get all(): T[] {
    return [...this.faces];
  }

  protected face(i: number, j: number, k: number): PackingFace {
    return canonicalFace(i, j, k);
  }

  protected keyOf(face: PackingFace): string {
    return packingFaceKey(face);
  }

  has(i: number, j: number, k: number): boolean {
    return this.hasKey(this.keyOf(this.face(i, j, k)));
  }

  protected addFaceItem(item: T): boolean {
    const face = this.faceFromItem(item);
    const key = this.keyOf(face);
    if (!this.registerKey(key)) {
      return false;
    }

    this.faces.push(item);
    return true;
  }

  protected clearFaces(): void {
    this.faces.length = 0;
    this.clearKeys();
  }

  protected abstract faceFromItem(item: T): PackingFace;
}

// ------------------------------------------------------------------------
// DISK STORE CLASSES
// ------------------------------------------------------------------------
export class PackingDiskStore extends KeyedStore {
  private readonly disks: PackingDisk[];

  constructor(initialDisks: Array<KocikDiskData | PackingDisk>) {
    super();
    this.disks = [];

    for (const disk of initialDisks) {
      this.append(disk);
    }
  }

  get length(): number {
    return this.disks.length;
  }

  get all(): PackingDisk[] {
    return [...this.disks];
  }

  get(index: number): PackingDisk {
    const disk = this.disks[index];
    if (disk === undefined) {
      throw new Error(`No disk exists at index ${index}.`);
    }
    return disk;
  }

  getKocikDisk(index: number): KocikDisk {
    return new KocikDisk(this.get(index));
  }

  append(input: KocikDiskData | PackingDisk | KocikDisk, parentFace?: string): number {
    const disk = PackingDiskStore.toPackingDisk(input, parentFace);
    const key = PackingDiskStore.keyOf(disk);

    if (!this.registerKey(key)) {
      throw new Error('Cannot add duplicate disk to packing.');
    }

    this.disks.push(disk);
    return this.disks.length - 1;
  }

  has(input: KocikDiskData | PackingDisk | KocikDisk): boolean {
    return this.hasKey(PackingDiskStore.keyOf(input));
  }

  static toPackingDisk(
    input: KocikDiskData | PackingDisk | KocikDisk,
    parentFace?: string,
  ): PackingDisk {
    const disk = PackingDiskStore.toKocikDisk(input);
    const inputParentFace = input instanceof KocikDisk
      ? undefined
      : 'parentFace' in input
        ? input.parentFace
        : undefined;

    return disk.toPackingDisk(parentFace ?? inputParentFace);
  }

  static toKocikDisk(input: KocikDiskData | PackingDisk | KocikDisk): KocikDisk {
    return input instanceof KocikDisk ? input : new KocikDisk(input);
  }

  static keyOf(input: KocikDiskData | PackingDisk | KocikDisk): string {
    return PackingDiskStore.toKocikDisk(input).packingDiskKey;
  }
}

// ------------------------------------------------------------------------
// EDGE STORE CLASSES
// ------------------------------------------------------------------------
export class PackingEdgeStore extends KeyedStore {
  private readonly edges: PackingEdge[];

  constructor(edges: PackingEdge[] = []) {
    super();
    this.edges = [];

    for (const edge of edges) {
      this.add(...edge);
    }
  }

  get length(): number {
    return this.edges.length;
  }

  get all(): PackingEdge[] {
    return [...this.edges];
  }

  add(i: number, j: number): boolean {
    if (i === j) {
      return false;
    }

    const edge = PackingEdgeStore.edge(i, j);
    const key = PackingEdgeStore.keyOf(edge);
    if (!this.registerKey(key)) {
      return false;
    }

    this.edges.push(edge);
    return true;
  }

  has(i: number, j: number): boolean {
    return this.hasKey(PackingEdgeStore.keyOf(PackingEdgeStore.edge(i, j)));
  }

  static edge(i: number, j: number): PackingEdge {
    return [Math.min(i, j), Math.max(i, j)];
  }

  static keyOf(edge: PackingEdge): string {
    return edge.join(':');
  }
}

// ------------------------------------------------------------------------
// FACE STORE CLASSES
// ------------------------------------------------------------------------  
export class PendingFaceStore extends FaceStoreBase<PackingFace> {
  add(i: number, j: number, k: number): boolean {
    return this.addFaceItem(this.face(i, j, k));
  }

  clear(): void {
    this.clearFaces();
  }

  popBatch(): PackingFace[] {
    const batch = this.all;
    this.clear();
    return batch;
  }

  takeBatch(limit = Number.POSITIVE_INFINITY): PackingFace[] {
    if (!Number.isFinite(limit)) {
      return this.popBatch();
    }

    const batchSize = Math.max(0, Math.floor(limit));
    if (batchSize === 0) {
      return [];
    }

    if (batchSize >= this.faces.length) {
      return this.popBatch();
    }

    const batch = this.faces.splice(0, batchSize);
    this.clearKeys();

    for (const face of this.faces) {
      this.registerKey(this.keyOf(face));
    }

    return batch;
  }

  protected faceFromItem(item: PackingFace): PackingFace {
    return item;
  }
}

export class ProcessedFaceStore extends FaceStoreBase<ProcessedPackingFace> {
  add(i: number, j: number, k: number, child: number): boolean {
    const face = this.face(i, j, k);
    return this.addFaceItem([face[0], face[1], face[2], child]);
  }

  protected faceFromItem(item: ProcessedPackingFace): PackingFace {
    return this.face(item[0], item[1], item[2]);
  }
}
