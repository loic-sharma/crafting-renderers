import { coverBounds, type Bounds, type FillRule, type Triangle } from './path';
import positionWgsl from './shaders/position.wgsl?raw';
import solidWgsl from './shaders/solid.wgsl?raw';
import stencilViewWgsl from './shaders/stencil-view.wgsl?raw';
import { FILL_STATES, STENCIL_REFERENCE, type FillState } from './stencil-state';

/** Red, green, blue and alpha from 0 to 1, not premultiplied. */
export type Color = [r: number, g: number, b: number, a: number];

export interface FillPipelines {
  stencil: GPURenderPipeline;
  cover: GPURenderPipeline;
}

export interface Fill {
  triangles: Triangle[];
  color: Color;
  /** A fill rule, or pipelines from `createFillPipelines`. */
  pipelines: FillRule | FillPipelines;
  /** Set to false to stop before the cover draw. */
  cover?: boolean;
}

const SAMPLE_COUNT = 4;
const DEPTH_STENCIL_FORMAT = 'depth24plus-stencil8';
const UNIFORM_SIZE = 32;
const FLOATS_PER_TRIANGLE = 6;

const VERTEX_LAYOUT: GPUVertexBufferLayout = {
  arrayStride: 8,
  attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x2' }],
};

/** Source-over for premultiplied colors. */
const SOURCE_OVER: GPUBlendState = {
  color: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' },
  alpha: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' },
};

interface DrawCall {
  pipeline: GPURenderPipeline;
  triangles: Triangle[];
  color: Color;
}

function rectTriangles({ left, top, right, bottom }: Bounds): Triangle[] {
  const [tl, tr] = [{ x: left, y: top }, { x: right, y: top }];
  const [bl, br] = [{ x: left, y: bottom }, { x: right, y: bottom }];
  return [
    [tl, bl, tr],
    [tr, bl, br],
  ];
}

/** The course's mini Impeller, as it stands in lesson 11. */
export class Renderer {
  readonly #device: GPUDevice;
  readonly #format: GPUTextureFormat;
  readonly #drawLayout: GPUBindGroupLayout;
  readonly #pipelineLayout: GPUPipelineLayout;
  readonly #positionModule: GPUShaderModule;
  readonly #solidModule: GPUShaderModule;
  readonly #fills: Record<FillRule, FillPipelines>;
  readonly #direct: GPURenderPipeline;
  readonly #stencilView: GPURenderPipeline;
  readonly #uniformStride: number;

  #attachments?: { color: GPUTexture; depthStencil: GPUTexture };
  #vertices?: GPUBuffer;
  #uniforms?: GPUBuffer;

