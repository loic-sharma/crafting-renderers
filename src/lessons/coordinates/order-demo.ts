import { configureCanvas, fitCanvases, startFigure, type Gpu } from '../../gpu/figure';
import { IDENTITY, multiply, transformPoint, translate, type Matrix } from '../../renderer/matrix';
import type { Point, Triangle } from '../../renderer/path';
import { Renderer } from '../../renderer/renderer';
import { COLOR } from '../uniforms/star';
import {
  codeOf,
  effectOf,
  HEIGHT,
  MARGIN,
  matrixOf,
  MAX_STEPS,
  NEW_STEPS,
  ORDERS,
  sameSteps,
  WIDTH,
  type Step,
} from './orders';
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
  const radios = [...root.querySelectorAll<HTMLInputElement>('input[type="radio"]')];
  const list = find<HTMLOListElement>('[data-code]');
  let steps: Step[] = [];

  /** The matrix after each step, starting with none. The last one is the whole matrix. */
  const stages = (): Matrix[] => {
    const angle = (slider.valueAsNumber * Math.PI) / 180;
    return steps.reduceRight(
      (all, step) => [...all, multiply(matrixOf(step, angle), all.at(-1)!)],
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
    const spacing = Math.min(18, (WIDTH - 24) / steps.length);
    find('[data-ghosts]').replaceChildren(
      ...all.flatMap((matrix, i) => {
        const outline = CORNERS.map((corner) => transformPoint(matrix, corner));
        const last = i === all.length - 1;
        const { x, y } = transformPoint(matrix, { x: 14 + spacing * i, y: HEIGHT - 9 });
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
    find('[data-steps]').replaceChildren(
      ...steps.toReversed().map((step, i) => {
        const item = document.createElement('li');
        const name = document.createElement('code');
        name.textContent = codeOf(step);
        item.append(name, ` ${effectOf(step, all[i]!)}`);
        return item;
      }),
    );
    // Any order can be reached by hand, so show when it is one of the three.
    radios.forEach((radio) => (radio.checked = sameSteps(steps, ORDERS[radio.value]!)));
    draw();
  }

  /** Writes the steps as lines of code, with fields for the numbers and buttons to rearrange them. */
  function showCode() {
    const button = (text: string, label: string, disabled: boolean, onClick: () => void) => {
      const element = document.createElement('button');
      element.type = 'button';
      element.textContent = text;
      element.setAttribute('aria-label', label);
      element.title = label;
      element.disabled = disabled;
      element.addEventListener('click', onClick);
      return element;
    };
    list.replaceChildren(
      ...steps.map((step, i) => {
        const item = document.createElement('li');
        const code = document.createElement('span');
        const inputs = step.values.map((value, k) => {
          const input = document.createElement('input');
          input.type = 'number';
          input.step = step.kind === 'scale' ? '0.1' : '5';
          input.value = String(value);
          input.setAttribute('aria-label', `Line ${i + 1}, ${step.kind} ${'xy'[k]}`);
          input.addEventListener('input', () => {
            // An empty or unfinished number counts as 0.
            step.values[k] = input.valueAsNumber || 0;
            update();
          });
          return input;
        });
        code.append(
          i === 0 ? 'let place = ' : 'place = multiply(place, ',
          `${step.kind}(`,
          ...(inputs.length ? inputs.flatMap((input, k) => (k ? [', ', input] : [input])) : ['angle']),
          i === 0 ? ');' : '));',
        );
        const buttons = document.createElement('span');
        buttons.className = 'buttons';
        const swap = (to: number) => () => {
          [steps[i], steps[to]] = [steps[to]!, steps[i]!];
          showCode();
          // Keep the focus on the line that moved, so that it can be moved again.
          const moved = [...list.children[to]!.querySelectorAll('button')];
          const same = moved[to < i ? 0 : 1]!;
          (same.disabled ? moved[to < i ? 1 : 0]! : same).focus();
        };
        buttons.append(
          button('↑', `Move line ${i + 1} up`, i === 0, swap(i - 1)),
          button('↓', `Move line ${i + 1} down`, i === steps.length - 1, swap(i + 1)),
          button('×', `Remove line ${i + 1}`, steps.length === 1, () => {
            steps.splice(i, 1);
            showCode();
            const next = list.children[Math.min(i, steps.length - 1)]!;
            next.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus();
          }),
        );
        item.append(code, buttons);
        return item;
      }),
    );
    adders.forEach((adder) => (adder.disabled = steps.length >= MAX_STEPS));
    update();
  }

  const adders = [...root.querySelectorAll<HTMLButtonElement>('[data-add]')];
  adders.forEach((adder) =>
    adder.addEventListener('click', () => {
      const kind = adder.dataset.add as Step['kind'];
      steps.push({ kind, values: [...NEW_STEPS[kind]] });
      showCode();
    }),
  );
  const choose = (name: string) => {
    steps = structuredClone(ORDERS[name]!);
    showCode();
  };
  slider.addEventListener('input', update);
  radios.forEach((radio) => radio.addEventListener('change', () => choose(radio.value)));
  // A browser may restore an earlier choice when the page is reloaded.
  choose((radios.find((radio) => radio.checked) ?? radios[0]!).value);
  fitCanvases([canvas], draw);
}

void startFigure(root, start);
