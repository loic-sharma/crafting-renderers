import { IDENTITY, multiply, pixelsToClip, type Matrix } from './matrix';
import { coverBounds, type Bounds, type FillRule, type Point, type Triangle } from './path';
import positionWgsl from './shaders/position.wgsl?raw';
import solidWgsl from './shaders/solid.wgsl?raw';
import stencilViewWgsl from './shaders/stencil-view.wgsl?raw';
import textureWgsl from './shaders/texture.wgsl?raw';
import vertexColorWgsl from './shaders/vertex-color.wgsl?raw';
import { FILL_STATES, STENCIL_REFERENCE, type FillState } from './stencil-state';

/** Red, green, blue and alpha from 0 to 1, not premultiplied. */
export type Color = [r: number, g: number, b: number, a: number];

/** A triangle's corner with a color of its own. */
export interface ColoredPoint extends Point {
  color: Color;
}

export interface FillPipelines {
  stencil: GPURenderPipeline;
  cover: GPURenderPipeline;
}

export interface Fill {
  triangles: Triangle[];
  color: Color;
  /** Where the triangles go, in logical units. By default they stay where they are. */
  transform?: Matrix;
  /** A fill rule, or pipelines from `createFillPipelines`. */
  pipelines: FillRule | FillPipelines;
  /** Set to false to stop before the cover draw. */
  cover?: boolean;
}

export interface ImageDraw {
  /** Premultiplied, like every color in this renderer. */
  texture: GPUTexture;
  sampler: GPUSampler;
  /** The rectangle to fill, in logical units. */
  destination: Bounds;
  /** The part of the image to show, in texels. All of it by default. */
  source?: Bounds;
  transform?: Matrix;
}

const SAMPLE_COUNT = 4;
const DEPTH_STENCIL_FORMAT = 'depth24plus-stencil8';
const UNIFORM_SIZE = 80;

const POSITION_LAYOUT: GPUVertexBufferLayout = {
  arrayStride: 8,
  attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x2' }],
};
const POSITION_AND_COLOR_LAYOUT: GPUVertexBufferLayout = {
  arrayStride: 24,
  attributes: [
    { shaderLocation: 0, offset: 0, format: 'float32x2' },
    { shaderLocation: 1, offset: 8, format: 'float32x4' },
  ],
};

const POSITION_AND_UV_LAYOUT: GPUVertexBufferLayout = {
  arrayStride: 16,
  attributes: [
    { shaderLocation: 0, offset: 0, format: 'float32x2' },
    { shaderLocation: 1, offset: 8, format: 'float32x2' },
  ],
};

/** Source-over for premultiplied colors. */
const SOURCE_OVER: GPUBlendState = {
  color: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' },
  alpha: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' },
};

interface DrawCall {
  pipeline: GPURenderPipeline;
  /** Every corner's numbers, in the order that the pipeline's vertex layout describes. */
  vertices: number[];
  /** How many corners there are. */
  count: number;
  /** The image and sampler, for a pipeline that needs them. */
  image?: GPUBindGroup;
  /** One color for the whole draw. Unused when the corners or an image have their own. */
  color: Color;
  /** From the vertices' coordinates to logical units. */
  transform: Matrix;
}

const premultiply = ([r, g, b, a]: Color): Color => [r * a, g * a, b * a, a];

/** The corners of some triangles, as positions only. */
function positionsOf(triangles: Triangle[]): Pick<DrawCall, 'vertices' | 'count'> {
  return {
    vertices: triangles.flatMap((triangle) => triangle.flatMap(({ x, y }) => [x, y])),
    count: triangles.length * 3,
  };
}

function rectTriangles({ left, top, right, bottom }: Bounds): Triangle[] {
  const [tl, tr] = [{ x: left, y: top }, { x: right, y: top }];
  const [bl, br] = [{ x: left, y: bottom }, { x: right, y: bottom }];
  return [
    [tl, bl, tr],
    [tr, bl, br],
  ];
}

