// src/disk.ts
import { Fraction, formatRational } from '../fraction';

import { DISK_DESCARTES_CONJUGATE, DISK_PERPENDICULAR, DISK_TANGENT } from '../settings';
import type {
  BetaLike,
  EuclideanDisk,
  EuclideanDiskInput,
  KocikDiskData,
  KocikDiskJSON,
  KocikDiskLike,
  PackingDisk,
  Point,
  Scalar,
  ScalarInput,
} from '../types';
import { toFraction, toScalar } from '../utils';
import {
  assertFinite,
  isFiniteBeta,
  isFiniteScalar,
  isNegativeScalar,
  isZeroBeta,
  isZeroScalar,
} from '../utils/validation';

export class KocikDisk implements KocikDiskLike {
  /**
   * KocikDisk
   * ----------
   *
   * A representation of generalized disks (circles, half-planes, and points)
   * using the coordinate system introduced by Jerzy Kocik.
   *
   * Instead of storing a disk by its Euclidean center (x, y) and radius r,
   * we represent it by the normalized coordinates:
   *
   *   xDot = x / r
   *   yDot = y / r
   *   β = ±1 / r
   *   γ = (xDot^2 + yDot^2 - 1) / β   (for finite disks)
   *
   * This transforms geometric relations (tangency, orthogonality, Descartes
   * configurations, etc.) into algebraic relations using a Minkowski-style
   * inner product in ℝ^{2,2}.
   *
   * ------------------------------------------------------------------------
   * GEOMETRIC TYPES
   * ------------------------------------------------------------------------
   *
   * This class unifies three geometric objects:
   *
   *   • Disk        → β is a nonzero finite value
   *   • Half-plane  → β = 0
   *   • Point       → β = null (represents infinite curvature)
   *
   * These are distinguished internally via:
   *
   *   isDisk, isHalfPlane, isPoint
   *
   * ------------------------------------------------------------------------
   * ORIENTATION
   * ------------------------------------------------------------------------
   *
   * In this implementation, Euclidean disks are treated as oriented disks:
   *
   *   r > 0  → inner disk
   *   r < 0  → outer disk
   *
   * so that:
   *
   *   β = 1 / r
   *
   * naturally carries orientation through the sign of the radius.
   *
   * ------------------------------------------------------------------------
   * FRACTION-BASED EXACT ARITHMETIC
   * ------------------------------------------------------------------------
   *
   * All finite scalar quantities (xDot, yDot, β, γ) are stored as
   * Fraction objects to preserve exact rational arithmetic.
   *
   * This ensures that geometric relations such as tangency and orthogonality
   * can be computed exactly, avoiding floating-point error.
   *
   * Special cases:
   *
   *   • β = 0          → half-plane
   *   • β = null       → point (infinite curvature)
   *
   * ------------------------------------------------------------------------
   * INNER PRODUCT STRUCTURE
   * ------------------------------------------------------------------------
   *
   * Disks are embedded into a 4D vector space:
   *
   *   (xDot, yDot, β, γ)
   *
   * with inner product:
   *
   *   ⟨D1, D2⟩ = (x1·x2 + y1·y2) - (β1·γ2 + γ1·β2)/2
   *
   * This allows:
   *
   *   ⟨D1, D2⟩ = 1   → norm
   *   ⟨D1, D2⟩ = 0   → perpendicular
   *   ⟨D1, D2⟩ = -1  → tangent
   *
   * ------------------------------------------------------------------------
   * DESIGN NOTES
   * ------------------------------------------------------------------------
   *
   * • Euclidean coordinates are recovered using β
   * • Algebraic operations (γ, inner product) use signed β
   * • Fraction is used for all finite values; null is used for point β
   * • JSON serialization preserves geometric type and orientation
   *
   * This class is designed to support exact Apollonian packing computations,
   * Descartes configurations, and future extensions into conformal geometry.
   */
  public readonly xDot: Fraction;
  public readonly yDot: Fraction;
  public readonly beta: BetaLike;
  public readonly orientation: 1 | -1;
  public readonly depth?: number;

