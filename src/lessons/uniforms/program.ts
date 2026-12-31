import { added, old, type Lines } from '../../components/program-lines';
import { SETUP } from '../first-triangle/program';

export const [DEVICE, CANVAS, MODULE] = SETUP as [string, string, string, string];
export const PURPLE = '0.42, 0.27, 0.78, 1.0';
export const GREEN = '0.1, 0.6, 0.4, 1.0';

/** A list of corners, copied into a vertex buffer, and the layout that describes it. */
export const verticesOf = (corners: string[]) => `const vertices = new Float32Array([
  // x, y
${corners.map((corner) => `  ${corner},`).join('\n')}
]);
const vertexBuffer = device.createBuffer({
  size: vertices.byteLength,
  usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST,
});
device.queue.writeBuffer(vertexBuffer, 0, vertices);

const cornerLayout = {
  arrayStride: 8,
  attributes: [
    { shaderLocation: 0, offset: 0, format: "float32x2" },
  ],
};`;
const VERTICES = verticesOf(['0.0, 0.4', '-0.4, -0.4', '0.4, -0.4']);

export const PIPELINE = `const pipeline = device.createRenderPipeline({
  layout: "auto",
  vertex: { module, buffers: [cornerLayout] },
  fragment: { module, targets: [{ format }] },
});`;

export const list = (name: string, lines: string[]) => `const ${name} = new Float32Array([
${lines.map((line) => `  ${line}`).join('\n')}
]);`;

/** Copies the numbers in `values` into a uniform buffer, and connects it to the pipeline. */
export const uniform = (values: string, buffer: string, group: string) => `const ${buffer} = device.createBuffer({
  size: ${values}.byteLength,
  usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
});
device.queue.writeBuffer(${buffer}, 0, ${values});

const ${group} = device.createBindGroup({
  layout: pipeline.getBindGroupLayout(0),
  entries: [
    { binding: 0, resource: { buffer: ${buffer} } },
  ],
});`;

export const FRAME_START = `function drawFrame() {
  const encoder = device.createCommandEncoder();
  const pass = encoder.beginRenderPass({
    colorAttachments: [{
      view: context.getCurrentTexture().createView(),
      clearValue: [0.93, 0.94, 0.96, 1],
      loadOp: "clear",
      storeOp: "store",
    }],
  });
  pass.setPipeline(pipeline);
  pass.setVertexBuffer(0, vertexBuffer);`;
export const SET_GROUP = '  pass.setBindGroup(0, bindGroup);';
const DRAW = '  pass.draw(3);';
export const FRAME_END = `  pass.end();
  device.queue.submit([encoder.finish()]);
}

drawFrame();`;

const OFFSET = list('uniforms', ['0.3, 0.2, // offset']);

/** The program halfway through the lesson: one uniform, the offset. */
export const PROGRAM_SO_FAR: Lines[] = [
  old([DEVICE, CANVAS, VERTICES, MODULE, PIPELINE].join('\n\n')),
  // The blank line starts this part, because a <pre> doesn't show one at its end.
  added(`\n${OFFSET}\n\n${uniform('uniforms', 'uniformBuffer', 'bindGroup')}`),
  old(`\n${FRAME_START}`),
  added(SET_GROUP),
  old(`${DRAW}\n${FRAME_END}`),
];

/** The shaders halfway through the lesson. */
export const SHADERS_SO_FAR: Lines[] = [
  added('@group(0) @binding(0) var<uniform> offset: vec2f;'),
  old(`
@vertex
fn vertexMain(
  @location(0) position: vec2f,
) -> @builtin(position) vec4f {`),
  added('  return vec4f(position + offset, 0.0, 1.0);'),
  old(`}

@fragment
fn fragmentMain() -> @location(0) vec4f {
  return vec4f(${PURPLE});
}`),
];

/** A program that draws the triangle once for each group of uniforms. */
const program = (setup: string[], draws: string[]) =>
  `${[
    DEVICE,
    CANVAS,
    VERTICES,
    MODULE,
    PIPELINE,
    ...setup,
    [FRAME_START, ...draws, FRAME_END].join('\n'),
  ].join('\n\n')}\n`;

/** The lesson's own program at its end, with an offset and a color. The exercise starts here. */
export const STARTER_PROGRAM = program(
  [
    `// TODO 1: make the triangle 1.5 times as large.
${list('uniforms', ['-0.3, 0.3, // offset', '0, 0, // padding', `${PURPLE}, // color`])}`,
    uniform('uniforms', 'uniformBuffer', 'bindGroup'),
    `// TODO 2: a second triangle, with these numbers.
// offset: 0.3, -0.4
// scale: 0.75
// color: ${GREEN}`,
  ],
  [SET_GROUP, DRAW, '  // TODO 2: draw the second one.'],
);

const wgsl = (fields: string[], position: string, note = '') => `${note}struct Draw {
${fields.map((field) => `  ${field},`).join('\n')}
}

@group(0) @binding(0) var<uniform> draw: Draw;

@vertex
fn vertexMain(
  @location(0) position: vec2f,
) -> @builtin(position) vec4f {
  return vec4f(${position}, 0.0, 1.0);
}

@fragment
fn fragmentMain() -> @location(0) vec4f {
  return draw.color;
}
`;

export const COLOR_WGSL = wgsl(['offset: vec2f', 'color: vec4f'], 'position + draw.offset');
export const STARTER_WGSL = wgsl(
  ['offset: vec2f', 'color: vec4f'],
  'position + draw.offset',
  '// TODO 1: add a scale, and use it.\n',
);
export const TARGET_WGSL = wgsl(
  ['offset: vec2f', 'scale: f32', 'color: vec4f'],
  'position * draw.scale + draw.offset',
);

/** The exercise's solution. */
export const PROGRAM = program(
  [
    list('uniforms', [
      '-0.3, 0.3, // offset',
      '1.5, // scale',
      '0, // padding',
      `${PURPLE}, // color`,
    ]),
    uniform('uniforms', 'uniformBuffer', 'bindGroup'),
    list('uniforms2', [
      '0.3, -0.4, // offset',
      '0.75, // scale',
      '0, // padding',
      `${GREEN}, // color`,
    ]),
    uniform('uniforms2', 'uniformBuffer2', 'bindGroup2'),
  ],
  [SET_GROUP, DRAW, '  pass.setBindGroup(0, bindGroup2);', DRAW],
);

