import { PIXELS } from '../first-triangle/pixels';
import {
  IDENTITY,
  multiply,
  pixelsToClip,
  rotate,
  scale,
  transformPoint,
  translate,
  type Matrix,
} from '../../renderer/matrix';

const TO_CLIP = pixelsToClip(200, 200);
const PLACE = translate(20, 50);
const ANGLE = Math.PI / 6;
const aroundCenter = (angle: number) =>
  multiply(translate(50, 25), rotate(angle), translate(-50, -25));
/** What the exercise's `pixelsToClip` does before the reader finishes it. */
const UNFINISHED = scale(1 / 100, 1 / 100);

/** Pictures that a half-finished or mistaken program draws, and what to do next. */
const STATES: { transform: Matrix; hint: string }[] = [
  {
    transform: IDENTITY,
    hint: 'The shader doesn’t use the matrix yet, so clip space cuts off most of the rectangle.',
  },
  ...[PLACE, multiply(PLACE, aroundCenter(ANGLE))].map((place) => ({
    transform: multiply(UNFINISHED, place),
    hint: 'The shader uses the matrix now. But (0, 0) is still in the center, and y points up. Finish pixelsToClip.',
  })),
  {
    transform: multiply(scale(1, -1), UNFINISHED, PLACE),
    hint: 'Now y points down. But (0, 0) is still in the center.',
  },
  {
    transform: multiply(translate(-1, -1), UNFINISHED, PLACE),
    hint: 'Now (0, 0) is at the bottom left, because y still points up.',
  },
  {
    transform: multiply(TO_CLIP, PLACE),
    hint: 'The rectangle is in the right place. Now turn it around its center.',
  },
  {
    transform: multiply(TO_CLIP, PLACE, rotate(ANGLE)),
    hint: 'It turned around its own top left corner. Which point has to be at (0, 0) when it turns?',
  },
  {
    transform: multiply(TO_CLIP, rotate(ANGLE), PLACE),
    hint: 'It turned around the canvas’s top left corner, because it was moved first. The last matrix is applied first.',
  },
  {
    transform: multiply(TO_CLIP, PLACE, aroundCenter(-ANGLE)),
    hint: 'It turned the wrong way. Positive angles are clockwise here.',
  },
  {
    transform: multiply(TO_CLIP, PLACE, translate(-50, -25), rotate(ANGLE), translate(50, 25)),
    hint: 'The two moves around the rotation are the wrong way round. The last one is applied first.',
  },
];

/** For each pixel, whether the rectangle covers its center. */
function coverageOf(transform: Matrix): boolean[] {
  const corners = [
    { x: 0, y: 0 },
    { x: 100, y: 0 },
    { x: 100, y: 50 },
    { x: 0, y: 50 },
  ].map((corner) => transformPoint(transform, corner));
  return Array.from({ length: PIXELS * PIXELS }, (_, i) => {
    const x = (((i % PIXELS) + 0.5) / PIXELS) * 2 - 1;
    const y = 1 - ((Math.floor(i / PIXELS) + 0.5) / PIXELS) * 2;
    // Inside, the point is on the same side of all four edges.
    const sides = corners.map((a, k) => {
      const b = corners[(k + 1) % 4]!;
      return (b.x - a.x) * (y - a.y) - (b.y - a.y) * (x - a.x) > 0;
    });
    return sides.every((side) => side === sides[0]);
  });
}

const differs = (a: Uint8ClampedArray, b: Uint8ClampedArray, i: number, j: number) =>
  [0, 1, 2, 3].some((k) => Math.abs(a[i * 4 + k]! - b[j * 4 + k]!) > 2);

/** GPUs may round a corner a little differently when a matrix is worked out another way. */
const ROUNDING = 3;

export function matches(actual: Uint8ClampedArray, target: Uint8ClampedArray): boolean {
  let wrong = 0;
  for (let i = 0; i < target.length / 4; i++) if (differs(actual, target, i, i)) wrong++;
  return wrong <= ROUNDING;
}

/** Points at the next thing to fix in a picture that doesn't match the target. */
export function hintFor(actual: Uint8ClampedArray, target: Uint8ClampedArray): string {
  if (actual.every((value) => value === 0)) return 'Your code never drew into the canvas.';
  // The target's own top left pixel is background.
  const drawn = Array.from({ length: PIXELS * PIXELS }, (_, i) => differs(actual, target, i, 0));
  const found = STATES.find(({ transform }) => {
    const expected = coverageOf(transform);
    return drawn.filter((value, i) => value !== expected[i]).length <= PIXELS / 4;
  });
  if (found) return found.hint;
  if (!drawn.includes(true)) {
    return 'Only the background is there, so the rectangle is outside the canvas. Is (0, 0) at the top left, and does y point down?';
  }
  return 'Compare your rectangle with the target. Is it in the right place, and turned around its center?';
}