  constructor(data: KocikDiskData) {
    const { orientation, depth } = data;

    // Rational strings (the form packing records use) are parsed exactly.
    const xDot = toScalar(data.xDot);
    const yDot = toScalar(data.yDot);
    const beta = data.beta === 'Infinity' ? Number.POSITIVE_INFINITY : toScalar(data.beta);

    assertFinite(xDot, 'KocikDisk center x-coordinate');
    assertFinite(yDot, 'KocikDisk center y-coordinate');

    // BETA & ORIENTATION:
    // For ordinary disks, orientation is determined by the sign of β.
    // For half-planes, orientation must be explicitly specified.
    // For points, we set β to `null` and orientation to `1` by convention.
    // NaN is malformed input, not the infinite curvature of a point.
    if (typeof beta === 'number' && Number.isNaN(beta)) {
      throw new Error('KocikDisk curvature (beta) must not be NaN.');
    }

    if (!isFiniteBeta(beta)) {
      this.beta = null; // Points are represented with `β = null` for infinite curvature
      this.orientation = 1; // Points are treated as positively oriented by convention
    } else {
      if (isZeroBeta(beta)) {
        if (orientation !== undefined) {
          if (Math.abs(orientation) !== 1) {
            throw new Error(`Orientation must be either 1 or -1, passed: ${orientation}.`);
          }
          this.orientation = orientation;
        } else {
          throw new Error('Orientation must be specified for half-planes (β=0).');
        }
      } else {
        this.orientation = isNegativeScalar(beta) ? -1 : 1;
        if (orientation !== undefined && orientation !== this.orientation) {
          throw new Error(`Orientation passed (${orientation}) does not match the sign of β (${beta}).`);
        }
      }
      this.beta = toFraction(beta); // Ensure β is stored as a Fraction for precision.
    }

    // COORDINATES:
    // We store `xDot` and `yDot` as Fractions for precision, and we apply the
    // orientation to them for consistency with Kocik's original formulation.
    // NOTE: This application of orientation occurs in the `fromEuclidean` method.
    if (xDot instanceof Fraction) {
      this.xDot = xDot;
    } else {
      this.xDot = toFraction(xDot);
    }

    if (yDot instanceof Fraction) {
      this.yDot = yDot;
    } else {
      this.yDot = toFraction(yDot);
    }

    // DEPTH:
    // Depth is an optional property that can be used for various purposes
    // (e.g. tracking recursion depth in Apollonian packings).
    // It does not affect the geometry of the disk,
    // but it must be a non-negative integer if provided: depth limits compare it.
    if (depth !== undefined && (!Number.isInteger(depth) || depth < 0)) {
      throw new Error('KocikDisk generation depth must be a non-negative integer.');
    }
    this.depth = depth;
  }

  // ----------------------------------------------------------------------
  // STATIC FACTORY METHOD
  // ----------------------------------------------------------------------
  static fromEuclidean(disk: EuclideanDiskInput): KocikDisk {
    /**
     * Factory method to create a KocikDisk from Euclidean disk parameters.
     * This method handles the conversion from Euclidean coordinates and
     * radius to the Kocik disk model, including special cases for points
     * (r=0) and half-planes (r=Infinity). The orientation is determined
     * based on the sign of the radius. The `depth` property is preserved
     * if provided, but it does not affect the geometry.
     */
    const x = toScalar(disk.x);
    const y = toScalar(disk.y);
    const r = toScalar(disk.r);
    let args: KocikDiskData;

    if (isZeroScalar(r)) {
      args = {
        xDot: x,
        yDot: y,
        beta: Number.POSITIVE_INFINITY,
      };
    } else if (!isFiniteScalar(r)) {
      const sign: 1 | -1 = isNegativeScalar(r) ? -1 : 1;
      args = {
        xDot: toFraction(x).mul(sign),
        yDot: toFraction(y).mul(sign),
        beta: 0,
        orientation: sign,
      };
    } else {
      const xFrac = toFraction(x);
      const yFrac = toFraction(y);
      const rFrac = toFraction(r);
      args = {
        xDot: xFrac.div(rFrac),
        yDot: yFrac.div(rFrac),
        beta: new Fraction(1).div(rFrac),
      };
    }

    if (disk.depth !== undefined) {
      args.depth = disk.depth;
    }

    return new KocikDisk(args);
  }

