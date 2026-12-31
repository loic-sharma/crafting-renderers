import { rotate, scale, transformPoint, translate, type Matrix } from '../../renderer/matrix';

/** The order demo's rectangle, in logical pixels, with its top left corner at (0, 0). */
export const WIDTH = 80;
export const HEIGHT = 40;
/** The space shown to the left of the canvas and above it, where some steps end up. */
export const MARGIN = 60;
export const START_ANGLE = 30;
/** More would no longer fit into the picture. */
export const MAX_STEPS = 6;

export interface Step {
  kind: 'translate' | 'rotate' | 'scale';
  /** The numbers in its parentheses. `rotate` has none, because it uses the demo's slider. */
  values: number[];
}

/** What a new step of each kind starts with. */
export const NEW_STEPS: Record<Step['kind'], number[]> = {
  translate: [20, 10],
  rotate: [],
  scale: [1.5, 1],
};

const move = (x: number, y: number): Step => ({ kind: 'translate', values: [x, y] });
const turn: Step = { kind: 'rotate', values: [] };

/** Each order's matrices, as they are written: the last one is applied first. */
export const ORDERS: Record<string, Step[]> = {
  'translate, rotate': [move(100, 60), turn],
  'rotate, translate': [turn, move(100, 60)],
  'Around the center': [move(100, 60), turn, move(-40, -20)],
};

export const sameSteps = (a: Step[], b: Step[]) => JSON.stringify(a) === JSON.stringify(b);

export function matrixOf({ kind, values: [x = 0, y = 0] }: Step, angle: number): Matrix {
  if (kind === 'rotate') return rotate(angle);
  return kind === 'translate' ? translate(x, y) : scale(x, y);
}

const readable = (value: number) => String(value).replace('-', '−');
export const codeOf = ({ kind, values }: Step) =>
  `${kind}(${kind === 'rotate' ? 'angle' : values.map(readable).join(', ')})`;

/** What a step does to the rectangle, which `before` has already moved. */
export function effectOf({ kind, values: [x = 0, y = 0] }: Step, before: Matrix): string {
  if (kind === 'translate') {
    const parts = [
      x && `${Math.abs(x)} pixels ${x > 0 ? 'right' : 'left'}`,
      y && `${Math.abs(y)} ${x ? '' : 'pixels '}${y > 0 ? 'down' : 'up'}`,
    ].filter(Boolean);
    return parts.length ? `moves it ${parts.join(' and ')}.` : 'leaves it where it is.';
  }
  const isAtOrigin = (px: number, py: number) => {
    const p = transformPoint(before, { x: px, y: py });
    return Math.hypot(p.x, p.y) < 0.01;
  };
  const where = isAtOrigin(0, 0)
    ? 'its own top left corner'
    : isAtOrigin(WIDTH / 2, HEIGHT / 2)
      ? 'its center'
      : 'neither its corner nor its center';
  return kind === 'rotate'
    ? `turns it around (0, 0), which is ${where} at that moment.`
    : `stretches it away from (0, 0), which is ${where} at that moment.`;
}
