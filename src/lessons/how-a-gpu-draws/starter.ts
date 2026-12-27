/** How many pixels wide the exercise's image is. The starter code mentions it too. */
export const PIXELS = 40;

const shader = (red: string, note: string) => `@fragment
fn fragmentMain(
  @builtin(position) pixel: vec4f,
) -> @location(0) vec4f {
${note}  let red = ${red};
  return vec4f(red, 0.25, 0.8, 1.0);
}
`;

export const STARTER_WGSL = shader(
  '0.5',
  '  // TODO: 0 at the left edge, 1 at the right edge.\n',
);
export const TARGET_WGSL = shader('pixel.x / 40.0', '');

/**
 * Points at what is wrong with a picture that doesn't match the target. Both
 * have four bytes for each pixel, row by row.
 */
export function hintFor(actual: Uint8ClampedArray, target: Uint8ClampedArray): string {
  const covered: { x: number; y: number; red: number }[] = [];
  let othersMatch = true;
  for (let i = 0; i < target.length; i += 4) {
    if (target[i + 3] === 0) continue;
    const index = i / 4;
    covered.push({ x: index % PIXELS, y: Math.floor(index / PIXELS), red: actual[i]! });
    othersMatch &&= [1, 2, 3].every((k) => Math.abs(actual[i + k]! - target[i + k]!) <= 2);
  }
  if (!othersMatch) return 'Only red should change. Leave the other three numbers as they were.';

  if (covered.every(({ red }) => red === 255)) {
    return 'Red is at its maximum everywhere. pixel.x goes up to 40, but a color stops at 1.';
  }
  if (covered.every(({ red }) => red === covered[0]!.red)) {
    return 'Every pixel has the same red. How can the shader tell which pixel it is running for?';
  }
  /** Whether pixels that share a row, or a column, all have the same red. */
  const constantAlong = (axis: 'x' | 'y') => {
    const seen = new Map<number, number>();
    return covered.every((p) => {
      const first = seen.get(p[axis]) ?? p.red;
      seen.set(p[axis], first);
      return Math.abs(first - p.red) <= 2;
    });
  };
  if (constantAlong('y')) return 'Red changes from top to bottom. Which number runs left to right?';
  if (!constantAlong('x')) return 'Red should depend on pixel.x alone.';
  return 'Red changes from left to right, but it isn’t 0 at the left edge and 1 at the right edge.';
}
