import type { Texels } from '../../renderer/texture';

/** Width and height of the picture, in texels. */
export const HOUSE_SIZE = 256;

type Rgb = [number, number, number];
const inside = (x: number, y: number, [left, top, right, bottom]: number[]) =>
  x >= left! && x < right! && y >= top! && y < bottom!;

/** A house with bricks, roof tiles and a fence: many thin lines, which shrink badly. */
function colorAt(x: number, y: number): Rgb {
  const fence = y >= 188 && y < 236 && (x % 12 < 4 || (y >= 198 && y < 202) || (y >= 220 && y < 224));
  if (fence && !inside(x, y, [104, 0, 148, 256])) return [255, 255, 255];
  if (y >= 224) return [96, 168, 92];
  // The door, then two windows with bars.
  if (inside(x, y, [108, 152, 144, 224])) return x % 9 < 2 ? [60, 40, 90] : [107, 69, 199];
  for (const left of [56, 164]) {
    if (!inside(x, y, [left, 132, left + 36, 168])) continue;
    const bar = (x - left) % 9 < 2 || (y - 132) % 9 < 2;
    return bar ? [255, 255, 255] : [40, 62, 96];
  }
  if (inside(x, y, [40, 112, 216, 224])) {
    const row = Math.floor(y / 8);
    const mortar = y % 8 < 2 || (x + (row % 2) * 8) % 16 < 2;
    return mortar ? [240, 224, 205] : [186, 84, 58];
  }
  // The roof gets wider by 1.4 texels on each side per row.
  if (y >= 40 && y < 112 && Math.abs(x - 127.5) < (y - 40) * 1.4 + 4) {
    return y % 6 < 2 ? [40, 44, 58] : [92, 100, 124];
  }
  if (Math.hypot(x - 212, y - 40) < 22) return [255, 209, 77];
  return [170, 212, 255];
}

export const house = (): Texels => ({
  width: HOUSE_SIZE,
  height: HOUSE_SIZE,
  data: new Uint8Array(
    Array.from({ length: HOUSE_SIZE ** 2 }, (_, i) => [
      ...colorAt(i % HOUSE_SIZE, Math.floor(i / HOUSE_SIZE)),
      255,
    ]).flat(),
  ),
});
