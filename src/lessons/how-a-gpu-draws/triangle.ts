import type { Point } from '../../renderer/path';
import triangleWgsl from './triangle.wgsl?raw';

/** Width and height of the drawing area in logical units. Keep in step with triangle.wgsl. */
export const SIZE = 400;

export type Corners = [Point, Point, Point];

/** Draws one triangle, with no smoothing, so that each pixel is either covered or not. */
export class TriangleRenderer {
  readonly #device: GPUDevice;
  readonly #format: GPUTextureFormat;
  readonly #vertexModule: GPUShaderModule;
  readonly #corners: GPUBuffer;

  constructor(device: GPUDevice, format: GPUTextureFormat) {
    this.#device = device;
    this.#format = format;
    this.#vertexModule = device.createShaderModule({ code: triangleWgsl });
    this.#corners = device.createBuffer({
      size: 3 * 2 * Float32Array.BYTES_PER_ELEMENT,
      usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST,
    });
  }

  createPipeline(fragment: GPUShaderModule): GPURenderPipeline {
    return this.#device.createRenderPipeline({
      layout: 'auto',
      vertex: {
        module: this.#vertexModule,
        buffers: [
          {
            arrayStride: 8,
            attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x2' }],
          },
        ],
      },
      fragment: { module: fragment, targets: [{ format: this.#format }] },
    });
  }

  /** Clears `target`, then draws the triangle if there is a pipeline to draw it with. */
  render(
    target: GPUTexture,
    corners: Corners,
    pipeline?: GPURenderPipeline,
    background: GPUColor = [0, 0, 0, 0],
  ): void {
    const { queue } = this.#device;
    queue.writeBuffer(this.#corners, 0, new Float32Array(corners.flatMap(({ x, y }) => [x, y])));
    const encoder = this.#device.createCommandEncoder();
    const pass = encoder.beginRenderPass({
      colorAttachments: [
        { view: target.createView(), clearValue: background, loadOp: 'clear', storeOp: 'store' },
      ],
    });
    if (pipeline) {
      pass.setPipeline(pipeline);
      pass.setVertexBuffer(0, this.#corners);
      pass.draw(3);
    }
    pass.end();
    queue.submit([encoder.finish()]);
  }
}

/** A small hidden image whose pixels can be read back. */
export function createProbe(device: GPUDevice, format: GPUTextureFormat, pixels: number) {
  const canvas = new OffscreenCanvas(pixels, pixels);
  const context = canvas.getContext('webgpu')!;
  context.configure({ device, format, alphaMode: 'premultiplied' });
  const copy = new OffscreenCanvas(pixels, pixels).getContext('2d', { willReadFrequently: true })!;
  /** Runs `draw`, then returns four bytes for each pixel, row by row. */
  return (draw: (target: GPUTexture) => void): Uint8ClampedArray => {
    draw(context.getCurrentTexture());
    copy.clearRect(0, 0, pixels, pixels);
    copy.drawImage(canvas, 0, 0);
    return copy.getImageData(0, 0, pixels, pixels).data;
  };
}