  // ----------------------------------------------------------------------
  // GETTER METHODS
  // ----------------------------------------------------------------------
  get gamma(): Fraction {
    // CO-CURVATURE CALCULATION:
    // For points and half-planes, we set γ = xDot^2 + yDot^2
    // to ensure that the inner product formula still works correctly.
    // TODO: Verify with Kocik...
    const xDotSquared = this.xDot.mul(this.xDot);
    const yDotSquared = this.yDot.mul(this.yDot);
    const distSum = xDotSquared.add(yDotSquared);
    if (this.isPoint) {
      return distSum;
    } else if (this.isHalfPlane) {
      return distSum.mul(new Fraction(2));
    } else {
      return distSum.sub(new Fraction(1)).div(this.vectorBeta);
    }
  }

  get effectiveBeta(): Fraction {
    /**
     * A finite normalization factor used for recovering Euclidean-style coordinates.
     * For ordinary disks this is β. For half-planes and points it is set to 1.
     */
    if (this.isPoint || this.isHalfPlane) {
      return new Fraction(1);
    } else {
      // NOTE: We can safely assert non-null here because
      // specialCaseBeta covers the null case
      return this.beta!;
    }
  }

  get vectorBeta(): Fraction {
    /**
     * A signed normalization factor used for recovering Euclidean-style coordinates.
     * For disks & half-planes, this is β; for points it is set to 1.
     */
    if (!isFiniteBeta(this.beta)) {
      return new Fraction(1);
    } else {
      // NOTE: We can safely assert non-null here because
      // `!isFiniteBeta` covers the null case
      return this.beta!;
    }
  }

  private get positionDivisor(): Fraction {
    /**
     * xDot = x · this. A half-plane stores its coordinates multiplied by its
     * orientation, as `fromEuclidean` writes them.
     */
    return this.isHalfPlane ? new Fraction(this.orientation) : this.effectiveBeta;
  }

  get x(): Fraction {
    /**
     * Euclidean x-coordinate of the disk's center, recovered from Kocik coordinates.
     * For a point this is xDot; for a half-plane it is xDot times the orientation.
     */
    return this.xDot.div(this.positionDivisor);
  }

  get y(): Fraction {
    /**
     * Euclidean y-coordinate of the disk's center, recovered from Kocik coordinates.
     * For a point this is yDot; for a half-plane it is yDot times the orientation.
     */
    return this.yDot.div(this.positionDivisor);
  }

  get r(): Scalar {
    /**
     * Euclidean radius of the disk, recovered from Kocik coordinates. For ordinary
     * disks, this is 1/β. For half-planes, we return ±Infinity based on orientation.
     * For points, we return 0. This allows the `toEuclidean` method to produce correct
     * Euclidean disks for all cases.
     */
    if (this.isHalfPlane) {
      if (this.orientation === 1) {
        return Number.POSITIVE_INFINITY; // Positively oriented half-plane
      }
      return Number.NEGATIVE_INFINITY; // Negatively oriented half-plane
    } else if (this.isPoint) {
      return new Fraction(0);
    }
    return new Fraction(1).div(this.effectiveBeta);
  }

  get isOuter(): boolean {
    /**
     * A boolean flag indicating whether this disk is an outer disk
     * (i.e. has negative beta or is a negatively oriented half-plane).
     */
    return this.orientation < 0;
  }

