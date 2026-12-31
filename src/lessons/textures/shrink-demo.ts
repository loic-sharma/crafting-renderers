import { configureCanvas, startFigure, type Gpu } from '../../gpu/figure';
import { Renderer } from '../../renderer/renderer';
import { mipLevels, uploadTexture } from '../../renderer/texture';
import { house } from './house';
import { describe, PIXELS } from './shrink';

const root = document.querySelector<HTMLElement>('[data-figure="shrink"]')!;
const find = <T extends Element>(selector: string) => root.querySelector<T>(selector)!;

function start(gpu: Gpu) {
  const { device } = gpu;
  const renderer = new Renderer(device, gpu.format);
  const levels = mipLevels(house());
  levels.forEach(({ width, height, data }, i) =>
    find<HTMLCanvasElement>(`[data-level="${i}"] canvas`)
      .getContext('2d')!
      .putImageData(new ImageData(new Uint8ClampedArray(data), width, height), 0, 0),
  );
  const [plain, mipmapped] = [
    uploadTexture(device, levels.slice(0, 1)),
    uploadTexture(device, levels),
  ];
  const linear: GPUSamplerDescriptor = { magFilter: 'linear', minFilter: 'linear' };
  const views = [
    { id: 'nearest', texture: plain, sampler: device.createSampler() },
    { id: 'linear', texture: plain, sampler: device.createSampler(linear) },
    {
      id: 'mipmaps',
      texture: mipmapped,
      sampler: device.createSampler({ ...linear, mipmapFilter: 'linear' }),
    },
  ].map((view) => ({
    ...view,
    context: configureCanvas(find<HTMLCanvasElement>(`[data-sampler="${view.id}"]`), gpu),
  }));
  const slider = find<HTMLInputElement>('input');

  function update() {
    const width = slider.valueAsNumber;
    const { used, text } = describe(width);
    find('[data-size]').textContent = String(width);
    find('[data-status]').textContent = text;
    slider.setAttribute('aria-valuetext', `${width} pixels`);
    root
      .querySelectorAll<HTMLElement>('[data-level]')
      .forEach((item) => item.classList.toggle('used', used.includes(Number(item.dataset.level))));
    // Always on whole pixels, so that only the shrinking makes a difference.
    const left = Math.floor((PIXELS - width) / 2);
    const destination = { left, top: left, right: left + width, bottom: left + width };
    for (const { context, texture, sampler } of views) {
      renderer.renderImages(context.getCurrentTexture(), PIXELS, [{ texture, sampler, destination }]);
    }
  }
  slider.addEventListener('input', update);
  update();
}

void startFigure(root, start);
