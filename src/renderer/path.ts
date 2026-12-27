/** A point in logical units. As in Flutter, x grows right and y grows down. */
export interface Point {
  x: number;
  y: number;
}

/**
 * A point the outline passes through, plus the two Bézier control points beside
 * it, stored as offsets. A zero offset means there is no curve on that side.
 */
export interface Anchor extends Point {
  in: Point;
  out: Point;
}

/** A closed outline. A path is a list of contours. */
export type Contour = Anchor[];
export type Path = Contour[];
export type FillRule = 'nonzero' | 'evenodd';

export interface Bounds {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** How far a flattened curve may stray from the true one, in logical units. */
const TOLERANCE = 0.25;

/** Limits the work if a point ends up very far away. */
const MAX_SEGMENTS = 256;

const isZero = (p: Point) => p.x === 0 && p.y === 0;

/**
 * Wang's formula: how many equal steps of t keep a cubic Bézier within
 * `TOLERANCE` of the true curve. Lesson 10 derives it.
 */
function cubicSegmentCount(p0: Point, p1: Point, p2: Point, p3: Point): number {
  const bend = Math.max(
    Math.hypot(p0.x - 2 * p1.x + p2.x, p0.y - 2 * p1.y + p2.y),
    Math.hypot(p1.x - 2 * p2.x + p3.x, p1.y - 2 * p2.y + p3.y),
  );
  const count = Math.ceil(Math.sqrt(((3 * 2) / 8) * (bend / TOLERANCE)));
  return Math.min(Math.max(count, 1), MAX_SEGMENTS);
}

/** Turns one contour into a polygon. The last point joins back to the first. */
export function flattenContour(contour: Contour): Point[] {
  const points: Point[] = [];
  contour.forEach((a, i) => {
    const b = contour[(i + 1) % contour.length]!;
    points.push({ x: a.x, y: a.y });
    if (isZero(a.out) && isZero(b.in)) return; // Already a straight line.

    const c1 = { x: a.x + a.out.x, y: a.y + a.out.y };
    const c2 = { x: b.x + b.in.x, y: b.y + b.in.y };
    const count = cubicSegmentCount(a, c1, c2, b);
    for (let step = 1; step < count; step++) {
      const t = step / count;
      const s = 1 - t;
      const [w0, w1, w2, w3] = [s * s * s, 3 * s * s * t, 3 * s * t * t, t * t * t];
      points.push({
        x: w0 * a.x + w1 * c1.x + w2 * c2.x + w3 * b.x,
        y: w0 * a.y + w1 * c1.y + w2 * c2.y + w3 * b.y,
      });
    }
  });
  return points;
}

export type Triangle = [Point, Point, Point];

/**
 * Fans every contour from its own first point. WebGPU has no triangle-fan
 * topology, so each triangle is written out in full.
 */
export function fanTriangles(path: Path): Triangle[] {
  return path.flatMap((contour) => {
    const points = flattenContour(contour);
    const triangles: Triangle[] = [];
    for (let i = 1; i + 1 < points.length; i++) {
      triangles.push([points[0]!, points[i]!, points[i + 1]!]);
    }
    return triangles;
  });
}

/**
 * The box around some triangles, one unit larger on each side so that rounding
 * can never leave a stenciled sample outside the cover rectangle.
 */
export function coverBounds(triangles: Triangle[]): Bounds {
  const bounds = { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity };
  for (const p of triangles.flat()) {
    bounds.left = Math.min(bounds.left, p.x - 1);
    bounds.top = Math.min(bounds.top, p.y - 1);
    bounds.right = Math.max(bounds.right, p.x + 1);
    bounds.bottom = Math.max(bounds.bottom, p.y + 1);
  }
  return bounds;
}

/** Twice the signed area. Negative is counter-clockwise on screen, because y grows down. */
const cross = (a: Point, b: Point, c: Point) =>
  (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);

/** +1 for a front face (counter-clockwise on screen), -1 for a back face, 0 if it has no area. */
export const facing = ([a, b, c]: Triangle): number => -Math.sign(cross(a, b, c)) || 0;

export function contains([a, b, c]: Triangle, p: Point): boolean {
  const sides = [cross(a, b, p), cross(b, c, p), cross(c, a, p)];
  return sides.every((s) => s > 0) || sides.every((s) => s < 0);
}

/** The same path for Canvas 2D or SVG, used for outlines and as a test reference. */
export function toSvgPath(path: Path): string {
  return path
    .map((contour) => {
      const parts = contour.map((a, i) => {
        const b = contour[(i + 1) % contour.length]!;
        const c1 = `${a.x + a.out.x} ${a.y + a.out.y}`;
        const c2 = `${b.x + b.in.x} ${b.y + b.in.y}`;
        return `C${c1} ${c2} ${b.x} ${b.y}`;
      });
      return `M${contour[0]!.x} ${contour[0]!.y}${parts.join('')}Z`;
    })
    .join('');
}
