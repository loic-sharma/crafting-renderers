import { compileShader, createExercise, validated } from '../../editor/exercise';
import { configureCanvas, startFigure, type Gpu } from '../../gpu/figure';
import { hintFor, PIXELS, STARTER_WGSL, TARGET_WGSL } from './starter';
import { createProbe, TriangleRenderer, type Corners } from './triangle';

const root = document.querySelector<HTMLElement>('[data-figure="exercise"]')!;
const find = <T extends Element>(selector: string) => root.querySelector<T>(selector)!;

const CORNERS: Corners = [
  { x: 200, y: 25 },
  { x: 10, y: 375 },
  { x: 390, y: 375 },
];

function start(gpu: Gpu) {
  const { device, format } = gpu;
  const renderer = new TriangleRenderer(device, format);
  const outputContext = configureCanvas(find<HTMLCanvasElement>('[data-output]'), gpu);
  const targetContext = configureCanvas(find<HTMLCanvasElement>('[data-target]'), gpu);
  const probe = createProbe(device, format, PIXELS);
  const pixelsOf = (pipeline: GPURenderPipeline) =>
    probe((texture) => renderer.render(texture, CORNERS, pipeline));

  const target = renderer.createPipeline(device.createShaderModule({ code: TARGET_WGSL }));
  renderer.render(targetContext.getCurrentTexture(), CORNERS, target);
  const wanted = pixelsOf(target);

  let solved = false;
  createExercise(root, {
    editors: { wgsl: { name: 'Fragment shader', source: STARTER_WGSL } },
    onRestart: () => (solved = false),
    async run({ wgsl }, isLatest) {
      const shader = await compileShader(device, 'wgsl', wgsl);
      const pipeline = await validated(device, 'wgsl', () => renderer.createPipeline(shader));
      if (!isLatest()) return;
      await validated(device, 'wgsl', () =>
        renderer.render(outputContext.getCurrentTexture(), CORNERS, pipeline),
      );
      if (!isLatest()) return;
      const actual = pixelsOf(pipeline);
      if (wanted.every((value, i) => Math.abs(value - actual[i]!) <= 2)) {
        solved = true;
        return 'Solved. Every pixel matches the target.';
      }
      // After solving it, the reader is experimenting, so don't call that wrong.
      if (solved) return 'This is different from the target now, which is fine for experiments.';
      return `Not there yet. ${hintFor(actual, wanted)}`;
    },
  });
}

void startFigure(root, start);
