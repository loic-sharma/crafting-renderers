import { compileShader, createExercise, Problems, validated } from '../../editor/exercise';
import { configureCanvas, fitCanvases, startFigure, type Gpu } from '../../gpu/figure';
import { fanTriangles } from '../../renderer/path';
import { Renderer, type FillPipelines } from '../../renderer/renderer';
import solidWgsl from '../../renderer/shaders/solid.wgsl?raw';
import type { FillState } from '../../renderer/stencil-state';
import { TRANSLUCENT_GREEN, TRANSLUCENT_PURPLE } from './colors';
import { parseFillState, SourceError } from './parse-state';
import { pentagram, SHAPES, SIZE } from './shapes';
import { hintFor, STARTER_STATE } from './starter';

const root = document.querySelector<HTMLElement>('[data-figure="exercise"]')!;
const find = <T extends Element>(selector: string) => root.querySelector<T>(selector)!;

const SCENE = [
  { triangles: fanTriangles(pentagram()), color: TRANSLUCENT_PURPLE },
  { triangles: fanTriangles(SHAPES.loop()), color: TRANSLUCENT_GREEN },
];

function start(gpu: Gpu) {
  const { device } = gpu;
  const renderer = new Renderer(device, gpu.format);
  const output = find<HTMLCanvasElement>('[data-output]');
  const target = find<HTMLCanvasElement>('[data-target]');
  const outputContext = configureCanvas(output, gpu);
  const targetContext = configureCanvas(target, gpu);

  const draw = (canvasTexture: GPUTexture, pipelines: FillPipelines | 'nonzero') =>
    renderer.render(
      canvasTexture,
      SIZE,
      SCENE.map((fill) => ({ ...fill, pipelines })),
    );

  // Judges the stencil state alone, with the original shader, so that restyling
  // the fill in WGSL doesn't count against the reader.
  const JUDGE_SIZE = 200;
  const judgeCanvas = new OffscreenCanvas(JUDGE_SIZE, JUDGE_SIZE);
  const judgeContext = judgeCanvas.getContext('webgpu')!;
  judgeContext.configure({ device, format: gpu.format, alphaMode: 'premultiplied' });
  const judgeRenderer = new Renderer(device, gpu.format);
  function pixelsOf(pipelines: FillPipelines | 'nonzero'): Uint8ClampedArray {
    judgeRenderer.render(
      judgeContext.getCurrentTexture(),
      SIZE,
      SCENE.map((fill) => ({ ...fill, pipelines })),
    );
    const copy = new OffscreenCanvas(JUDGE_SIZE, JUDGE_SIZE).getContext('2d')!;
    copy.drawImage(judgeCanvas, 0, 0);
    return copy.getImageData(0, 0, JUDGE_SIZE, JUDGE_SIZE).data;
  }
  function isSolved(state: FillState): boolean {
    const wanted = pixelsOf('nonzero');
    const actual = pixelsOf(judgeRenderer.createFillPipelines(state));
    return wanted.every((value, i) => Math.abs(value - actual[i]!) <= 2);
  }

  let pipelines: FillPipelines | undefined;

  createExercise(root, {
    editors: {
      state: { name: 'Stencil state', source: STARTER_STATE },
      wgsl: { name: 'Cover shader', source: solidWgsl },
    },
    async run(sources, isLatest) {
      let state: FillState;
      try {
        state = parseFillState(sources.state);
      } catch (error) {
        if (!(error instanceof SourceError)) throw error;
        throw new Problems([{ editor: 'state', message: error.message, line: error.line }]);
      }
      const shader = await compileShader(device, 'wgsl', sources.wgsl);
      // The parser already checked the state, so anything WebGPU rejects here is
      // a mismatch between the shader and the pipeline.
      const compiled = await validated(device, 'wgsl', () =>
        renderer.createFillPipelines(state, shader),
      );
      if (!isLatest()) return;
      await validated(device, 'wgsl', () => draw(outputContext.getCurrentTexture(), compiled));
      if (!isLatest()) return;
      pipelines = compiled;
      return isSolved(state)
        ? 'Solved. Both paths match the target.'
        : `Not there yet. ${hintFor(state)}`;
    },
  });

  fitCanvases([output, target], () => {
    draw(targetContext.getCurrentTexture(), 'nonzero');
    if (pipelines) draw(outputContext.getCurrentTexture(), pipelines);
  });
}

void startFigure(root, start);
