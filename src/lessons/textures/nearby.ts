import type { Point } from '../../renderer/path';
import { COLORS, HEART } from './icons';

/** The demo's canvas is this many logical units wide, and shows 8 texels. */
export const SIZE = 200;
const TEXELS = HEART.length;
const STEP = SIZE / TEXELS;

export interface Neighbor {
  letter: string;
  /** The middle of the texel, in the canvas's units. */
  center: Point;
  share: number;
}

const texel = (column: number, row: number, share: number): Neighbor => {
  // Like clamp-to-edge: next to the last texel, there is only more of it.
  const [x, y] = [column, row].map((i) => Math.min(Math.max(i, 0), TEXELS - 1)) as [number, number];
  return {
    letter: HEART[y]![x]!,
    center: { x: (x + 0.5) * STEP, y: (y + 0.5) * STEP },
    share,
  };
};

/** The texels that the color at `p` comes from, and how much of each. */
export function neighborsAt({ x, y }: Point, filter: GPUFilterMode): Neighbor[] {
  if (filter === 'nearest') {
    return [texel(Math.floor(x / STEP), Math.floor(y / STEP), 1)];
  }
  // Counted from the middle of the first texel.
  const [u, v] = [x / STEP - 0.5, y / STEP - 0.5];
  const [column, row] = [Math.floor(u), Math.floor(v)];
  const [right, down] = [u - column, v - row];
  return [
    texel(column, row, (1 - right) * (1 - down)),
    texel(column + 1, row, right * (1 - down)),
    texel(column, row + 1, (1 - right) * down),
    texel(column + 1, row + 1, right * down),
  ];
}

export const colorOf = (neighbors: Neighbor[]) =>
  [0, 1, 2].map((k) =>
    Math.round(neighbors.reduce((sum, { letter, share }) => sum + share * COLORS[letter]![k]!, 0)),
  );
