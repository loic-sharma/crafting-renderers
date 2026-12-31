import { createDragPoint } from '../../components/drag-point';
import { configureCanvas, fitCanvases, startFigure, type Gpu } from '../../gpu/figure';
import { Renderer } from '../../renderer/renderer';
import { uploadTexture } from '../../renderer/texture';
import { ICONS, texelsOf } from './icons';
import { IMAGE, MODES, PARTS, readable, SIZE, toUv } from './part';

const root = document.querySelector<HTMLElement>('[data-figure="part"]')!;
const find = <T extends Element>(selector: string) => root.querySelector<T>(selector)!;

function start(gpu: Gpu) {
  const { device } = gpu;
  const renderer = new Renderer(device, gpu.format);
  const texture = uploadTexture(device, [texelsOf(ICONS)]);
  const samplers = new Map(
    Object.values(MODES).map((mode) => [
      mode,
      device.createSampler({ addressModeU: mode, addressModeV: mode }),
    ]),
  );
  const canvases = ['result', 'image'].map((name) =>
    find<HTMLCanvasElement>(`[data-${name}]`),
  ) as [HTMLCanvasElement, HTMLCanvasElement];
  const [result, image] = canvases.map((canvas) => configureCanvas(canvas, gpu));
  const start = PARTS['Whole image']!;
  const part = { a: { ...start.a }, b: { ...start.b } };

  function draw() {
    const mode = find<HTMLInputElement>('[name="mode"]:checked').value as GPUAddressMode;
    const look = { texture, sampler: samplers.get(mode)! };
    const [a, b] = [toUv(part.a), toUv(part.b)];
    renderer.renderImages(result!.getCurrentTexture(), SIZE, [
      {
        ...look,
        destination: { left: 20, top: 20, right: 180, bottom: 180 },
        source: {
          left: a.x * texture.width,
          top: a.y * texture.height,
          right: b.x * texture.width,
          bottom: b.y * texture.height,
        },
      },
    ]);
    // Everything around the image too, as the sampler sees it.
    const scale = texture.width / IMAGE.width;
    renderer.renderImages(image!.getCurrentTexture(), SIZE, [
      {
        ...look,
        destination: { left: 0, top: 0, right: SIZE, bottom: SIZE },
        source: {
          left: -IMAGE.left * scale,
          top: -IMAGE.top * scale,
          right: (SIZE - IMAGE.left) * scale,
          bottom: (SIZE - IMAGE.top) * scale,
        },
      },
    ]);
  }

  function update() {
    const { a, b } = part;
    root
      .querySelectorAll('[data-frame]')
      .forEach((path) => path.setAttribute('d', `M${a.x} ${a.y}H${b.x}V${b.y}H${a.x}Z`));
    for (const [id, corner, other] of [['a', a, b], ['b', b, a]] as const) {
      const { x: u, y: v } = toUv(corner);
      find(`[data-u="${id}"]`).textContent = readable(u);
      find(`[data-v="${id}"]`).textContent = readable(v);
      // Outside the frame, but never outside the picture.
      const away = (at: number, from: number, first: number) =>
        Math.min(Math.max(at + 9 * (Math.sign(at - from) || first), 6), SIZE - 6);
      const label = find(`[data-label="${id}"]`);
      label.setAttribute('x', String(away(corner.x, other.x, id === 'a' ? -1 : 1)));
      label.setAttribute('y', String(away(corner.y, other.y, id === 'a' ? -1 : 1)));
    }
    draw();
  }

  const dots = (['a', 'b'] as const).map((id) =>
    createDragPoint(find('.stage.image'), part[id], {
      size: SIZE,
      label: id === 'a' ? 'Corner A' : 'Corner B',
      describe: (point) => `u ${readable(toUv(point).x)}, v ${readable(toUv(point).y)}`,
      className: 'anchor',
      describedBy: 'part-hint',
      onMove: update,
    }),
  );
  root.querySelectorAll<HTMLButtonElement>('[data-part]').forEach((button) =>
    button.addEventListener('click', () => {
      const { a, b } = PARTS[button.dataset.part!]!;
      Object.assign(part.a, a);
      Object.assign(part.b, b);
      dots.forEach((dot) => dot.sync());
      update();
    }),
  );
  root.querySelectorAll('[name="mode"]').forEach((radio) => radio.addEventListener('change', draw));
  update();
  fitCanvases(canvases, draw);
}

void startFigure(root, start);
