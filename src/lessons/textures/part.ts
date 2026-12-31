import type { Point } from '../../renderer/path';

/** Both pictures are this many logical units wide. */
export const SIZE = 200;
/** Where the image is in the right-hand picture. The space around it is part of the demo. */
export const IMAGE = { left: 50, top: 75, width: 100, height: 50 };

export const toUv = ({ x, y }: Point): Point => ({
  x: (x - IMAGE.left) / IMAGE.width,
  y: (y - IMAGE.top) / IMAGE.height,
});
const fromUv = (u: number, v: number): Point => ({
  x: IMAGE.left + u * IMAGE.width,
  y: IMAGE.top + v * IMAGE.height,
});

export interface Part {
  a: Point;
  b: Point;
}
/** Where A, the top left corner, and B, the bottom right one, are in the image. */
export const PARTS: Record<string, Part> = {
  'Whole image': { a: fromUv(0, 0), b: fromUv(1, 1) },
  'Only the heart': { a: fromUv(0.5, 0), b: fromUv(1, 1) },
  Mirror: { a: fromUv(1, 0), b: fromUv(0, 1) },
  'Zoom out': { a: fromUv(-0.5, -0.5), b: fromUv(1.5, 1.5) },
};

export const MODES: Record<string, GPUAddressMode> = {
  clamp: 'clamp-to-edge',
  repeat: 'repeat',
  mirror: 'mirror-repeat',
};
export const readable = (value: number) => value.toFixed(2).replace('-', '−');
