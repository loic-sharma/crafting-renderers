import { createDragPoint } from '../../components/drag-point';
import { configureCanvas, fitCanvases, startFigure, type Gpu } from '../../gpu/figure';
import { transformPoint, type Matrix } from '../../renderer/matrix';
import type { Point, Triangle } from '../../renderer/path';
import { Renderer } from '../../renderer/renderer';
import { COLOR } from '../uniforms/star';
import { cellsOf, CORNER, LETTER, PRESETS, SIZE, sumOf, type Arrows } from './presets';

const root = document.querySelector<HTMLElement>('[data-figure="matrix"]')!;
const find = <T extends Element>(selector: string) => root.querySelector<T>(selector)!;

const TRIANGLES = LETTER.flatMap(([left, top, right, bottom]): Triangle[] => {
  const [a, b] = [{ x: right, y: top }, { x: left, y: bottom }];
  return [
    [{ x: left, y: top }, a, b],
    [b, a, { x: right, y: bottom }],
  ];
});

/** Enough grid lines to fill the canvas for most matrices. */
const REACH = 40;
const line = (a: Point, b: Point) => `M${a.x} ${a.y}L${b.x} ${b.y}`;

const plus = (a: Point, b: Point): Point => ({ x: a.x + b.x, y: a.y + b.y });
const minus = (a: Point, b: Point): Point => ({ x: a.x - b.x, y: a.y - b.y });

const matrixOf = ({ x, y, origin }: Arrows): Matrix => [
  ...[x.x, x.y, 0, 0],
  ...[y.x, y.y, 0, 0],
  ...[0, 0, 1, 0],
  ...[origin.x, origin.y, 0, 1],
];

function start(gpu: Gpu) {
  const renderer = new Renderer(gpu.device, gpu.format);
  const canvas = find<HTMLCanvasElement>('canvas');
  const context = configureCanvas(canvas, gpu);
  const arrows: Arrows = structuredClone(PRESETS['Start over']!);

  const draw = () =>
    renderer.renderDirect(context.getCurrentTexture(), SIZE, [
      { triangles: TRIANGLES, color: [...COLOR], transform: matrixOf(arrows) },
    ]);

  // The dots at the arrows' tips. The one at the origin is `arrows.origin` itself.
  const tips = { x: plus(arrows.origin, arrows.x), y: plus(arrows.origin, arrows.y) };
  const axes = ['x', 'y'] as const;
  const dots = axes.map((axis) =>
    createDragPoint(find('.stage'), tips[axis], {
      size: SIZE,
      label: `Tip of the ${axis} arrow`,
      describe: () => `x ${arrows[axis].x}, y ${arrows[axis].y} from the origin`,
      className: `anchor ${axis}-tip`,
      describedBy: 'matrix-hint',
      onMove() {
        arrows[axis] = minus(tips[axis], arrows.origin);
        update();
      },
    }),
  );
  dots.push(
    createDragPoint(find('.stage'), arrows.origin, {
      size: SIZE,
      label: 'Origin',
      className: 'anchor',
      describedBy: 'matrix-hint',
      onMove: update,
    }),
  );

  function update() {
    axes.forEach((axis) => {
      Object.assign(tips[axis], plus(arrows.origin, arrows[axis]));
      find(`[data-arrow="${axis}"]`).setAttribute('d', line(arrows.origin, tips[axis]));
    });
    dots.forEach((dot) => dot.sync());
    const matrix = matrixOf(arrows);
    const at = (x: number, y: number) => transformPoint(matrix, { x, y });
    find('[data-grid]').setAttribute(
      'd',
      Array.from({ length: 2 * REACH + 1 }, (_, i) => i - REACH)
        .map((i) => line(at(i, -REACH), at(i, REACH)) + line(at(-REACH, i), at(REACH, i)))
        .join(''),
    );
    const corner = transformPoint(matrix, CORNER);
    find('[data-corner]').setAttribute('d', `M${corner.x - 3} ${corner.y - 3}h6v6h-6z`);

    const cells = cellsOf(arrows).flat();
    root.querySelectorAll('[data-cell]').forEach((cell, i) => (cell.textContent = cells[i]!));
    axes.forEach((axis) => (find(`[data-sum="${axis}"]`).textContent = sumOf(arrows, axis)));
    draw();
  }

  root.querySelectorAll<HTMLButtonElement>('[data-preset]').forEach((button) =>
    button.addEventListener('click', () => {
      const { x, y, origin } = PRESETS[button.dataset.preset!]!;
      Object.assign(arrows, { x, y });
      Object.assign(arrows.origin, origin);
      update();
    }),
  );
  update();
  fitCanvases([canvas], draw);
}

void startFigure(root, start);
