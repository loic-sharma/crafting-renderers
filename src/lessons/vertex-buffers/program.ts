import { SETUP as FIRST_SETUP } from '../first-triangle/program';
import { CORNERS } from './corners';

const [DEVICE, CANVAS, MODULE] = FIRST_SETUP as [string, string, string, string];

const array = (lines: string[]) => `const vertices = new Float32Array([
${lines.map((line) => `  ${line}`).join('\n')}
]);`;

const VERTICES = array([
  '// x, y, red, green, blue',
  ...CORNERS.map(({ position, color }) => `${[...position, ...color].join(', ')},`),
]);
const STARTER_VERTICES = array([
  '// TODO 1: give each corner a red, green and blue.',
  ...CORNERS.map(
    ({ position, color, name }) => `${position.join(', ')}, // ${name}: ${color.join(', ')}`,
  ),
]);

const BUFFER = `const buffer = device.createBuffer({
  size: vertices.byteLength,
  usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST,
});
device.queue.writeBuffer(buffer, 0, vertices);`;

const POSITION_ATTRIBUTE = `{ shaderLocation: 0, offset: 0, format: "float32x2" },`;
const layout = (stride: string, attributes: string[]) => `const cornerLayout = {
${stride}
  attributes: [
${attributes.map((line) => `    ${line}`).join('\n')}
  ],
};`;
const LAYOUT = layout('  arrayStride: 20,', [
  POSITION_ATTRIBUTE,
  `{ shaderLocation: 1, offset: 8, format: "float32x3" },`,
]);
const STARTER_LAYOUT = layout(
  '  // TODO 2: a corner is longer now, and has a color.\n  arrayStride: 8,',
  [POSITION_ATTRIBUTE],
);

const PIPELINE = `const pipeline = device.createRenderPipeline({
  layout: "auto",
  vertex: { module, buffers: [cornerLayout] },
  fragment: { module, targets: [{ format }] },
});`;

const FRAME = `function drawFrame() {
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
  pass.setVertexBuffer(0, buffer);
  pass.draw(3);
  pass.end();
  device.queue.submit([encoder.finish()]);
}

drawFrame();
`;

const program = (vertices: string, cornerLayout: string) =>
  [DEVICE, CANVAS, vertices, BUFFER, cornerLayout, MODULE, PIPELINE, FRAME].join('\n\n');

/** The lesson's whole program. It expects a `canvas`, and the shaders' text in `shader`. */
export const PROGRAM = program(VERTICES, LAYOUT);
/** As the exercise starts: a buffer of positions, without colors. */
export const STARTER_PROGRAM = program(STARTER_VERTICES, STARTER_LAYOUT);

export const TARGET_WGSL = `struct Corner {
  @builtin(position) position: vec4f,
  @location(0) color: vec3f,
}

@vertex
fn vertexMain(
  @location(0) position: vec2f,
  @location(1) color: vec3f,
) -> Corner {
  return Corner(vec4f(position, 0.0, 1.0), color);
}

@fragment
fn fragmentMain(
  @location(0) color: vec3f,
) -> @location(0) vec4f {
  return vec4f(color, 1.0);
}
`;

export const STARTER_WGSL = `// TODO 3: pass each corner's color to the
// fragment shader, and return it there.
@vertex
fn vertexMain(
  @location(0) position: vec2f,
) -> @builtin(position) vec4f {
  return vec4f(position, 0.0, 1.0);
}

@fragment
fn fragmentMain() -> @location(0) vec4f {
  return vec4f(0.42, 0.27, 0.78, 1.0);
}
`;
