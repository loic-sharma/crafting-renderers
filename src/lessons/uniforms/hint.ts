import { PIXELS } from '../first-triangle/pixels';

/** Where each pixel's numbers start. */
const everyPixel = (image: Uint8ClampedArray) =>
  Array.from({ length: image.length / 4 }, (_, i) => i * 4);

/** Points at the next thing to fix in a picture that doesn't match the target. */
export function hintFor(actual: Uint8ClampedArray, target: Uint8ClampedArray): string {
  const pixel = (image: Uint8ClampedArray, i: number) => image.slice(i, i + 4).join();
  const close = (a: Uint8ClampedArray, b: Uint8ClampedArray, i: number) =>
    [0, 1, 2].every((k) => Math.abs(a[i + k]! - b[i + k]!) <= 2);
  const background = pixel(target, 0);
  const [purple, green] = [...new Set(everyPixel(target).map((i) => pixel(target, i)))].filter(
    (color) => color !== background,
  );

  const seen = new Set(everyPixel(actual).map((i) => pixel(actual, i)));
  if (seen.has('0,0,0,0')) return 'Your code never drew into the canvas.';
  seen.delete(background);
  if (seen.size === 0) return 'Only the background is there. Neither triangle shows.';

  /** How many of the target's pixels of one color are different. */
  const wrong = (color: string | undefined) =>
    everyPixel(target).filter((i) => pixel(target, i) === color && !close(actual, target, i))
      .length;
  // A rounding difference may move a pixel or two at the edges.
  const tolerance = PIXELS / 8;
  if (!seen.has(purple!) && seen.has(green!)) {
    return 'Only the green triangle shows. Does each draw have its own buffer and bind group?';
  }
  if (wrong(purple) > tolerance) {
    return 'The purple triangle isn’t the target’s yet. Do the struct and the list have the same fields, in the same places?';
  }
  if (wrong(green) > tolerance) {
    return seen.size === 1
      ? 'The purple triangle is right. The green one is missing.'
      : 'The purple triangle is right. Check the second triangle’s numbers.';
  }
  return 'Both triangles are nearly right. Check their numbers.';
}
