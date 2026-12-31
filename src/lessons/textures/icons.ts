import type { Texels } from '../../renderer/texture';

/** Two icons side by side, one letter for each texel: a winking face and a heart. */
export const ICONS = [
  'yyyyyyyybbbbbbbb',
  'yyyyyyyybrrbbrrb',
  'yykyyyyyrwrrrrrr',
  'yykyykkyrrrrrrrr',
  'yyyyyyyybrrrrrrb',
  'ykyyyykybbrrrrbb',
  'yykkkkyybbbrrbbb',
  'yyyyyyyybbbbbbbb',
];
/** Red, green, blue and alpha, from 0 to 255. */
export const COLORS: Record<string, [number, number, number, number]> = {
  y: [255, 209, 77, 255],
  k: [70, 48, 20, 255],
  b: [144, 194, 255, 255],
  r: [214, 48, 92, 255],
  w: [255, 255, 255, 255],
};
export const NAMES: Record<string, string> = {
  y: 'yellow',
  k: 'brown',
  b: 'blue',
  r: 'red',
  w: 'white',
};

export const texelsOf = (rows: string[]): Texels => ({
  width: rows[0]!.length,
  height: rows.length,
  data: new Uint8Array(rows.flatMap((row) => [...row].flatMap((letter) => COLORS[letter]!))),
});

export const HEART = ICONS.map((row) => row.slice(8));