  get zDot(): Fraction {
    /**
     * An auxiliary coordinate used for certain algebraic operations. This is
     * defined as (β - γ) / 2, and is representative of the z-dimension in the
     * Minkowski embedding of disks. For ordinary disks, this captures the
     * the inner product formula and other algebraic manipulations.
     * For points and half-planes, this simplifies to:
     *  TODO
     */
    return this.vectorBeta.sub(this.gamma).div(2);
  }

  get tDot(): Fraction {
    /**
     * An auxiliary coordinate used for certain algebraic operations. This is
     * defined as (β + γ) / 2, and is representative of the t-dimension in the
     * Minkowski embedding of disks. For ordinary disks, this captures the
     * the inner product formula and other algebraic manipulations.
     * For points and half-planes, this simplifies to:
     *  TODO
     */
    return this.vectorBeta.add(this.gamma).div(2);
  }

  get isPoint(): boolean {
    /**
     * A boolean flag indicating whether this disk is a point (i.e. has null β).
     * This is used to optimize certain calculations by avoiding unnecessary divisions.
     */
    return this.beta === null;
  }

  get isHalfPlane(): boolean {
    /**
     * A boolean flag indicating whether this disk is a half-plane (i.e. has zero β).
     */
    return this.beta instanceof Fraction && this.beta.equals(0);
  }

  get isDisk(): boolean {
    /**
     * A boolean flag indicating whether this disk is an ordinary disk
     * (i.e. has non-zero β).
     */
    return this.beta instanceof Fraction && !this.beta.equals(0);
  }

  get geometry(): 'disk' | 'half-plane' | 'point' {
    /**
     * A string label indicating the geometric type of this disk
     * (disk, half-plane, or point).
     */
    if (this.isHalfPlane) return 'half-plane';
    if (this.isPoint) return 'point';
    return 'disk';
  }

  get as3Vector(): [Fraction, Fraction, Fraction] {
    /**
     * A 3D vector representation of the disk's coordinates (xDot, yDot, β)
     * used for certain algebraic operations.
     */
    return [this.xDot, this.yDot, this.vectorBeta];
  }

  get as4Vector(): [Fraction, Fraction, Fraction, Fraction] {
    /**
     * A 4D vector representation of the disk's coordinates (xDot, yDot, β, γ)
     * used for certain algebraic operations, including the inner product formula.
     */
    return [this.xDot, this.yDot, this.vectorBeta, this.gamma];
  }

  get asSTVector(): [Fraction, Fraction, Fraction, Fraction] {
    /**
     * A 4D vector representation of the disk's coordinates (xDot, yDot, zDot, tDot)
     * used for certain algebraic operations, including the inner product formula in
     * the Minkowski embedding.
     */
    return [this.xDot, this.yDot, this.zDot, this.tDot];
  }

  get packingDiskKey(): string {
    /**
     * A string key representation of this disk's coordinates, used for hashing and
     * uniqueness checks when generating new disks in Apollonian packings. This key is
     * constructed from the xDot, yDot, and β coordinates, along with orientation for
     * half-planes, to ensure that disks with the same geometry produce the same key.
     * For points, we use a special label for β to distinguish them from ordinary disks.
     */
    // Exact strings, so distinct disks can never share a key through rounding.
    const beta = this.isPoint ? 'point' : formatRational(this.vectorBeta);
    return [formatRational(this.xDot), formatRational(this.yDot), beta, this.orientation].join('|');
  }

  // ----------------------------------------------------------------------
  // CONVERSION METHODS
  // ----------------------------------------------------------------------
  toEuclideanDisk(): EuclideanDisk {
    /**
     * Converts this KocikDisk back to a EuclideanDisk representation.
     * This method handles the conversion from Kocik coordinates to Euclidean
     * coordinates and radius, including special cases for points and half-planes.
     * The `depth` property is preserved if it exists, but it does not affect the
     * geometry of the resulting Euclidean disk.
     */
    const result: EuclideanDisk = {
      x: this.x,
      y: this.y,
      r: this.r,
    };
    if (this.depth !== undefined) {
      result.depth = this.depth;
    }
    return result;
  }

