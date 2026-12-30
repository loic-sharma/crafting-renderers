import { highlight } from '../../editor/highlight';
import { configureCanvas, fitCanvases, startFigure, type Gpu } from '../../gpu/figure';
import { IDENTITY, multiply, transformPoint, translate, type Matrix } from '../../renderer/matrix';
import type { Point, Triangle } from '../../renderer/path';
import { Renderer } from '../../renderer/renderer';
import { COLOR } from '../uniforms/star';
import { codeOf, HEIGHT, MARGIN, ORDERS, WIDTH } from './orders';
import { SIZE } from './presets';

const root = document.querySelector<HTMLElement>('[data-figure="order"]')!;
const find = <T extends Element>(selector: string) => root.querySelector<T>(selector)!;

const CORNERS: [Point, Point, Point, Point] = [
  { x: 0, y: 0 },
  { x: WIDTH, y: 0 },
  { x: WIDTH, y: HEIGHT },
  { x: 0, y: HEIGHT },
];
const [A, B, C, D] = CORNERS;
const TRIANGLES: Triangle[] = [
  [A, B, D],
  [D, B, C],
];

const svg = (name: string, attributes: Record<string, string>, text = '') => {
  const element = document.createElementNS('http://www.w3.org/2000/svg', name);
  for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, value);
  element.textContent = text;
  return element;
};

function start(gpu: Gpu) {
  const renderer = new Renderer(gpu.device, gpu.format);
  const canvas = find<HTMLCanvasElement>('canvas');
  const context = configureCanvas(canvas, gpu);
  const slider = find<HTMLInputElement>('input[type="range"]');
  const order = () => ORDERS[find<HTMLInputElement>('input[type="radio"]:checked').value]!;

  /** The matrix after each step, starting with none. The last one is the whole matrix. */
  const stages = (): Matrix[] => {
    const angle = (slider.valueAsNumber * Math.PI) / 180;
    return order().reduceRight(
      (all, { matrix }) => [...all, multiply(matrix(angle), all.at(-1)!)],
      [IDENTITY],
    );
  };
  const draw = () =>
    renderer.renderDirect(context.getCurrentTexture(), SIZE + MARGIN, [
      {
        triangles: TRIANGLES,
        color: [...COLOR],
        transform: multiply(translate(MARGIN, MARGIN), stages().at(-1)!),
      },
    ]);

  function update() {
    find('[data-angle]').textContent = `${slider.value}°`;
    const all = stages();
    find('[data-ghosts]').replaceChildren(
      ...all.flatMap((matrix, i) => {
        const outline = CORNERS.map((corner) => transformPoint(matrix, corner));
        const last = i === all.length - 1;
        const { x, y } = transformPoint(matrix, { x: 14 + 18 * i, y: HEIGHT - 9 });
        // Each label is further along its rectangle, so that they stay apart when rectangles overlap.
        const label = svg(
          'text',
          { x: String(x), y: String(y), class: last ? 'last' : '' },
          i === 0 ? 'start' : String(i),
        );
        if (last) return [label];
        const d = `M${outline.map((p) => `${p.x} ${p.y}`).join('L')}Z`;
        return [svg('path', { d, class: 'ghost' }), label];
      }),
    );
    draw();
  }

  function choose() {
    find('[data-code]').replaceChildren(...highlight(codeOf(order())));
    find('[data-steps]').replaceChildren(
      ...order()
        .toReversed()
        .map(({ code, effect }) => {
          const item = document.createElement('li');
          const name = document.createElement('code');
          name.textContent = code;
          item.append(name, ` ${effect}`);
          return item;
        }),
    );
    update();
  }

  slider.addEventListener('input', update);
  root.querySelectorAll('input[type="radio"]').forEach((radio) =>
    radio.addEventListener('change', choose),
  );
  // A browser may restore earlier choices when the page is reloaded.
  choose();
  fitCanvases([canvas], draw);
}

void startFigure(root, start);
