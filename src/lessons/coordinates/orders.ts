import { rotate, translate, type Matrix } from '../../renderer/matrix';

/** The order demo's rectangle, in logical pixels, with its top left corner at (0, 0). */
export const WIDTH = 80;
export const HEIGHT = 40;
/** The space shown to the left of the canvas and above it, where some steps end up. */
export const MARGIN = 60;

interface Step {
  /** The matrix as the lesson's program writes it. */
  code: string;
  matrix: (angle: number) => Matrix;
  /** What it does to the rectangle when its turn comes. */
  effect: string;
}

const move = (x: number, y: number, effect: string): Step => ({
  code: `translate(${x}, ${y})`,
  matrix: () => translate(x, y),
  effect,
});
const turn = (effect: string): Step => ({ code: 'rotate(angle)', matrix: rotate, effect });

/** Each order's matrices, as they are written: the last one is applied first. */
export const ORDERS: Record<string, Step[]> = {
  'translate, rotate': [
    move(100, 60, 'moves it into place.'),
    turn('turns it around its own top left corner, which is at (0, 0).'),
  ],
  'rotate, translate': [
    turn('turns it around (0, 0), which is now far from the rectangle.'),
    move(100, 60, 'moves it into place.'),
  ],
  'Around the center': [
    move(100, 60, 'moves it into place.'),
    turn('turns it around (0, 0), which is now its center.'),
    move(-40, -20, 'puts its center at (0, 0).'),
  ],
};
export const START_ANGLE = 30;

/** An order as the lines of code that build its matrix. */
export const codeOf = (steps: Step[]) =>
  steps
    .map(({ code }, i) => (i === 0 ? `let place = ${code};` : `place = multiply(place, ${code});`))
    .join('\n');
