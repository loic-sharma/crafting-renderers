import { added, old, type Lines } from '../../components/program-lines';
import {
  CANVAS,
  DEVICE,
  FRAME_END,
  FRAME_START,
  GREEN,
  list,
  MODULE,
  PIPELINE,
  PURPLE,
  SET_GROUP,
  uniform,
  verticesOf,
} from '../uniforms/program';

/** A rectangle, 100 pixels wide and 50 high, with its top left corner at (0, 0). */
const VERTICES = verticesOf(['0, 0', '100, 0', '0, 50', '0, 50', '100, 0', '100, 50']);

const matrixFunction = (signature: string, columns: string[], before = '') => `function ${signature} {
${before}  return [
${columns.map((column) => `    ${column},`).join('\n')}
  ];
}`;

const PIXELS_TO_CLIP = matrixFunction('pixelsToClip(width, height)', [
  '2 / width, 0, 0, 0',
  '0, -2 / height, 0, 0',
  '0, 0, 1, 0',
  '-1, 1, 0, 1',
]);
const UNFINISHED_PIXELS_TO_CLIP = `// TODO 2: put (0, 0) at the top left, and make y point down.
${matrixFunction('pixelsToClip(width, height)', [
  '2 / width, 0, 0, 0',
  '0, 2 / height, 0, 0',
  '0, 0, 1, 0',
  '0, 0, 0, 1',
])}`;
const TRANSLATE = matrixFunction('translate(x, y)', [
  '1, 0, 0, 0',
  '0, 1, 0, 0',
  '0, 0, 1, 0',
  'x, y, 0, 1',
]);
const ROTATE = matrixFunction(
  'rotate(angle)',
  ['c, s, 0, 0', '-s, c, 0, 0', '0, 0, 1, 0', '0, 0, 0, 1'],
  '  const c = Math.cos(angle);\n  const s = Math.sin(angle);\n',
);
const MULTIPLY = `function multiply(a, b) {
  const result = [];
  for (let column = 0; column < 4; column++) {
    for (let row = 0; row < 4; row++) {
      let sum = 0;
      for (let i = 0; i < 4; i++) {
        sum += a[i * 4 + row] * b[column * 4 + i];
      }
      result.push(sum);
    }
  }
  return result;
}`;
/** The functions that the reader's program can call. The text shows each of them. */
export const FUNCTIONS = [PIXELS_TO_CLIP, TRANSLATE, ROTATE, MULTIPLY];

const DRAW = '  pass.draw(6);';
const UNIFORMS = list('uniforms', ['...transform,', `${PURPLE}, // color`]);
const FIRST_UNIFORM = uniform('uniforms', 'uniformBuffer', 'bindGroup');

/** The program halfway through the lesson: a rectangle in logical pixels, not moved yet. */
export const PROGRAM_SO_FAR: Lines[] = [
  old(`${DEVICE}\n\n${CANVAS}`),
  // The blank line starts this part, because a <pre> doesn't show one at its end.
  added(`\n${VERTICES.slice(0, VERTICES.indexOf(']);') + 3)}`),
  old(`${VERTICES.slice(VERTICES.indexOf(']);') + 4)}\n\n${MODULE}\n\n${PIPELINE}`),
  added(`\n${PIXELS_TO_CLIP}\n\nconst transform = pixelsToClip(200, 200);`),
  old('const uniforms = new Float32Array(['),
  added('  ...transform,'),
  old(`  ${PURPLE}, // color\n]);\n${FIRST_UNIFORM}\n\n${FRAME_START}\n${SET_GROUP}`),
  added(DRAW),
  old(FRAME_END),
];

const [FIELD, POSITION] = [
  '  transform: mat4x4f,',
  '  return draw.transform * vec4f(position, 0.0, 1.0);',
];
export const SHADERS_SO_FAR: Lines[] = [
  old('struct Draw {'),
  added(FIELD),
  old(`  color: vec4f,
}

@group(0) @binding(0) var<uniform> draw: Draw;

@vertex
fn vertexMain(
  @location(0) position: vec2f,
) -> @builtin(position) vec4f {`),
  added(POSITION),
  old(`}

@fragment
fn fragmentMain() -> @location(0) vec4f {
  return draw.color;
}`),
];

export const TARGET_WGSL = `${SHADERS_SO_FAR.map(({ code }) => code).join('\n')}\n`;
export const STARTER_WGSL = TARGET_WGSL.replace(
  POSITION,
  '  // TODO 1: use draw.transform.\n  return vec4f(position, 0.0, 1.0);',
);

const program = (functions: string[], place: string, rest: string[] = [], draws: string[] = []) =>
  `${[
    DEVICE,
    CANVAS,
    VERTICES,
    MODULE,
    PIPELINE,
    ...functions,
    place,
    `const transform = multiply(pixelsToClip(200, 200), place);\n${UNIFORMS}`,
    FIRST_UNIFORM,
    ...rest,
    [FRAME_START, SET_GROUP, DRAW, ...draws, FRAME_END].join('\n'),
  ].join('\n\n')}\n`;

const MOVED = 'let place = translate(20, 50);';
export const STARTER_PROGRAM = program(
  [UNFINISHED_PIXELS_TO_CLIP, TRANSLATE, ROTATE, MULTIPLY],
  `// TODO 3: turn it by 30 degrees around its center.\n${MOVED}`,
);

/** The three lines that turn the rectangle around its center. */
export const TURN = `place = multiply(place, translate(50, 25));
place = multiply(place, rotate(Math.PI / 6));
place = multiply(place, translate(-50, -25));`;

/** The exercise's solution. */
export const PROGRAM = program(FUNCTIONS, `${MOVED}\n${TURN}`);

/** The first "go further" task: a second rectangle that moves with the first. */
export const CHILD = `let childPlace = multiply(place, translate(10, 10));
childPlace = multiply(childPlace, scale(0.3, 0.6));

const transform2 = multiply(pixelsToClip(200, 200), childPlace);
${list('uniforms2', ['...transform2,', `${GREEN}, // color`])}
${uniform('uniforms2', 'uniformBuffer2', 'bindGroup2')}`;
export const DRAW_CHILD = `  pass.setBindGroup(0, bindGroup2);\n${DRAW}`;
export const PROGRAM_WITH_CHILD = program(
  [
    ...FUNCTIONS,
    matrixFunction('scale(x, y)', ['x, 0, 0, 0', '0, y, 0, 0', '0, 0, 1, 0', '0, 0, 0, 1']),
  ],
  `${MOVED}\n${TURN}`,
  [CHILD],
  [DRAW_CHILD],
);
