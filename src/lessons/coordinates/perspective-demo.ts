import { configureCanvas, fitCanvases, startFigure, type Gpu } from '../../gpu/figure';
import { transformPoint } from '../../renderer/matrix';
import type { Triangle } from '../../renderer/path';
import { Renderer, type Color } from '../../renderer/renderer';
import { COLOR } from '../uniforms/star';
import { CORNERS, HALF, placeOf, rowsOf, wAt } from './perspective';
import { SIZE } from './presets';

const root = document.querySelector<HTMLElement>('[data-figure="perspective"]')!;
const find = <T extends Element>(selector: string) => root.querySelector<T>(selector)!;

/** A checkerboard, because its cells show how far away each part looks. */
const CELLS = 6;
const LIGHT: Color = [0.72, 0.63, 0.93, 1];
function cellsOf(parity: number): Triangle[] {
  const step = (2 * HALF) / CELLS;
  return Array.from({ length: CELLS * CELLS }, (_, i) => [i % CELLS, Math.floor(i / CELLS)])
    .filter(([column, row]) => (column! + row!) % 2 === parity)
    .flatMap(([column, row]): Triangle[] => {
      const [left, top] = [column! * step - HALF, row! * step - HALF];
      const [right, bottom] = [left + step, top + step];
      const [a, b] = [{ x: right, y: top }, { x: left, y: bottom }];
      return [
        [{ x: left, y: top }, a, b],
        [b, a, { x: right, y: bottom }],
      ];
    });
}

function start(gpu: Gpu) {
  const renderer = new Renderer(gpu.device, gpu.format);
  const canvas = find<HTMLCanvasElement>('canvas');
  const context = configureCanvas(canvas, gpu);
  const sliders = [...root.querySelectorAll<HTMLInputElement>('[data-axis]')];
  const fills = [
    { triangles: cellsOf(0), color: [...COLOR] as Color },
    { triangles: cellsOf(1), color: LIGHT },
  ];

  const numbers = () => sliders.map((slider) => slider.valueAsNumber) as [number, number];
  const draw = () => {
    const transform = placeOf(...numbers());
    renderer.renderDirect(
      context.getCurrentTexture(),
      SIZE,
      fills.map((fill) => ({ ...fill, transform })),
    );
  };

  function update() {
    const [x, y] = numbers();
    const cells = rowsOf(x, y).flat();
    root.querySelectorAll('[data-entry]').forEach((cell, i) => (cell.textContent = cells[i]!));
    sliders.forEach((slider, i) => {
      find(`[data-value="${slider.dataset.axis}"]`).textContent = cells[12 + i]!;
      slider.setAttribute('aria-valuetext', cells[12 + i]!);
    });
    find('[data-labels]').replaceChildren(
      ...CORNERS.map((corner) => {
        const at = transformPoint(placeOf(x, y), corner);
        const label = document.createElementNS('http://www.w3.org/2000/svg', 'text');
        // Just outside the corner, but never outside the picture.
        const near = (v: number, low: number) => Math.min(Math.max(v, low), SIZE - low);
        label.setAttribute('x', String(near(at.x + Math.sign(corner.x) * 4, 14)));
        label.setAttribute('y', String(near(at.y + Math.sign(corner.y) * 8, 7)));
        label.textContent = wAt(corner, x, y).toFixed(2);
        return label;
      }),
    );
    find('[data-status]').textContent =
      x || y
        ? 'Where w is larger, the corners are closer together.'
        : 'w is 1 at every corner, so the division changes nothing.';
    draw();
  }

  sliders.forEach((slider) => slider.addEventListener('input', update));
  find('[data-reset]').addEventListener('click', () => {
    sliders.forEach((slider) => (slider.value = '0'));
    update();
  });
  update();
  fitCanvases([canvas], draw);
}

void startFigure(root, start);
