import { multiply, translate, type Matrix } from '../../renderer/matrix';

/** The perspective demo's square, in logical pixels. (0, 0) is its center. */
export const HALF = 40;
/** Where the last row's first two numbers start, in thousandths, and how far they go. */
export const START = { x: 0, y: 5 };
export const LIMIT = 7;

const readable = (value: number) => String(value).replace('-', '−');

/** A matrix that changes only w. The two numbers are in thousandths. */
export const tiltOf = (x: number, y: number): Matrix => [
  ...[1, 0, 0, x / 1000],
  ...[0, 1, 0, y / 1000],
  ...[0, 0, 1, 0],
  ...[0, 0, 0, 1],
];
export const placeOf = (x: number, y: number) => multiply(translate(100, 100), tiltOf(x, y));
export const rowsOf = (x: number, y: number) =>
  [0, 1, 2, 3].map((row) =>
    [0, 1, 2, 3].map((column) => readable(tiltOf(x, y)[column * 4 + row]!)),
  );

export const CORNERS = [
  { x: -HALF, y: -HALF },
  { x: HALF, y: -HALF },
  { x: HALF, y: HALF },
  { x: -HALF, y: HALF },
];
export const wAt = (point: { x: number; y: number }, x: number, y: number) =>
  1 + (point.x * x + point.y * y) / 1000;
