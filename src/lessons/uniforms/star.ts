/** The points of a five-pointed star around (0, 0), in clip space. The radii make its long edges straight. */
const outline = Array.from({ length: 10 }, (_, i) => {
  const radius = i % 2 === 0 ? 0.45 : 0.172;
  const angle = (i * Math.PI) / 5;
  return [radius * Math.sin(angle), radius * Math.cos(angle)] as const;
});

/** The star as separate triangles: x and y for each of its corners. */
export const STAR = outline.flatMap((point, i) => [
  0,
  0,
  ...point,
  ...outline[(i + 1) % outline.length]!,
]);
export const STAR_CORNERS = STAR.length / 2;

/** Where the star starts, and its color. */
export const OFFSET = [-0.3, 0.2] as const;
export const COLOR = [0.42, 0.27, 0.78, 1] as const;
