import { added, joinLines, old, type Lines } from '../../components/program-lines';
import { FUNCTIONS } from '../coordinates/program';
import {
  CANVAS,
  DEVICE,
  FRAME_END,
  FRAME_START,
  MODULE,
  PIPELINE,
  SET_GROUP,
} from '../uniforms/program';
import { COLORS, ICONS } from './icons';

const [PIXELS_TO_CLIP] = FUNCTIONS as [string, ...string[]];

/** The rectangle's six corners, each with a place in the image. */
const cornersOf = (bottom: number, left: string) =>
  [
    [20, 20, `${left}, 0.0`],
    [180, 20, '1.0, 0.0'],
    [20, bottom, `${left}, 1.0`],
    [20, bottom, `${left}, 1.0`],
    [180, 20, '1.0, 0.0'],
    [180, bottom, '1.0, 1.0'],
  ]
    .map(([x, y, uv]) => `  ${x}, ${y}, ${uv},`)
    .join('\n');
const CORNERS = `  // x, y, u, v\n${cornersOf(100, '0.0')}`;

const TEXELS = `// Two icons, side by side. Each letter is one texel.
const icons = [
${ICONS.map((row) => `  "${row}",`).join('\n')}
];
const colors = {
${Object.entries(COLORS)
  .map(([letter, color]) => `  ${letter}: [${color.join(', ')}],`)
  .join('\n')}
};
const texels = new Uint8Array(
  [...icons.join("")].flatMap((letter) => colors[letter])
);`;
const TEXTURE = `const texture = device.createTexture({
  size: [16, 8],
  format: "rgba8unorm",
  usage:
    GPUTextureUsage.TEXTURE_BINDING |
    GPUTextureUsage.COPY_DST,
});
device.queue.writeTexture(
  { texture },
  texels,
  { bytesPerRow: 16 * 4 },
  [16, 8]
);`;
const SAMPLER = 'const sampler = device.createSampler();';
const SMOOTH_SAMPLER = `const sampler = device.createSampler({
  magFilter: "linear",
});`;

/** The program halfway through the lesson: the whole image, on one rectangle. */
export const PROGRAM_SO_FAR: Lines[] = [
  old(`${DEVICE}\n\n${CANVAS}\n\nconst vertices = new Float32Array([`),
  added(CORNERS),
  old(`]);
const vertexBuffer = device.createBuffer({
  size: vertices.byteLength,
  usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST,
});
device.queue.writeBuffer(vertexBuffer, 0, vertices);

const cornerLayout = {`),
  added('  arrayStride: 16,'),
  old(`  attributes: [
    { shaderLocation: 0, offset: 0, format: "float32x2" },`),
  added('    { shaderLocation: 1, offset: 8, format: "float32x2" },'),
  // A blank line ends up at the start of the next part, because a <pre> doesn't show one at its end.
  old(`  ],
};

${MODULE}

${PIPELINE}`),
  added(`\n${TEXELS}\n\n${TEXTURE}\n\n${SAMPLER}`),
  old(`\n${PIXELS_TO_CLIP}\n`),
  added('const uniforms = new Float32Array(pixelsToClip(200, 200));'),
  old(`const uniformBuffer = device.createBuffer({
  size: uniforms.byteLength,
  usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
});
device.queue.writeBuffer(uniformBuffer, 0, uniforms);

const bindGroup = device.createBindGroup({
  layout: pipeline.getBindGroupLayout(0),
  entries: [
    { binding: 0, resource: { buffer: uniformBuffer } },`),
  added(`    { binding: 1, resource: sampler },
    { binding: 2, resource: texture.createView() },`),
  old(`  ],
});

${FRAME_START}
${SET_GROUP}
  pass.draw(6);
${FRAME_END}`),
];

const LOOKUP = '  return textureSample(image, imageSampler, uv);';
export const SHADERS_SO_FAR: Lines[] = [
  added(`@group(0) @binding(0) var<uniform> transform: mat4x4f;
@group(0) @binding(1) var imageSampler: sampler;
@group(0) @binding(2) var image: texture_2d<f32>;

struct Corner {
  @builtin(position) position: vec4f,
  @location(0) uv: vec2f,
}`),
  old(`
@vertex
fn vertexMain(
  @location(0) position: vec2f,`),
  added(`  @location(1) uv: vec2f,
) -> Corner {
  return Corner(transform * vec4f(position, 0.0, 1.0), uv);`),
  old(`}

@fragment`),
  added(`fn fragmentMain(
  @location(0) uv: vec2f,
) -> @location(0) vec4f {
${LOOKUP}`),
  old('}'),
];

const WHOLE_IMAGE = `${joinLines(PROGRAM_SO_FAR)}\n`;
const replace = (source: string, from: string, to: string) => {
  if (!source.includes(from)) throw new Error(`The program has no "${from}".`);
  return source.replace(from, to);
};

/** The exercise's solution. */
export const PROGRAM = replace(WHOLE_IMAGE, cornersOf(100, '0.0'), cornersOf(180, '0.5'));
export const TARGET_WGSL = `${joinLines(SHADERS_SO_FAR)}\n`;

export const STARTER_PROGRAM = replace(
  replace(
    WHOLE_IMAGE,
    'const vertices',
    '// TODO 2: show only the heart, 160 pixels wide and high.\nconst vertices',
  ),
  SAMPLER,
  `// TODO 3: make the texels crisp.\n${SMOOTH_SAMPLER}`,
);
/** Every pixel looks up the same yellow texel. */
export const STARTER_WGSL = replace(
  TARGET_WGSL,
  LOOKUP,
  `  // TODO 1: look up each pixel's own place in the image.
  return textureSample(image, imageSampler, vec2f(0.1, 0.1));`,
);