  constructor(device: GPUDevice, format: GPUTextureFormat) {
    this.#device = device;
    this.#format = format;
    this.#uniformStride = Math.max(UNIFORM_SIZE, device.limits.minUniformBufferOffsetAlignment);
    this.#drawLayout = device.createBindGroupLayout({
      entries: [
        {
          binding: 0,
          visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT,
          buffer: { hasDynamicOffset: true, minBindingSize: UNIFORM_SIZE },
        },
      ],
    });
    this.#pipelineLayout = device.createPipelineLayout({ bindGroupLayouts: [this.#drawLayout] });
    this.#positionModule = device.createShaderModule({ code: positionWgsl });
    this.#solidModule = device.createShaderModule({ code: solidWgsl });
    this.#fills = {
      nonzero: this.createFillPipelines(FILL_STATES.nonzero),
      evenodd: this.createFillPipelines(FILL_STATES.evenodd),
    };
    this.#direct = this.#createPipeline('direct', {}, {}, this.#solidModule);

    const viewModule = device.createShaderModule({ code: stencilViewWgsl });
    this.#stencilView = device.createRenderPipeline({
      label: 'stencil view',
      layout: 'auto',
      vertex: { module: viewModule },
      fragment: { module: viewModule, targets: [{ format }] },
    });
  }

  /** Builds the two pipelines one fill needs: stencil first, then cover. */
  createFillPipelines(state: FillState, coverShader = this.#solidModule): FillPipelines {
    return {
      stencil: this.#createPipeline('stencil', state.stencilFront, state.stencilBack),
      cover: this.#createPipeline('cover', state.cover, state.cover, coverShader),
    };
  }

  /** Without a fragment shader, color writes are off. */
  #createPipeline(
    label: string,
    stencilFront: GPUStencilFaceState,
    stencilBack: GPUStencilFaceState,
    fragment?: GPUShaderModule,
  ): GPURenderPipeline {
    return this.#device.createRenderPipeline({
      label,
      layout: this.#pipelineLayout,
      vertex: { module: this.#positionModule, buffers: [VERTEX_LAYOUT] },
      fragment: {
        module: fragment ?? this.#solidModule,
        targets: [
          {
            format: this.#format,
            blend: fragment ? SOURCE_OVER : undefined,
            writeMask: fragment ? GPUColorWrite.ALL : 0,
          },
        ],
      },
      primitive: { topology: 'triangle-list', cullMode: 'none' },
      depthStencil: {
        format: DEPTH_STENCIL_FORMAT,
        depthCompare: 'always',
        depthWriteEnabled: false,
        stencilFront,
        stencilBack,
      },
      multisample: { count: SAMPLE_COUNT },
    });
  }

  /**
   * Fills paths with stencil-then-cover, in order.
   *
   * `size` is the width and height of the drawing area in logical units. If
   * `stencilView` is given, the final stencil buffer is drawn there as colors.
   */
  render(target: GPUTexture, size: number, fills: Fill[], stencilView?: GPUTexture): void {
    const calls = fills.flatMap(({ triangles, color, pipelines, cover = true }): DrawCall[] => {
      if (triangles.length === 0) return [];
      const { stencil, cover: coverPipeline } =
        typeof pipelines === 'string' ? this.#fills[pipelines] : pipelines;
      const bounds = rectTriangles(coverBounds(triangles));
      return [
        { pipeline: stencil, triangles, color },
        ...(cover ? [{ pipeline: coverPipeline, triangles: bounds, color }] : []),
      ];
    });
    this.#submit(target, size, calls, stencilView);
  }

  /** Lesson 10's fill: paints every triangle directly. Only right for convex shapes. */
  renderDirect(target: GPUTexture, size: number, fills: { triangles: Triangle[]; color: Color }[]) {
    this.#submit(
      target,
      size,
      fills.map((fill) => ({ ...fill, pipeline: this.#direct })),
    );
  }

  #submit(target: GPUTexture, size: number, calls: DrawCall[], stencilView?: GPUTexture): void {
    const { color, depthStencil } = this.#attachmentsFor(target);
    const drawGroup = this.#upload(size, calls);
    const encoder = this.#device.createCommandEncoder();

    const pass = encoder.beginRenderPass({
      colorAttachments: [
        {
          view: color.createView(),
          resolveTarget: target.createView(),
          clearValue: [0, 0, 0, 0],
          loadOp: 'clear',
          storeOp: 'discard',
        },
      ],
      depthStencilAttachment: {
        view: depthStencil.createView(),
        depthClearValue: 1,
        depthLoadOp: 'clear',
        depthStoreOp: 'discard',
        stencilClearValue: 0,
        stencilLoadOp: 'clear',
        // A renderer would discard the stencil too. We keep it to look at it.
        stencilStoreOp: stencilView ? 'store' : 'discard',
      },
    });
    pass.setStencilReference(STENCIL_REFERENCE);
    pass.setVertexBuffer(0, this.#vertices ?? null);
    let firstVertex = 0;
    calls.forEach(({ pipeline, triangles }, i) => {
      pass.setPipeline(pipeline);
      pass.setBindGroup(0, drawGroup, [i * this.#uniformStride]);
      pass.draw(triangles.length * 3, 1, firstVertex);
      firstVertex += triangles.length * 3;
    });
    pass.end();

    if (stencilView) {
      const view = encoder.beginRenderPass({
        colorAttachments: [{ view: stencilView.createView(), loadOp: 'clear', storeOp: 'store' }],
      });
      view.setPipeline(this.#stencilView);
      view.setBindGroup(
        0,
        this.#device.createBindGroup({
          layout: this.#stencilView.getBindGroupLayout(0),
          entries: [
            { binding: 0, resource: depthStencil.createView({ aspect: 'stencil-only' }) },
          ],
        }),
      );
      view.draw(3);
      view.end();
    }
    this.#device.queue.submit([encoder.finish()]);
  }

  /** Copies every draw's vertices and uniforms to the GPU before the pass starts. */
  #upload(size: number, calls: DrawCall[]): GPUBindGroup {
    const triangles = calls.flatMap((call) => call.triangles);
    const vertices = new Float32Array(triangles.length * FLOATS_PER_TRIANGLE);
    triangles.flat().forEach((p, i) => vertices.set([p.x, p.y], i * 2));
    this.#vertices = this.#grow(this.#vertices, vertices.byteLength, GPUBufferUsage.VERTEX);
    this.#device.queue.writeBuffer(this.#vertices, 0, vertices);

    const stride = this.#uniformStride / Float32Array.BYTES_PER_ELEMENT;
    const uniforms = new Float32Array(Math.max(calls.length, 1) * stride);
    calls.forEach(({ color: [r, g, b, a] }, i) => {
      uniforms.set([r * a, g * a, b * a, a, size, size], i * stride);
    });
    this.#uniforms = this.#grow(this.#uniforms, uniforms.byteLength, GPUBufferUsage.UNIFORM);
    this.#device.queue.writeBuffer(this.#uniforms, 0, uniforms);

    return this.#device.createBindGroup({
      layout: this.#drawLayout,
      entries: [{ binding: 0, resource: { buffer: this.#uniforms, size: UNIFORM_SIZE } }],
    });
  }

  #grow(buffer: GPUBuffer | undefined, bytes: number, usage: GPUBufferUsageFlags): GPUBuffer {
    if (buffer && buffer.size >= bytes) return buffer;
    buffer?.destroy();
    return this.#device.createBuffer({
      size: Math.max(bytes, 256),
      usage: usage | GPUBufferUsage.COPY_DST,
    });
  }

  #attachmentsFor({ width, height }: GPUTexture) {
    const current = this.#attachments;
    if (current?.color.width === width && current.color.height === height) return current;
    current?.color.destroy();
    current?.depthStencil.destroy();
    const create = (format: GPUTextureFormat, usage: GPUTextureUsageFlags) =>
      this.#device.createTexture({
        size: [width, height],
        sampleCount: SAMPLE_COUNT,
        format,
        usage: usage | GPUTextureUsage.RENDER_ATTACHMENT,
      });
    return (this.#attachments = {
      color: create(this.#format, 0),
      depthStencil: create(DEPTH_STENCIL_FORMAT, GPUTextureUsage.TEXTURE_BINDING),
    });
  }
}
