import { PIXELS } from '../first-triangle/pixels';
import { COLORS, HEART, ICONS } from './icons';

/** The canvas is 200 logical pixels wide. */
const toPixel = (logical: number) => (logical / 200) * PIXELS;

/** Points at the next thing to fix in a picture that doesn't match the target. */
export function hintFor(actual: Uint8ClampedArray, target: Uint8ClampedArray): string {
  if (actual.every((value) => value === 0)) return 'Your code never drew into the canvas.';
  const at = (x: number, y: number) => [0, 1, 2].map((k) => actual[(y * PIXELS + x) * 4 + k]!);
  const distance = (a: number[], b: number[]) =>
    a.reduce((sum, value, k) => sum + Math.abs(value - b[k]!), 0);
  const background = [...target.slice(0, 3)];

  // The box around everything drawn. The target's own top left pixel is background.
  const drawn = Array.from({ length: PIXELS * PIXELS }, (_, i) => [
    i % PIXELS,
    Math.floor(i / PIXELS),
  ]).filter(([x, y]) => distance(at(x!, y!), background) > 6);
  if (drawn.length === 0) return 'Only the background is there. The rectangle doesn’t show.';
  const [xs, ys] = [0, 1].map((k) => drawn.map((point) => point[k]!)) as [number[], number[]];
  const box = [Math.min(...xs), Math.min(...ys), Math.max(...xs) + 1, Math.max(...ys) + 1];
  const isBox = (...logical: number[]) => logical.every((v, k) => toPixel(v) === box[k]);

  const colors = new Set(drawn.map(([x, y]) => at(x!, y!).join()));
  if (colors.size === 1) {
    return 'Every pixel has the same color, because the shader always looks up the same place in the image.';
  }

  const [square, low] = [isBox(20, 20, 180, 180), isBox(20, 20, 180, 100)];
  if (!square && !low) {
    return 'The rectangle isn’t where the target’s is. It should go from 20 to 180, across and down.';
  }
  /** Whether the rectangle shows these rows of texels, going by the color in the middle of each. */
  const shows = (rows: string[]) => {
    const [width, height] = [toPixel(160) / rows[0]!.length, toPixel(low ? 80 : 160) / rows.length];
    const wrong = rows.flatMap((row, y) =>
      [...row].filter((letter, x) => {
        const color = at(
          toPixel(20) + Math.floor((x + 0.5) * width),
          toPixel(20) + Math.floor((y + 0.5) * height),
        );
        const closest = Object.keys(COLORS).reduce((best, other) =>
          distance(color, COLORS[other]!) < distance(color, COLORS[best]!) ? other : best,
        );
        return letter !== closest;
      }),
    );
    // The heart and its mirror image differ in only four texels.
    return wrong.length <= 1;
  };

  if (shows(HEART)) {
    return low
      ? 'Only the heart is left, but it’s squashed. Make the rectangle 160 pixels high.'
      : 'The heart is in the right place. Now make its texels crisp. Which filter doesn’t mix them?';
  }
  if (shows(HEART.map((row) => [...row].reverse().join('')))) return 'The heart is mirrored. Are u and v right for each corner?';
  if (shows(ICONS.map((row) => row.slice(0, 8)))) return 'That’s the other half of the image. The heart is on the right.';
  if (shows(ICONS)) {
    return low
      ? 'The whole image is there. Now show only the heart: which u is in the middle of the image?'
      : 'The rectangle has the right size, but it still shows the whole image. Which u is in the middle of it?';
  }
  return 'It shows the wrong part of the image, or a corner is in the wrong place. Check x, y, u and v for all six corners.';
}
