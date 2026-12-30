import { createDragPoint } from '../../components/drag-point';
import { configureCanvas, fitCanvases, startFigure, type Gpu } from '../../gpu/figure';
import type { Point } from '../../renderer/path';
import { COLOR_WGSL } from './program';
import { COLOR, OFFSET, STAR, STAR_CORNERS } from './star';

const root = document.querySelector<HTMLElement>('[data-figure="move"]')!;
const find = <T extends Element>(selector: string) => root.querySelector<T>(selector)!;

/** The stage's width in the units that the star is dragged in: 0.01 of clip space each. */
const SIZE = 200;
/** The byte that each field of the shader's struct starts at. */
const STARTS = { offset: 0, color: 16 };
const UNIFORM_BYTES = 32;

const round = (value: number) => Math.round(value * 100) / 100 + 0; // Adding 0 turns -0 into 0.
const readable = (value: number) => String(round(value)).replace('-', '−');

function start(gpu: Gpu) {
  const { device, format } = gpu;
  const canvas = find<HTMLCanvasElement>('canvas');
  const context = configureCanvas(canvas, gpu);

  const vertices = new Float32Array(STAR);
  const vertexBuffer = device.createBuffer({
    size: vertices.byteLength,
    usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST,
  });
  device.queue.writeBuffer(vertexBuffer, 0, vertices);

  // The same shaders as in the lesson.
  const module = device.createShaderModule({ code: COLOR_WGSL });
  const pipeline = device.createRenderPipeline({
    layout: 'auto',
    vertex: {
      module,
      buffers: [
        { arrayStride: 8, attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x2' }] },
      ],
    },
    fragment: { module, targets: [{ format }] },
  });
  const uniformBuffer = device.createBuffer({
    size: UNIFORM_BYTES,
    usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
  });
  const bindGroup = device.createBindGroup({
    layout: pipeline.getBindGroupLayout(0),
    entries: [{ binding: 0, resource: { buffer: uniformBuffer } }],
  });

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
    pass.setVertexBuffer(0, vertexBuffer);
    pass.setBindGroup(0, bindGroup);
    pass.draw(STAR_CORNERS);
    pass.end();
    device.queue.submit([encoder.finish()]);
  }

  const written = 'The vertex buffer was written once.';
  let writes = 1;
  /** Replaces one field, here and in the GPU's copy. */
  function write(field: keyof typeof STARTS, values: number[]) {
    device.queue.writeBuffer(uniformBuffer, STARTS[field], new Float32Array(values));
    writes++;
    root.querySelectorAll('.changed').forEach((cell) => cell.classList.remove('changed'));
    root.querySelectorAll(`[data-value="${field}"]`).forEach((cell, i) => {
      cell.querySelector('span')!.textContent = readable(values[i]!);
      cell.classList.add('changed');
    });
    find('[data-count]').textContent =
      `${written} The uniform buffer was written ${writes} times. The last write replaced ${values.length * 4} bytes.`;
    draw();
  }

  // Zeros fill the gap that the shader's struct has between the two.
  device.queue.writeBuffer(uniformBuffer, 0, new Float32Array([...OFFSET, 0, 0, ...COLOR]));
  find('[data-count]').textContent = `${written} So was the uniform buffer.`;

  const point: Point = {
    x: Math.round((OFFSET[0] + 1) * 100),
    y: Math.round((1 - OFFSET[1]) * 100),
  };
  const offsetAt = (p: Point) => [round(p.x / 100 - 1), round(1 - p.y / 100)];
  createDragPoint(find('.stage'), point, {
    size: SIZE,
    label: 'Star',
    describe: (p) => {
      const [x, y] = offsetAt(p);
      return `x ${readable(x!)}, y ${readable(y!)}`;
    },
    className: 'anchor',
    describedBy: 'move-hint',
    onMove: () => write('offset', offsetAt(point)),
  });

  const input = find<HTMLInputElement>('input[type="color"]');
  input.value = `#${COLOR.slice(0, 3)
    .map((v) =>
      Math.round(v * 255)
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`;
  input.addEventListener('input', () => {
    const channels = [1, 3, 5].map((at) => Number.parseInt(input.value.slice(at, at + 2), 16));
    write('color', [...channels.map((v) => round(v / 255)), 1]);
  });
  fitCanvases([canvas], draw);
}

void startFigure(root, start);
