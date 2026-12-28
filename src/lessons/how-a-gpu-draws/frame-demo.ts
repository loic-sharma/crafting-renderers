import { createDragPoint } from '../../components/drag-point';
import { createStepper } from '../../components/stepper';
import { configureCanvas, startFigure, type Gpu } from '../../gpu/figure';
import purpleWgsl from './purple.wgsl?raw';
import { STEP } from './stages';
import { createProbe, SIZE, TriangleRenderer, type Corners } from './triangle';

const root = document.querySelector<HTMLElement>('[data-figure="frame"]')!;
const find = <T extends Element>(selector: string) => root.querySelector<T>(selector)!;

const PIXELS = 16;
const BACKGROUND: GPUColor = [0.93, 0.94, 0.96, 1];
/** Marks the pixels the rasterizer found, before they have a color of their own. */
const FOUND_WGSL = `
@fragment
fn fragmentMain() -> @location(0) vec4f {
  return vec4f(0.7, 0.72, 0.77, 1.0);
}`;

function start(gpu: Gpu) {
  const renderer = new TriangleRenderer(gpu.device, gpu.format);
  const context = configureCanvas(find<HTMLCanvasElement>('canvas'), gpu);
  const pipelineFor = (code: string) =>
    renderer.createPipeline(gpu.device.createShaderModule({ code }));
  const purple = pipelineFor(purpleWgsl);
  const found = pipelineFor(FOUND_WGSL);
  const probe = createProbe(gpu.device, gpu.format, PIXELS);

  const corners: Corners = [
    { x: 215, y: 45 },
    { x: 50, y: 310 },
    { x: 355, y: 345 },
  ];
  const image = find<HTMLElement>('[data-image]');
  const stepper = createStepper(root, {
    last: () => STEP.show,
    interval: () => 1800,
    onStep: update,
  });
  const points = corners.map((corner, i) =>
    createDragPoint(image, corner, {
      size: SIZE,
      label: `Corner ${i + 1}`,
      className: 'anchor',
      describedBy: 'frame-hint',
      onMove: update,
    }),
  );

  /** Counts the pixels the GPU covers, by drawing the triangle and looking. */
  function countCovered(): number {
    const pixels = probe((target) => renderer.render(target, corners, purple));
    let count = 0;
    for (let i = 3; i < pixels.length; i += 4) if (pixels[i]! > 0) count++;
    return count;
  }

  function describe(step: number): string {
    switch (step) {
      case STEP.start:
        return 'Start: nothing is recorded, and the image has no contents yet.';
      case STEP.begin:
        return 'CPU: writes down “start drawing into this image, and clear it first”. The image hasn’t changed.';
      case STEP.pipeline:
        return 'CPU: writes down which pipeline to use: the two shaders and their settings.';
      case STEP.draw:
        return 'CPU: writes down “draw 3 corners”. Still nothing is drawn.';
      case STEP.submit:
        return 'CPU: hands the whole list to the GPU. Now it is free to work on the next frame.';
      case STEP.clear:
        return 'GPU: fills the image with the background color.';
      case STEP.vertex:
        return 'GPU: ran the vertex shader 3 times, once for each corner, to find out where it goes.';
    }
    const covered = countCovered();
    const pixels = `${covered} ${covered === 1 ? 'pixel' : 'pixels'}`;
    if (step === STEP.rasterize) {
      return `GPU: found the pixels whose centers are inside the triangle: ${pixels} of ${PIXELS * PIXELS}.`;
    }
    if (step === STEP.fragment) {
      const times = covered === 1 ? 'once' : `${covered} times`;
      return `GPU: ran the fragment shader ${times}, once for each of those pixels, to get its color.`;
    }
    return `Show: the finished image goes on screen. In total, 3 vertex shader runs and ${covered} fragment shader ${covered === 1 ? 'run' : 'runs'}.`;
  }

  function update() {
    const { step } = stepper;
    root.querySelectorAll<HTMLElement>('[data-stage]').forEach((el) => {
      const stage = Number(el.dataset.stage);
      el.classList.toggle('done', stage < step);
      if (stage === step) el.setAttribute('aria-current', 'step');
      else el.removeAttribute('aria-current');
    });
    find('[data-visibility]').textContent = step === STEP.show ? 'on screen' : 'not shown yet';

    const show = (selector: string, visible: boolean) =>
      find<SVGElement>(selector).toggleAttribute('hidden', !visible);
    show('[data-grid]', step < STEP.show);
    show('[data-centers]', step === STEP.rasterize);
    show('[data-outline]', step >= STEP.vertex && step < STEP.show);
    find('[data-outline]').setAttribute(
      'd',
      `M${corners.map(({ x, y }) => `${x} ${y}`).join('L')}Z`,
    );
    points.forEach(({ element }) => (element.hidden = step < STEP.vertex));

    renderer.render(
      context.getCurrentTexture(),
      corners,
      step >= STEP.fragment ? purple : step === STEP.rasterize ? found : undefined,
      step >= STEP.clear ? BACKGROUND : undefined,
    );
    stepper.sync(describe(step));
  }

  stepper.step = STEP.show;
  update();
}

void startFigure(root, start);
