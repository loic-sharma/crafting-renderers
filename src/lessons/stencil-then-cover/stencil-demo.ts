import { createDragPoint } from '../../components/drag-point';
import { createStepper } from '../../components/stepper';
import { configureCanvas, fitCanvases, startFigure, type Gpu } from '../../gpu/figure';
import {
  contains,
  facing,
  fanTriangles,
  toSvgPath,
  type FillRule,
  type Path,
  type Triangle,
} from '../../renderer/path';
import { Renderer } from '../../renderer/renderer';
import { PURPLE } from './colors';
import { reverse, SHAPES, SIZE, type ShapeName } from './shapes';

/** "+1", "−1" or "0", with a real minus sign. */
const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0');

/** Where the probe starts for each shape: somewhere that takes several triangles to settle. */
const PROBE_START: Record<ShapeName, { x: number; y: number }> = {
  star: { x: 150, y: 105 },
  donut: { x: 200, y: 235 },
  loop: { x: 200, y: 210 },
};

function start(demo: HTMLElement, gpu: Gpu) {
  const find = <T extends Element>(selector: string) => demo.querySelector<T>(selector)!;
  const renderer = new Renderer(gpu.device, gpu.format);
  const stencilCanvas = find<HTMLCanvasElement>('[data-stencil]');
  const colorCanvas = find<HTMLCanvasElement>('[data-color]');
  const stencilContext = configureCanvas(stencilCanvas, gpu);
  const colorContext = configureCanvas(colorCanvas, gpu);

  const flip = find<HTMLButtonElement>('[data-flip]');
  const editor = find<HTMLElement>('[data-editor]');

  let shape = demo.dataset.shape as ShapeName;
  let rule: FillRule = 'nonzero';
  let path: Path = [];
  let triangles: Triangle[] = [];
  const probe = { ...PROBE_START[shape] };

  // Step 0 is the cleared stencil, then one step per triangle, then the cover draw.
  const coverStep = () => triangles.length + 1;
  const stepper = createStepper(demo, {
    last: coverStep,
    interval: () => Math.min(700, Math.max(80, 7000 / triangles.length)),
    onStep: update,
  });

  function draw() {
    renderer.render(
      colorContext.getCurrentTexture(),
      SIZE,
      [
        {
          triangles: triangles.slice(0, stepper.step),
          color: PURPLE,
          pipelines: rule,
          cover: stepper.step === coverStep(),
        },
      ],
      stencilContext.getCurrentTexture(),
    );
  }

  function describeStep(): string {
    if (stepper.step === 0) return 'Start: every counter is 0 and nothing is painted.';
    if (stepper.step === coverStep()) {
      return 'Paint: one rectangle colored every pixel that wasn’t 0, and set the counters back to 0.';
    }
    const face = facing(triangles[stepper.step - 1]!);
    const direction = face > 0 ? 'counter-clockwise' : 'clockwise';
    const effect =
      rule === 'evenodd' ? 'it flips 0 and 1' : face > 0 ? 'it adds 1' : 'it subtracts 1';
    const detail = face === 0 ? 'has no area, so nothing changes' : `runs ${direction}, so ${effect}`;
    return `Count: triangle ${stepper.step} of ${triangles.length} ${detail}.`;
  }

  function describeProbe(): string {
    // Triangles share edges, and a point exactly on one would count for neither
    // side. Points have whole coordinates, so a small uneven nudge avoids that.
    const sample = { x: probe.x + 0.0137, y: probe.y + 0.0071 };
    const hits = triangles
      .slice(0, stepper.step)
      .filter((t) => contains(t, sample))
      .map(facing);
    const sum = hits.reduce((a, b) => a + b, 0);
    const value = rule === 'nonzero' ? sum : hits.length % 2;
    let history: string;
    if (hits.length === 0) history = 'no triangle has covered it yet, so its value is 0';
    else if (rule === 'nonzero') history = `0 ${hits.map(signed).join(' ')} = ${signed(value)}`;
    else history = `flipped ${hits.length === 1 ? 'once' : `${hits.length} times`}, so ${value}`;
    if (stepper.step === coverStep()) {
      history += value === 0 ? '. Zero, so not painted' : '. Not zero, so painted, then reset to 0';
    }
    return `Pixel under the crosshair: ${history}.`;
  }

  function update() {
    stepper.step = Math.min(stepper.step, coverStep());
    const current = triangles[stepper.step - 1];
    const outline = toSvgPath(path);
    demo.querySelectorAll('[data-outline]').forEach((el) => el.setAttribute('d', outline));
    find('[data-triangle]').setAttribute(
      'd',
      current ? `M${current.map((p) => `${p.x} ${p.y}`).join('L')}Z` : '',
    );
    find('[data-cross]').setAttribute('transform', `translate(${probe.x} ${probe.y})`);
    stepper.sync(describeStep());
    find('[data-probe]').textContent = describeProbe();
    draw();
  }

  /** Call after any change to `path`. Keeps the cover draw showing if it was showing. */
  function pathChanged() {
    const covered = stepper.step === coverStep();
    triangles = fanTriangles(path);
    if (covered) stepper.step = coverStep();
    update();
  }

  const probePoint = createDragPoint(find('[data-stencil]').parentElement!, probe, {
    size: SIZE,
    label: 'Crosshair',
    className: 'probe',
    describedBy: find('[data-hint]').id,
    onMove: update,
  });

  function createPathPoints() {
    editor.querySelectorAll('.drag-point').forEach((el) => el.remove());
    path.flat().forEach((anchor, i) =>
      createDragPoint(editor, anchor, {
        size: SIZE,
        label: `Point ${i + 1}`,
        className: 'anchor',
        describedBy: find('[data-hint]').id,
        onMove: pathChanged,
      }),
    );
  }

  function load(name: ShapeName) {
    shape = name;
    path = SHAPES[shape]();
    triangles = fanTriangles(path);
    Object.assign(probe, PROBE_START[shape]);
    probePoint.sync();
    flip.hidden = shape !== 'donut';
    createPathPoints();
    stepper.step = coverStep();
    update();
  }

  demo.querySelectorAll<HTMLInputElement>('[data-shape-choice]').forEach((input) =>
    input.addEventListener('change', () => {
      stepper.stop();
      load(input.value as ShapeName);
    }),
  );
  demo.querySelectorAll<HTMLInputElement>('[data-rule-choice]').forEach((input) =>
    input.addEventListener('change', () => {
      rule = input.value as FillRule;
      update();
    }),
  );
  flip.addEventListener('click', () => {
    path = [path[0]!, reverse(path[1]!)];
    createPathPoints();
    pathChanged();
  });
  find('[data-reset]').addEventListener('click', () => {
    stepper.stop();
    load(shape);
  });

  // Browsers can restore form choices on reload, so read them instead of assuming.
  // A demo with nothing to choose has no inputs.
  const chosen = (selector: string) =>
    demo.querySelector<HTMLInputElement>(`${selector}:checked`)?.value;
  rule = (chosen('[data-rule-choice]') ?? rule) as FillRule;
  load((chosen('[data-shape-choice]') ?? shape) as ShapeName);
  fitCanvases([stencilCanvas, colorCanvas], draw);
}

document.querySelectorAll<HTMLElement>('[data-stencil-demo]').forEach((demo) => {
  const figure = demo.querySelector<HTMLElement>('[data-figure]')!;
  void startFigure(figure, (gpu) => start(demo, gpu));
});
