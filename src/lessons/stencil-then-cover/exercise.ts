import { highlight } from '../../editor/highlight';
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

type EditorId = 'state' | 'wgsl';
interface Problem {
  editor: EditorId;
  message: string;
  line?: number;
}
/** Everything wrong with the reader's code, thrown together. */
class Problems extends Error {
  constructor(readonly list: Problem[]) {
    super('The code has mistakes.');
  }
}

const EDITOR_NAMES: Record<EditorId, string> = { state: 'Stencil state', wgsl: 'Cover shader' };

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
  const sources: Record<EditorId, HTMLTextAreaElement> = {
    state: find('[data-source="state"]'),
    wgsl: find('[data-source="wgsl"]'),
  };

  const draw = (canvasTexture: GPUTexture, pipelines: FillPipelines | 'nonzero') =>
    renderer.render(
      canvasTexture,
      SIZE,
      SCENE.map((fill) => ({ ...fill, pipelines })),
    );

  /** Runs `body` and throws any validation error WebGPU reports for it. */
  async function validated<T>(editor: EditorId, body: () => T): Promise<T> {
    device.pushErrorScope('validation');
    let result: T;
    let failure: Promise<GPUError | null>;
    try {
      result = body();
    } finally {
      failure = device.popErrorScope();
    }
    const error = await failure;
    if (error) throw new Problems([{ editor, message: error.message }]);
    return result;
  }

  async function compileShader(code: string): Promise<GPUShaderModule> {
    // The compilation messages have line numbers; the scope only keeps the same
    // errors out of the console.
    device.pushErrorScope('validation');
    const module = device.createShaderModule({ code });
    void device.popErrorScope();
    const { messages } = await module.getCompilationInfo();
    const errors = messages.filter((m) => m.type === 'error');
    if (errors.length > 0) {
      throw new Problems(
        errors.map((m) => ({
          editor: 'wgsl',
          message: m.message,
          line: m.lineNum || undefined,
        })),
      );
    }
    return module;
  }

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

  const wrongLines: Record<EditorId, Set<number | undefined>> = {
    state: new Set(),
    wgsl: new Set(),
  };

  /** Redraws everything around an editor's text: its height, colors and line numbers. */
  function paintEditor(id: EditorId) {
    const { value } = sources[id];
    const count = value.split('\n').length;
    sources[id].rows = count;
    find(`[data-colors="${id}"]`).replaceChildren(...highlight(value));
    find(`[data-lines="${id}"]`).replaceChildren(
      ...Array.from({ length: count }, (_, i) => {
        const line = document.createElement('span');
        line.textContent = String(i + 1);
        if (wrongLines[id].has(i + 1)) line.className = 'wrong';
        return line;
      }).flatMap((line) => [line, '\n']),
    );
  }

  function showProblems(problems: Problem[]) {
    find('[data-errors]').textContent = problems
      .map(({ editor, line, message }) => {
        const place = line ? `${EDITOR_NAMES[editor]}, line ${line}` : EDITOR_NAMES[editor];
        return `${place}: ${message}`;
      })
      .join('\n');
    for (const id of ['state', 'wgsl'] as const) {
      const mine = problems.filter((p) => p.editor === id);
      wrongLines[id] = new Set(mine.map((p) => p.line));
      sources[id].setAttribute('aria-invalid', String(mine.length > 0));
      paintEditor(id);
    }
  }

  let pipelines: FillPipelines | undefined;
  let latestRun = 0;

  async function run() {
    const thisRun = ++latestRun;
    const verdict = find('[data-verdict]');
    try {
      let state: FillState;
      try {
        state = parseFillState(sources.state.value);
      } catch (error) {
        if (!(error instanceof SourceError)) throw error;
        throw new Problems([{ editor: 'state', message: error.message, line: error.line }]);
      }
      const shader = await compileShader(sources.wgsl.value);
      // The parser already checked the state, so anything WebGPU rejects here is
      // a mismatch between the shader and the pipeline.
      const compiled = await validated('wgsl', () => renderer.createFillPipelines(state, shader));
      if (thisRun !== latestRun) return; // The reader has typed more since.
      await validated('wgsl', () => draw(outputContext.getCurrentTexture(), compiled));
      if (thisRun !== latestRun) return;
      pipelines = compiled;
      showProblems([]);
      verdict.textContent = isSolved(state)
        ? 'Solved. Both paths match the target.'
        : `Not there yet. ${hintFor(state)}`;
    } catch (error) {
      if (thisRun !== latestRun) return;
      showProblems(
        error instanceof Problems ? error.list : [{ editor: 'wgsl', message: String(error) }],
      );
      verdict.textContent = 'Fix the mistake to run your code. This is the last working picture.';
    }
  }

  let typing: number | undefined;
  for (const id of ['state', 'wgsl'] as const) {
    const textarea = sources[id];
    textarea.addEventListener('input', () => {
      paintEditor(id); // At once: the textarea's own text is see-through.
      clearTimeout(typing);
      typing = window.setTimeout(run, 250);
    });
    textarea.addEventListener('scroll', () => {
      find<HTMLElement>(`[data-colors="${id}"]`).style.transform =
        `translate(${-textarea.scrollLeft}px, ${-textarea.scrollTop}px)`;
    });
  }
  const restart = () => {
    sources.state.value = STARTER_STATE;
    sources.wgsl.value = solidWgsl;
    paintEditor('state');
    paintEditor('wgsl');
    clearTimeout(typing);
    void run();
  };
  find('[data-restart]').addEventListener('click', restart);

  fitCanvases([output, target], () => {
    draw(targetContext.getCurrentTexture(), 'nonzero');
    if (pipelines) draw(outputContext.getCurrentTexture(), pipelines);
  });
  showProblems([]);
  void run();
}

void startFigure(root, start);