  toPackingDisk(parentFace?: string): PackingDisk {
    /**
     * Converts this KocikDisk to a PackingDisk representation used in the
     * Apollonian packing graph. This method extracts the xDot, yDot, and β
     * coordinates, along with orientation for half-planes, to create a PackingDisk
     * object. The `depth` property is preserved if it exists. The `parentFace`
     * parameter can be used to set the parent face of the disk in the packing graph,
     * but it does not affect the geometry of the disk.
     */
    const result: PackingDisk = {
      xDot: formatRational(this.xDot),
      yDot: formatRational(this.yDot),
      beta: this.isPoint ? 'Infinity' : formatRational(this.vectorBeta),
    };

    if (this.isHalfPlane) {
      result.orientation = this.orientation;
    }

    if (this.depth !== undefined) {
      result.depth = this.depth;
    }

    if (parentFace !== undefined) {
      result.parentFace = parentFace;
    }

    return result;
  }

  toJSON(): KocikDiskJSON {
    /**
     * The JSON form of this disk: exact rational strings for xDot, yDot and
     * β ("Infinity" for a point), `orientation` for a half-plane, and `depth`
     * when set. `JSON.stringify(disk)` uses this, and `KocikDisk.fromJSON`
     * reads it back without loss.
     */
    return this.toPackingDisk();
  }

  static fromJSON(value: unknown): KocikDisk {
    /**
     * Rebuilds a disk from parsed JSON, checking its shape first. Coordinates
     * must be rational strings; numbers are rejected because a number that
     * has been through JSON may already have been rounded.
     */
    if (typeof value !== 'object' || value === null || Array.isArray(value)) {
      throw new Error('A serialized KocikDisk must be an object.');
    }

    const { xDot, yDot, beta, orientation, depth } = value as Record<string, unknown>;

    for (const [name, field] of [
      ['xDot', xDot],
      ['yDot', yDot],
      ['beta', beta],
    ] as const) {
      if (typeof field !== 'string') {
        throw new Error(`Serialized KocikDisk field \`${name}\` must be a rational string.`);
      }
    }

    if (orientation !== undefined && orientation !== 1 && orientation !== -1) {
      throw new Error('Serialized KocikDisk field `orientation` must be 1 or -1.');
    }

    if (depth !== undefined && (typeof depth !== 'number' || !Number.isInteger(depth) || depth < 0)) {
      throw new Error('Serialized KocikDisk field `depth` must be a non-negative integer.');
    }

    return new KocikDisk({
      xDot: xDot as string,
      yDot: yDot as string,
      beta: beta as string,
      orientation,
      depth,
    });
  }

  // ----------------------------------------------------------------------
  // OPERATION METHODS
  // ----------------------------------------------------------------------
  add(other: KocikDisk): KocikDisk {
    /**
     * Farey addition in the Kocik disk model. This is not a geometric operation on disks,
     * but it can be useful for certain algebraic manipulations and transformations.
     */
    const newXDot = this.xDot.add(other.xDot);
    const newYDot = this.yDot.add(other.yDot);
    const newBeta = this.vectorBeta.add(other.vectorBeta);
    const args: KocikDiskData = {
      xDot: newXDot,
      yDot: newYDot,
      beta: newBeta,
    };

    // TODO: Handle orientation if `newBeta` is zero...

    return new KocikDisk(args);
  }

