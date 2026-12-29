import { createDragPoint } from '../../components/drag-point';
import { configureCanvas, fitCanvases, startFigure, type Gpu } from '../../gpu/figure';
import type { Point } from '../../renderer/path';
import { CORNERS } from './corners';
import { TARGET_WGSL } from './program';

const root = document.querySelector<HTMLElement>('[data-figure="buffer"]')!;
const find = <T extends Element>(selector: string) => root.querySelector<T>(selector)!;

/** The stage's width in the units that points are dragged in: 0.01 of clip space each. */
const SIZE = 200;
const BYTES = Float32Array.BYTES_PER_ELEMENT;
/** x, y, red, green and blue. */
const PER_CORNER = 5;

const round = (value: number) => Math.round(value * 100) / 100 + 0; // Adding 0 turns -0 into 0.
const readable = (value: number) => value.toFixed(2).replace(/0$/, '').replace('-', '−');
const toHex = (color: number[]) =>
  `#${color
    .map((v) =>
      Math.round(v * 255)
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`;

function start(gpu: Gpu) {
  const { device, format } = gpu;
  const canvas = find<HTMLCanvasElement>('canvas');
  const context = configureCanvas(canvas, gpu);
  const cells = [...root.querySelectorAll('[data-value]')];

  // The same buffer and pipeline as in the lesson's program.
  const vertices = new Float32Array(
    CORNERS.flatMap(({ position, color }) => [...position, ...color].map(Number)),
  );
  const buffer = device.createBuffer({
    size: vertices.byteLength,
    usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST,
  });
  const module = device.createShaderModule({ code: TARGET_WGSL });
  const pipeline = device.createRenderPipeline({
    layout: 'auto',
    vertex: {
      module,
      buffers: [
        {
          arrayStride: PER_CORNER * BYTES,
          attributes: [
            { shaderLocation: 0, offset: 0, format: 'float32x2' },
            { shaderLocation: 1, offset: 2 * BYTES, format: 'float32x3' },
          ],
        },
      ],
    },
    fragment: { module, targets: [{ format }] },
  });

  let writes = 0;
  /** Replaces some of the numbers, here and in the GPU's copy. */
  function write(first: number, values: number[]) {
    vertices.set(values, first);
    device.queue.writeBuffer(buffer, first * BYTES, new Float32Array(values));
    writes++;
    cells.forEach((cell, i) => {
      cell.textContent = readable(vertices[i]!);
      cell.classList.toggle('changed', writes > 1 && i >= first && i < first + values.length);
    });
    const what =
      writes === 1
        ? 'The buffer was written once: all 60 bytes.'
        : `The buffer was written ${writes} times. The last write replaced ${values.length * BYTES} bytes, from byte ${first * BYTES}.`;
    find('[data-count]').textContent = `1 pipeline created. ${what}`;
  }

  function draw() {
    const encoder = device.createCommandEncoder();
    const pass = encoder.beginRenderPass({
      colorAttachments: [
        {
          view: context.getCurrentTexture().createView(),
          clearValue: [1, 1, 1, 1],
          loadOp: 'clear',
          storeOp: 'store',
        },
      ],
    });
    pass.setPipeline(pipeline);
    pass.setVertexBuffer(0, buffer);
    pass.draw(3);
    pass.end();
    device.queue.submit([encoder.finish()]);
  }

  write(0, [...vertices]);
  CORNERS.forEach(({ position: [x, y], color }, i) => {
    const point: Point = {
      x: Math.round((Number(x) + 1) * 100),
      y: Math.round((1 - Number(y)) * 100),
    };
    const toClip = (p: Point) => [round(p.x / 100 - 1), round(1 - p.y / 100)] as const;
    createDragPoint(find('.stage'), point, {
      size: SIZE,
      label: `Corner ${i}`,
      describe: (p) => {
        const [clipX, clipY] = toClip(p);
        return `x ${readable(clipX)}, y ${readable(clipY)}`;
      },
      className: 'anchor',
      describedBy: 'buffer-hint',
      onMove() {
        write(i * PER_CORNER, [...toClip(point)]);
        draw();
      },
    });
    const input = find<HTMLInputElement>(`[data-color="${i}"]`);
    input.value = toHex(color.map(Number));
    input.addEventListener('input', () => {
      const channels = [1, 3, 5].map((at) => Number.parseInt(input.value.slice(at, at + 2), 16));
      write(
        i * PER_CORNER + 2,
        channels.map((v) => round(v / 255)),
      );
      draw();
    });
  });
  fitCanvases([canvas], draw);
}

void startFigure(root, start);