/** The course's mini Impeller, as it stands in lesson 12. */
export class Renderer {
  readonly #device: GPUDevice;
  readonly #format: GPUTextureFormat;
  readonly #drawLayout: GPUBindGroupLayout;
  readonly #pipelineLayout: GPUPipelineLayout;
  readonly #positionModule: GPUShaderModule;
  readonly #solidModule: GPUShaderModule;
  readonly #fills: Record<FillRule, FillPipelines>;
  readonly #direct: GPURenderPipeline;
  readonly #vertexColor: GPURenderPipeline;
  readonly #imageLayout: GPUBindGroupLayout;
  readonly #image: GPURenderPipeline;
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
    const vertexColorModule = device.createShaderModule({ code: vertexColorWgsl });
    this.#vertexColor = this.#createPipeline('vertex color', {}, {}, vertexColorModule, {
      module: vertexColorModule,
      buffers: [POSITION_AND_COLOR_LAYOUT],
    });

    this.#imageLayout = device.createBindGroupLayout({
      entries: [
        { binding: 0, visibility: GPUShaderStage.FRAGMENT, sampler: {} },
        { binding: 1, visibility: GPUShaderStage.FRAGMENT, texture: {} },
      ],
    });
    const textureModule = device.createShaderModule({ code: textureWgsl });
    this.#image = this.#createPipeline(
      'image',
      {},
      {},
      textureModule,
      { module: textureModule, buffers: [POSITION_AND_UV_LAYOUT] },
      device.createPipelineLayout({ bindGroupLayouts: [this.#drawLayout, this.#imageLayout] }),
    );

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
    vertex: GPUVertexState = { module: this.#positionModule, buffers: [POSITION_LAYOUT] },
    layout = this.#pipelineLayout,
  ): GPURenderPipeline {
    return this.#device.createRenderPipeline({
      label,
      layout,
      vertex,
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
    const calls = fills.flatMap((fill): DrawCall[] => {
      const { triangles, color, transform = IDENTITY, pipelines, cover = true } = fill;
      if (triangles.length === 0) return [];
      const { stencil, cover: coverPipeline } =
        typeof pipelines === 'string' ? this.#fills[pipelines] : pipelines;
      const bounds = rectTriangles(coverBounds(triangles));
      return [
        { pipeline: stencil, ...positionsOf(triangles), color, transform },
        ...(cover ? [{ pipeline: coverPipeline, ...positionsOf(bounds), color, transform }] : []),
      ];
    });
    this.#submit(target, size, calls, stencilView);
  }

  /** Lesson 11's fill: paints every triangle directly. Only right for convex shapes. */
  renderDirect(
    target: GPUTexture,
    size: number,
    fills: Pick<Fill, 'triangles' | 'color' | 'transform'>[],
  ): void {
    this.#submit(
      target,
      size,
      fills.map(({ triangles, color, transform = IDENTITY }) => ({
        pipeline: this.#direct,
        ...positionsOf(triangles),
        color,
        transform,
      })),
    );
  }

  /**
   * Lesson 3's draw: every three corners make a triangle, and their colors mix in
   * between. Flutter's `Canvas.drawVertices` does the same.
   */
  renderVertices(target: GPUTexture, size: number, corners: ColoredPoint[]): void {
    this.#submit(target, size, [
      {
        pipeline: this.#vertexColor,
        vertices: corners.flatMap(({ x, y, color }) => [x, y, ...premultiply(color)]),
        count: corners.length,
        color: [0, 0, 0, 0],
        transform: IDENTITY,
      },
    ]);
  }

  /** Lesson 6's draw: rectangles filled with images. Flutter's `Canvas.drawImageRect` does the same. */
  renderImages(target: GPUTexture, size: number, images: ImageDraw[]): void {
    const calls = images.map((draw): DrawCall => {
      const { texture, sampler, destination, transform = IDENTITY } = draw;
      const { width, height } = texture;
      const { source = { left: 0, top: 0, right: width, bottom: height } } = draw;
      const positions = rectTriangles(destination).flat();
      const texels = rectTriangles(source).flat();
      return {
        pipeline: this.#image,
        vertices: positions.flatMap(({ x, y }, i) => [
          ...[x, y],
          ...[texels[i]!.x / width, texels[i]!.y / height],
        ]),
        count: positions.length,
        image: this.#device.createBindGroup({
          layout: this.#imageLayout,
          entries: [
            { binding: 0, resource: sampler },
            { binding: 1, resource: texture.createView() },
          ],
        }),
        color: [0, 0, 0, 0],
        transform,
      };
    });
    this.#submit(target, size, calls);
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
    let offset = 0;
    calls.forEach(({ pipeline, vertices, count, image }, i) => {
      pass.setPipeline(pipeline);
      pass.setBindGroup(0, drawGroup, [i * this.#uniformStride]);
      if (image) pass.setBindGroup(1, image);
      // One buffer holds every draw's corners, one draw after another.
      pass.setVertexBuffer(0, this.#vertices, offset);
      pass.draw(count);
      offset += vertices.length * Float32Array.BYTES_PER_ELEMENT;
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
    const vertices = new Float32Array(calls.flatMap((call) => call.vertices));
    this.#vertices = this.#grow(this.#vertices, vertices.byteLength, GPUBufferUsage.VERTEX);
    this.#device.queue.writeBuffer(this.#vertices, 0, vertices);

    const stride = this.#uniformStride / Float32Array.BYTES_PER_ELEMENT;
    const uniforms = new Float32Array(Math.max(calls.length, 1) * stride);
    const toClip = pixelsToClip(size, size);
    calls.forEach(({ color, transform }, i) => {
      uniforms.set([...multiply(toClip, transform), ...premultiply(color)], i * stride);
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
