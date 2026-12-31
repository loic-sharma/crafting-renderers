import { createDragPoint } from '../../components/drag-point';
import { configureCanvas, fitCanvases, startFigure, type Gpu } from '../../gpu/figure';
import type { Point } from '../../renderer/path';
import { Renderer } from '../../renderer/renderer';
import { uploadTexture } from '../../renderer/texture';
import { percentages } from '../vertex-buffers/mix';
import { COLORS, HEART, NAMES, texelsOf } from './icons';
import { colorOf, neighborsAt, SIZE } from './nearby';

const root = document.querySelector<HTMLElement>('[data-figure="filter"]')!;
const find = <T extends Element>(selector: string) => root.querySelector<T>(selector)!;

function start(gpu: Gpu) {
  const { device } = gpu;
  const renderer = new Renderer(device, gpu.format);
  const texture = uploadTexture(device, [texelsOf(HEART)]);
  const samplers = {
    nearest: device.createSampler(),
    linear: device.createSampler({ magFilter: 'linear' }),
  };
  const canvas = find<HTMLCanvasElement>('canvas');
  const context = configureCanvas(canvas, gpu);
  const rows = [...root.querySelectorAll<HTMLElement>('[data-row]')];
  const places = rows.map((row) => row.querySelector('[data-place]')!.textContent!);
  const point: Point = { x: 32, y: 95 };
  const filter = () =>
    find<HTMLInputElement>('[name="filter"]:checked').value as 'nearest' | 'linear';

  const draw = () =>
    renderer.renderImages(context.getCurrentTexture(), SIZE, [
      {
        texture,
        sampler: samplers[filter()],
        destination: { left: 0, top: 0, right: SIZE, bottom: SIZE },
      },
    ]);

  function update() {
    const neighbors = neighborsAt(point, filter());
    const percents = percentages(neighbors.map(({ share }) => share));
    rows.forEach((row, i) => {
      const neighbor = neighbors[i];
      const part = <T extends Element>(selector: string) => row.querySelector<T>(selector)!;
      const color = neighbor && `rgb(${COLORS[neighbor.letter]!.slice(0, 3).join(' ')})`;
      part<HTMLElement>('i').style.background = color ?? 'none';
      part('[data-place]').textContent =
        neighbors.length > 1 ? places[i]! : i === 0 ? 'Nearest' : '–';
      part<HTMLElement>('[data-share-bar]').style.width = `${(neighbor?.share ?? 0) * 100}%`;
      part('[data-share]').textContent = neighbor ? `${percents[i]}%` : '–';
    });
    const spokes = neighbors
      .map(({ center }) => `M${point.x} ${point.y}L${center.x} ${center.y}`)
      .join('');
    root.querySelectorAll('[data-spokes]').forEach((path) => path.setAttribute('d', spokes));
    const [red, green, blue] = colorOf(neighbors);
    find<HTMLElement>('[data-swatch]').style.background = `rgb(${red} ${green} ${blue})`;
    const names = [
      ...new Set(neighbors.filter((_, i) => percents[i]! > 0).map(({ letter }) => NAMES[letter]!)),
    ];
    find('[data-mix]').textContent =
      names.length > 1
        ? `A mix of ${new Intl.ListFormat('en').format(names)}: ${red}, ${green}, ${blue}.`
        : `Only ${names[0]}: ${red}, ${green}, ${blue}.`;
  }

  createDragPoint(find('.stage'), point, {
    size: SIZE,
    label: 'Point',
    className: 'anchor',
    describedBy: 'filter-hint',
    onMove: update,
  });
  root.querySelectorAll('[name="filter"]').forEach((radio) =>
    radio.addEventListener('change', () => {
      update();
      draw();
    }),
  );
  update();
  fitCanvases([canvas], draw);
}

void startFigure(root, start);
