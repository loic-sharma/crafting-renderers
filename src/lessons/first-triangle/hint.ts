/** Points at the next thing to fix in a picture that doesn't match the target. */
export function hintFor(actual: Uint8ClampedArray, target: Uint8ClampedArray): string {
  const colors = new Set<string>();
  for (let i = 0; i < actual.length; i += 4) colors.add(actual.slice(i, i + 4).join());
  const [first] = colors;
  if (colors.size === 1 && first === '0,0,0,0') return 'Your code never drew into the canvas.';
  if (colors.size === 1 && first === '0,0,0,255') {
    return 'The image is black, because the GPU never got your commands. Which call hands them over?';
  }
  if (colors.size === 1) {
    return 'The background is there, so the GPU ran your commands. But none of them drew a triangle that shows.';
  }
  const wanted = new Set<string>();
  for (let i = 0; i < target.length; i += 4) wanted.add(target.slice(i, i + 4).join());
  if ([...colors].some((color) => !wanted.has(color))) {
    return 'The colors differ from the target. Only the corners need to change.';
  }
  return 'That’s a triangle, drawn by your own code. Now move its corners to match the target.';
}
