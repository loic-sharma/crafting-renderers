import { createDragPoint } from '../../components/drag-point';
import { configureCanvas, fitCanvases, startFigure, type Gpu } from '../../gpu/figure';
import type { Point, Triangle } from '../../renderer/path';
import { Renderer, type Color } from '../../renderer/renderer';
import { CORNERS } from './corners';
import { mix, percentages, sharesAt } from './mix';

const root = document.querySelector<HTMLElement>('[data-figure="mix"]')!;
const find = <T extends Element>(selector: string) => root.querySelector<T>(selector)!;

const SIZE = 200;

function start(gpu: Gpu) {
  const renderer = new Renderer(gpu.device, gpu.format);
  const canvas = find<HTMLCanvasElement>('canvas');
  const context = configureCanvas(canvas, gpu);
  const colors = CORNERS.map(({ color }) => color.map(Number));
  const corners = CORNERS.map(({ position: [x, y] }) => ({
    x: ((Number(x) + 1) / 2) * SIZE,
    y: ((1 - Number(y)) / 2) * SIZE,
  })) as Triangle;
  // The text works out the color here: the shares are 50%, 30% and 20%.
  const point: Point = { x: 92, y: 100 };
  const bars = [...root.querySelectorAll<HTMLElement>('[data-bar]')];
  const labels = [...root.querySelectorAll('[data-share]')];

  function update() {
    const shares = sharesAt(corners, point);
    // Allows for rounding, since a point right on an edge has a share of 0.
    const inside = shares.every((share) => share > -1e-9);
    const percents = percentages(shares);
    bars.forEach((bar, i) => (bar.style.width = inside ? `${shares[i]! * 100}%` : '0'));
    labels.forEach((label, i) => {
      label.textContent = inside ? `${percents[i]}%` : '–';
    });
    root
      .querySelectorAll('[data-spokes]')
      .forEach((spokes) =>
        spokes.setAttribute(
          'd',
          inside ? corners.map(({ x, y }) => `M${point.x} ${point.y}L${x} ${y}`).join('') : '',
        ),
      );
    const color = mix(shares, colors);
    find<HTMLElement>('[data-swatch]').style.background = inside
      ? `rgb(${color.map((v) => v * 255).join(' ')})`
      : 'none';
    find('[data-mix]').textContent = inside
      ? `Red ${color[0]!.toFixed(2)}, green ${color[1]!.toFixed(2)}, blue ${color[2]!.toFixed(2)}.`
      : 'Outside the triangle, so the fragment shader doesn’t run here.';
  }

  createDragPoint(find('.stage'), point, {
    size: SIZE,
    label: 'Point',
    className: 'anchor',
    describedBy: 'mix-hint',
    onMove: update,
  });
  update();
  fitCanvases([canvas], () =>
    renderer.renderVertices(
      context.getCurrentTexture(),
      SIZE,
      corners.map((corner, i) => ({ ...corner, color: [...colors[i]!, 1] as Color })),
    ),
  );
}

void startFigure(root, start);