  innerProduct(other: KocikDisk): Fraction {
    /**
     * Generalized inner product for Kocik disks. This is defined as:
     *   <D1, D2> = (x1·x2 + y1·y2) - (β1·γ2 + γ1·β2)/2
     */
    const [x1, y1, b1, g1] = this.as4Vector;
    const [x2, y2, b2, g2] = other.as4Vector;

    return x1
      .mul(x2)
      .add(y1.mul(y2))
      .sub(b1.mul(g2).add(g1.mul(b2)).div(2));
  }

  invert(inversionCircle: KocikDisk): KocikDisk {
    /**
     * Inverts this disk in the given inversion circle.
     * This is a geometric transformation that maps
     * points inside the inversion circle to points outside
     * and vice versa, while preserving the space of disks.
     */
    if (!inversionCircle.isDisk) {
      throw new Error('The inversion circle must be a finite disk.');
    }

    // γ and the dotted coordinates must be measured from the center of the
    // inversion circle, so shift it to the origin first and shift back at the end.
    const shifted = this.translate(inversionCircle.x.neg(), inversionCircle.y.neg());

    const scaledGamma = shifted.gamma.mul(inversionCircle.vectorBeta).mul(inversionCircle.vectorBeta);

    if (this.isPoint) {
      // A point at distance d from the center goes to distance r²/d on the
      // same ray; `scaledGamma` is d²/r².
      if (scaledGamma.equals(0)) {
        throw new Error('The center of inversion has no image.');
      }
      return new KocikDisk({
        xDot: shifted.xDot.div(scaledGamma),
        yDot: shifted.yDot.div(scaledGamma),
        beta: Number.POSITIVE_INFINITY,
        depth: this.depth,
      }).translate(inversionCircle.x, inversionCircle.y);
    }

    if (scaledGamma.equals(0)) {
      // TODO: Handle the case where the new beta is zero,
      // which would correspond to a half-plane & thus requires
      // specifying an orientation.
      throw new Error('Inversion resulted in a half-plane, but orientation handling is not implemented yet.');
    }

    return new KocikDisk({
      xDot: shifted.xDot,
      yDot: shifted.yDot,
      beta: scaledGamma,
      depth: this.depth,
    }).translate(inversionCircle.x, inversionCircle.y);
  }

  dilate(factor: ScalarInput, center: { x: ScalarInput; y: ScalarInput } = { x: 0, y: 0 }): KocikDisk {
    /**
     * The image of this disk when the whole plane is scaled by `factor`
     * about `center` (the origin by default): the disk's center moves along
     * the ray from `center` and its radius is multiplied by `factor`.
     *
     * Applied to every disk of a configuration with the same factor and
     * center, this preserves tangency. Compare `resize`, which changes one
     * disk in place.
     *
     * Relative to `center`, xDot and yDot keep their size and take the sign
     * of the factor, and β is divided by its absolute value. A negative
     * factor is a scaling combined with a half-turn about `center`. The
     * factor must not be zero. Half-planes are not supported.
     */
    const factorFrac = toFraction(factor);
    if (factorFrac.equals(0)) {
      throw new Error('Dilation factor must not be zero.');
    }
    const sign = factorFrac.compare(0) < 0 ? -1 : 1;
    if (this.isHalfPlane) {
      throw new Error('Dilation of a half-plane is not implemented yet.');
    }

    const cx = toFraction(center.x);
    const cy = toFraction(center.y);
    const shifted = this.translate(cx.neg(), cy.neg());

    // A point has no radius; only its position scales.
    const moved = this.isPoint
      ? new KocikDisk({
          xDot: shifted.xDot.mul(factorFrac),
          yDot: shifted.yDot.mul(factorFrac),
          beta: Number.POSITIVE_INFINITY,
          depth: this.depth,
        })
      : new KocikDisk({
          xDot: shifted.xDot.mul(sign),
          yDot: shifted.yDot.mul(sign),
          beta: shifted.vectorBeta.div(factorFrac.abs()),
          depth: this.depth,
        });

    return moved.translate(cx, cy);
  }

