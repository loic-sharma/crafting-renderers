import type { Point } from '../../renderer/path';

/** The matrix demo's canvas is this many logical pixels wide, like the lesson's program. */
export const SIZE = 200;

/** The letter F as rectangles, in units of its own: left, top, right, bottom. */
export const LETTER = [
  [0, 0, 1, 5],
  [1, 0, 3, 1],
  [1, 2, 2, 3],
] as const;
/** The corner whose position the demo works out. */
export const CORNER: Point = { x: 3, y: 1 };

/** Where the letter's x step, y step and point (0, 0) go. */
export interface Arrows {
  x: Point;
  y: Point;
  origin: Point;
}

const start: Arrows = { x: { x: 25, y: 0 }, y: { x: 0, y: 25 }, origin: { x: 90, y: 40 } };

/** The first one is where the demo starts. */
export const PRESETS: Record<string, Arrows> = {
  'Start over': start,
  Move: { ...start, origin: { x: 110, y: 65 } },
  Stretch: { ...start, x: { x: 35, y: 0 } },
  // A 3-4-5 triangle, so that a turn has whole numbers and the arrows keep their length.
  Rotate: { ...start, x: { x: 20, y: 15 }, y: { x: -15, y: 20 } },
  Flip: { ...start, x: { x: -25, y: 0 } },
  Skew: { ...start, y: { x: -10, y: 25 } },
};

const readable = (value: number) => String(value).replace('-', '−');
export const cellsOf = ({ x, y, origin }: Arrows) => [
  [x.x, y.x, origin.x].map(readable),
  [x.y, y.y, origin.y].map(readable),
];

/** The sum for one coordinate of `CORNER`, written out. */
export function sumOf({ x, y, origin }: Arrows, axis: 'x' | 'y'): string {
  const total = CORNER.x * x[axis] + CORNER.y * y[axis] + origin[axis];
  const [a, b, c] = [x[axis], y[axis], origin[axis]].map((value) =>
    value < 0 ? `(${readable(value)})` : readable(value),
  );
  return `${CORNER.x} × ${a} + ${CORNER.y} × ${b} + ${c} = ${readable(total)}`;
}
