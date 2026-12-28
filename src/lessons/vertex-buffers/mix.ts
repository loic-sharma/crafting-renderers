import type { Point, Triangle } from '../../renderer/path';

/** Twice the area, with a sign for the direction the corners run in. */
const area = (a: Point, b: Point, c: Point) =>
  (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);

/**
 * How much of each corner there is at `p`. They add up to 1. Each one is the area of
 * the triangle between `p` and the other two corners, as a part of the whole.
 */
export function sharesAt([a, b, c]: Triangle, p: Point): [number, number, number] {
  const whole = area(a, b, c);
  return [area(p, b, c) / whole, area(a, p, c) / whole, area(a, b, p) / whole];
}

/** Whole percentages that still add up to 100: the largest one takes up the rounding. */
export function percentages(shares: number[]): number[] {
  const rounded = shares.map((share) => Math.round(share * 100));
  const largest = shares.indexOf(Math.max(...shares));
  rounded[largest]! += 100 - rounded.reduce((sum, value) => sum + value, 0);
  return rounded;
}

/** Adds up each corner's numbers, times its share. */
export const mix = (shares: number[], values: number[][]): number[] =>
  values[0]!.map((_, k) => shares.reduce((sum, share, i) => sum + share * values[i]![k]!, 0));
