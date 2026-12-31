import { PIXELS } from '../first-triangle/pixels';

/** Points at the next thing to fix in a picture that doesn't match the target. */
export function hintFor(actual: Uint8ClampedArray, target: Uint8ClampedArray): string {
  const pixel = (image: Uint8ClampedArray, i: number) => image.slice(i, i + 4).join();
  const background = pixel(target, 0);
  const colors = new Set<string>();
  let wrongShape = 0;
  for (let i = 0; i < target.length; i += 4) {
    const covered = pixel(actual, i) !== background;
    if (covered) colors.add(pixel(actual, i));
    if (covered !== (pixel(target, i) !== background)) wrongShape++;
  }
  if (colors.size === 0) return 'Only the background is visible. None of the triangle shows up.';
  if (colors.has('0,0,0,0')) return 'Your code never drew into the canvas.';
  // A rounding difference may move a pixel or two at the edges.
  if (wrongShape > PIXELS / 8) {
    return 'The corners are in the wrong places. Does cornerLayout match the updated vertices list?';
  }
  if (colors.size === 1) {
    return 'The corners are right, but every pixel still has the same color.';
  }
  return 'The colors mix now, but they aren’t the target’s colors. Check the numbers and where cornerLayout says each color starts.';
}