  resize(factor: ScalarInput): KocikDisk {
    /**
     * Resizes this one disk in place: its center stays where it is and its
     * curvature is multiplied by `factor`, so its radius is divided by it.
     * `resize(2)` halves the radius.
     *
     * This is not a scaling of the plane and does not preserve tangency with
     * other disks; use `dilate` for that. The factor must be positive.
     *
     * xDot, yDot and β are all multiplied by the factor. A point or a
     * half-plane has no curvature to change and is returned as it is.
     */
    const factorFrac = toFraction(factor);
    if (factorFrac.compare(0) <= 0) {
      throw new Error('Resize factor must be positive.');
    }
    if (!this.isDisk) {
      return this;
    }

    return new KocikDisk({
      xDot: this.xDot.mul(factorFrac),
      yDot: this.yDot.mul(factorFrac),
      beta: this.vectorBeta.mul(factorFrac),
      depth: this.depth,
    });
  }

  sub(other: KocikDisk): KocikDisk {
    /**
     * Subtracts another disk from this disk. This is defined as adding the negation of the other disk.
     The negation of a disk is defined by negating its xDot and yDot coordinates, and negating its beta.
     This operation can be useful for certain algebraic manipulations and transformations.
     */
    const newXDot = this.xDot.sub(other.xDot);
    const newYDot = this.yDot.sub(other.yDot);
    const newBeta = this.vectorBeta.sub(other.vectorBeta);
    const args: KocikDiskData = {
      xDot: newXDot,
      yDot: newYDot,
      beta: newBeta,
    };

    // TODO: Handle orientation if `newBeta` is zero...

    return new KocikDisk(args);
  }

  translate(dx: ScalarInput, dy: ScalarInput): KocikDisk {
    /**
     * Translates the disk by a given offset (dx, dy). This is a geometric
     * operation that moves the disk in the plane without changing its size
     * or orientation. The translation is applied to the xDot and yDot
     * coordinates, while the beta remains unchanged since translation does
     * not affect the curvature of the disk.
     */
    const newXDot = this.xDot.add(toFraction(dx).mul(this.positionDivisor));
    const newYDot = this.yDot.add(toFraction(dy).mul(this.positionDivisor));

    let newBeta: Scalar; // Translation does not change beta
    if (this.isPoint) {
      newBeta = Number.POSITIVE_INFINITY; // Points remain points under translation
    } else {
      newBeta = this.beta!; // Other disks keep the same beta under translation
    }

    return new KocikDisk({
      xDot: newXDot,
      yDot: newYDot,
      beta: newBeta,
      orientation: this.orientation,
      depth: this.depth,
    });
  }

  // ----------------------------------------------------------------------
  // GEOMETRIC METHODS
  // ----------------------------------------------------------------------
  isDescartesConjugateOf(other: KocikDisk): boolean {
    return this.innerProduct(other).equals(DISK_DESCARTES_CONJUGATE);
  }

  isPerpendicularTo(other: KocikDisk): boolean {
    return this.innerProduct(other).equals(DISK_PERPENDICULAR);
  }

  isTangentTo(other: KocikDisk): boolean {
    if (this.isPoint || other.isPoint) {
      // For points, we treat tangency as a special case where the inner product is zero,
      // since points can be considered tangent to disks if they lie on the disk's
      // boundary, they are also perpendicular to the disk.
      return this.isPerpendicularTo(other);
    }
    return this.innerProduct(other).equals(DISK_TANGENT);
  }

  pointOfTangencyWith(other: KocikDisk): Point | null {
    if (!this.isTangentTo(other)) {
      return null;
    } else if (this.isPoint) {
      return { x: this.x, y: this.y };
    } else if (other.isPoint) {
      return { x: other.x, y: other.y };
    }

    const addResult = this.add(other);
    return {
      x: addResult.xDot.div(addResult.vectorBeta),
      y: addResult.yDot.div(addResult.vectorBeta),
    };
  }
}
