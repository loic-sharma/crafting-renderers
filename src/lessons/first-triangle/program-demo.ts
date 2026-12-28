import { createStepper } from '../../components/stepper';
import { highlight } from '../../editor/highlight';
import { configureCanvas, startFigure, type Gpu } from '../../gpu/figure';
import { BACKGROUNDS, FRAME, SETUP } from './program';
import { createTrianglePipeline, drawFrame } from './triangle';

const root = document.querySelector<HTMLElement>('[data-figure="program"]')!;
const find = <T extends Element>(selector: string) => root.querySelector<T>(selector)!;

const LAST = SETUP.length + 2 * FRAME.length;

const SETUP_STEPS = [
  'Asks for a GPU, called an adapter, and opens a connection to it, called a device.',
  'Connects the device to the canvas, and agrees on a pixel format.',
  'Hands the shaders’ text to the device, which checks and compiles it.',
  'Creates the pipeline: these two shaders, writing pixels in the canvas’s format.',
];
const FRAME_STEPS = [
  'starts a new list of commands, and a render pass that clears the canvas’s image.',
  'records which pipeline to use and a draw of 3 corners, then ends the pass.',
  'finishes the list and submits it. The GPU runs it, and the image appears.',
];

function describe(step: number): string {
  if (step === 0) return 'Start: a canvas and two shaders, but nothing that connects them.';
  if (step <= SETUP.length) return `Set-up: ${SETUP_STEPS[step - 1]}`;
  const inFrames = step - SETUP.length - 1;
  const frame = Math.floor(inFrames / FRAME.length) + 1;
  return `Frame ${frame}: ${FRAME_STEPS[inFrames % FRAME.length]}`;
}

const times = (n: number) => (n === 0 ? 'not run yet' : n === 1 ? 'ran once' : `ran ${n} times`);

function start(gpu: Gpu) {
  const { device, format } = gpu;
  const context = configureCanvas(find<HTMLCanvasElement>('canvas'), gpu);
  const pipeline = createTrianglePipeline(device, format);
  root.querySelectorAll('.listing code').forEach((code) => {
    code.replaceChildren(...highlight(code.textContent!));
  });

  const stepper = createStepper(root, { last: () => LAST, interval: () => 2200, onStep: update });

  function update() {
    const { step } = stepper;
    const frameStep = step - SETUP.length; // 1 is the first step of the first frame.
    const started = Math.max(0, Math.ceil(frameStep / FRAME.length));
    const finished = Math.max(0, Math.floor(frameStep / FRAME.length));
    // The second frame goes through the same lines again.
    const part = frameStep > FRAME.length ? step - FRAME.length : step;

    root.querySelectorAll<HTMLElement>('[data-part]').forEach((el) => {
      const own = Number(el.dataset.part);
      el.classList.toggle('current', own === part);
      el.classList.toggle('done', own < part);
    });
    root.querySelectorAll<HTMLElement>('[data-call]').forEach((el) => {
      const own = Number(el.dataset.call);
      el.classList.toggle('current', own === started);
      el.classList.toggle('done', own < started);
    });
    find('[data-setup-count]').textContent =
      step > 0 && step < SETUP.length ? 'running' : times(step > 0 ? 1 : 0);
    find('[data-frame-count]').textContent =
      started > finished ? `running frame ${started}` : times(finished);

    const background = finished === 2 ? BACKGROUNDS.yellow : BACKGROUNDS.gray;
    if (finished > 0) drawFrame(device, context.getCurrentTexture(), background, pipeline);
    else drawFrame(device, context.getCurrentTexture(), [0, 0, 0, 0]);
    stepper.sync(describe(step));
  }

  stepper.step = LAST;
  update();
}

void startFigure(root, start);
