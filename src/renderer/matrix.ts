import type { Point } from './path';

/** A 4×4 matrix as 16 numbers, one column after another, as WGSL and Flutter store it. */
export type Matrix = number[];

export const IDENTITY: Matrix = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];

/** Turns logical pixels, with (0, 0) at the top left, into clip space. */
export const pixelsToClip = (width: number, height: number): Matrix => [
  ...[2 / width, 0, 0, 0],
  ...[0, -2 / height, 0, 0],
  ...[0, 0, 1, 0],
  ...[-1, 1, 0, 1],
];

export const translate = (x: number, y: number): Matrix => [
  ...[1, 0, 0, 0],
  ...[0, 1, 0, 0],
  ...[0, 0, 1, 0],
  ...[x, y, 0, 1],
];

export const scale = (x: number, y: number): Matrix => [
  ...[x, 0, 0, 0],
  ...[0, y, 0, 0],
  ...[0, 0, 1, 0],
  ...[0, 0, 0, 1],
];

/** Turns clockwise where y points down. The angle is in radians. */
export function rotate(angle: number): Matrix {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return [...[c, s, 0, 0], ...[-s, c, 0, 0], ...[0, 0, 1, 0], ...[0, 0, 0, 1]];
}

/** The matrix that applies the last of `matrices` first, and the first of them last. */
export const multiply = (...matrices: Matrix[]): Matrix =>
  matrices.reduce((a, b) =>
    Array.from({ length: 16 }, (_, at) => {
      const row = at % 4;
      const column = at - row;
      return [0, 1, 2, 3].reduce((sum, i) => sum + a[i * 4 + row]! * b[column + i]!, 0);
    }),
  );

/** Where a 2D point lands, after the division by w that the GPU does. */
export function transformPoint(m: Matrix, { x, y }: Point): Point {
  const w = m[3]! * x + m[7]! * y + m[15]!;
  return {
    x: (m[0]! * x + m[4]! * y + m[12]!) / w,
    y: (m[1]! * x + m[5]! * y + m[13]!) / w,
  };
}
