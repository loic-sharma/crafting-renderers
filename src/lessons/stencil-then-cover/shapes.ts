import type { Anchor, Contour, Path } from '../../renderer/path';

/** Every drawing in this lesson lives in a square this many logical units wide. */
export const SIZE = 400;

const NONE = { x: 0, y: 0 };
const corner = (x: number, y: number): Anchor => ({ x, y, in: NONE, out: NONE });

/** An anchor whose curve passes straight through, with control points `d` ahead and behind. */
const smooth = (x: number, y: number, dx: number, dy: number): Anchor => ({
  x,
  y,
  in: { x: -dx, y: -dy },
  out: { x: dx, y: dy },
});

/** A point on a circle around the middle. `turn` runs counter-clockwise from the top, 0 to 1. */
const polar = (radius: number, turn: number) => ({
  x: Math.round(200 - radius * Math.sin(turn * 2 * Math.PI)),
  y: Math.round(200 - radius * Math.cos(turn * 2 * Math.PI)),
});

function star(): Path {
  const contour = Array.from({ length: 10 }, (_, i) => {
    const p = polar(i % 2 === 0 ? 170 : 75, i / 10);
    return corner(p.x, p.y);
  });
  return [contour];
}

/** A counter-clockwise circle. Four cubic curves make one that is accurate to about 0.03% of its radius. */
function circle(radius: number): Contour {
  const k = radius * 0.5523;
  return [
    smooth(200, 200 - radius, -k, 0),
    smooth(200 - radius, 200, 0, k),
    smooth(200, 200 + radius, k, 0),
    smooth(200 + radius, 200, 0, -k),
  ];
}

/** The same outline, drawn in the opposite direction. */
export const reverse = (contour: Contour): Contour =>
  contour.toReversed().map((a) => ({ ...a, in: a.out, out: a.in }));

const donut = (): Path => [circle(160), reverse(circle(75))];

/**
 * One curve that crosses itself: twice around counter-clockwise on the left,
 * then a clockwise lobe on the right.
 */
function loop(): Path {
  return [
    [
      smooth(150, 50, -70, 0),
      smooth(30, 200, 0, 85),
      smooth(150, 350, 75, 0),
      smooth(245, 215, 0, -60),
      smooth(155, 125, -45, 0),
      smooth(90, 205, 0, 45),
      smooth(160, 280, 80, 0),
      smooth(325, 105, 35, 0),
      smooth(380, 195, 0, 50),
      smooth(320, 290, -80, 0),
    ],
  ];
}

/** Five points joined in star order: it crosses itself, and its middle is wound twice. */
export function pentagram(): Path {
  const contour = Array.from({ length: 5 }, (_, i) => {
    const p = polar(170, (i * 2) / 5);
    return corner(p.x, p.y);
  });
  return [contour];
}

/** A capital A: a concave outline and a triangular hole. */
export const letterA = (): Path => [
  [
    corner(60, 360),
    corner(135, 360),
    corner(162, 290),
    corner(238, 290),
    corner(265, 360),
    corner(340, 360),
    corner(200, 40),
  ],
  [corner(200, 165), corner(223, 235), corner(177, 235)],
];

export const SHAPES = { star, donut, loop } as const;
export type ShapeName = keyof typeof SHAPES;
