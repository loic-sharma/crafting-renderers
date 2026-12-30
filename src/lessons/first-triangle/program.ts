export const BACKGROUNDS: Record<'gray' | 'yellow', number[]> = {
  gray: [0.93, 0.94, 0.96, 1],
  yellow: [1, 0.93, 0.75, 1],
};

/** The program in pieces. The demo runs one at a time. */
export const SETUP: string[] = [
  `const adapter = await navigator.gpu.requestAdapter();
const device = await adapter.requestDevice();`,
  `const context = canvas.getContext("webgpu");
const format = navigator.gpu.getPreferredCanvasFormat();
context.configure({ device, format });`,
  `const module = device.createShaderModule({ code: shader });`,
  `const pipeline = device.createRenderPipeline({
  layout: "auto",
  vertex: { module },
  fragment: { module, targets: [{ format }] },
});`,
];

const CHOOSE_AND_DRAW = `  pass.setPipeline(pipeline);
  pass.draw(3);`;
const SUBMIT = `  device.queue.submit([encoder.finish()]);`;

export const FRAME: string[] = [
  `  const encoder = device.createCommandEncoder();
  const pass = encoder.beginRenderPass({
    colorAttachments: [{
      view: context.getCurrentTexture().createView(),
      clearValue: background,
      loadOp: "clear",
      storeOp: "store",
    }],
  });`,
  `${CHOOSE_AND_DRAW}\n  pass.end();`,
  SUBMIT,
];

export const callFrame = (background: 'gray' | 'yellow') =>
  `drawFrame([${BACKGROUNDS[background].join(', ')}]);`;

const join = (parts: string[]) => parts.join('\n\n');

/** The whole program. It expects a `canvas`, and the shaders' text in `shader`. */
export const PROGRAM = `// Set up, once.
${join(SETUP)}

// Draw, once per frame.
function drawFrame(background) {
${join(FRAME)}
}

${callFrame('gray')}
`;

/** The program as the exercise starts: it runs, but submits nothing. */
export const STARTER_PROGRAM = PROGRAM.replace(
  CHOOSE_AND_DRAW,
  '  // TODO: set the pipeline, then draw 3 corners.',
).replace(SUBMIT, '  // TODO: finish the command list and submit it.');

/** Both shaders. Each corner is an x and a y in clip space, written as WGSL numbers. */
export const triangleWgsl = (corners: [string, string][], note = '') => `@vertex
fn vertexMain(
  @builtin(vertex_index) index: u32,
) -> @builtin(position) vec4f {
${note}  var corners = array(
${corners.map(([x, y]) => `    vec2f(${x}, ${y}),`).join('\n')}
  );
  return vec4f(corners[index], 0.0, 1.0);
}

@fragment
fn fragmentMain() -> @location(0) vec4f {
  return vec4f(0.42, 0.27, 0.78, 1.0);
}
`;

const FIRST_CORNERS: [string, string][] = [
  ['0.0', '0.5'],
  ['-0.5', '-0.5'],
  ['0.5', '-0.5'],
];

export const FIRST_WGSL = triangleWgsl(FIRST_CORNERS);
export const STARTER_WGSL = triangleWgsl(
  FIRST_CORNERS,
  '  // TODO: move the corners to match the target.\n',
);
export const TARGET_WGSL = triangleWgsl([
  ['-1.0', '-1.0'],
  ['1.0', '-1.0'],
  ['-1.0', '1.0'],
]);
