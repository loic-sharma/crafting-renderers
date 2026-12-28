import { createDragPoint } from '../../components/drag-point';
import { highlight } from '../../editor/highlight';
import { configureCanvas, fitCanvases, startFigure, type Gpu } from '../../gpu/figure';
import type { Point } from '../../renderer/path';
import { triangleWgsl } from './program';
import { createTrianglePipeline, drawFrame } from './triangle';

const root = document.querySelector<HTMLElement>('[data-figure="clip"]')!;
const find = <T extends Element>(selector: string) => root.querySelector<T>(selector)!;

/** The stage's width in the units that points are dragged in: 0.01 of clip space each. */
const SIZE = 200;
const WHITE: GPUColor = [1, 1, 1, 1];

const toClip = ({ x, y }: Point) => ({ x: x / 100 - 1, y: 1 - y / 100 });
/** As a WGSL number, always with a decimal point. */
const wgslNumber = (value: number) => value.toFixed(2).replace(/^-0\.00$/, '0.00').replace(/0$/, '');
const readable = (value: number) => wgslNumber(value).replace('-', '−');

function start(gpu: Gpu) {
  const { device, format } = gpu;
  const canvas = find<HTMLCanvasElement>('canvas');
  const context = configureCanvas(canvas, gpu);
  const corners: Point[] = [
    { x: 100, y: 50 },
    { x: 50, y: 150 },
    { x: 150, y: 150 },
  ];
  let created = 0;
  let pipeline: GPURenderPipeline;

  function rebuild() {
    const code = triangleWgsl(
      corners.map(toClip).map(({ x, y }): [string, string] => [wgslNumber(x), wgslNumber(y)]),
    );
    pipeline = createTrianglePipeline(device, format, code);
    created++;
    find('[data-code]').replaceChildren(...highlight(code.split('\n\n')[0]!));
    find('[data-count]').textContent =
      `${created} ${created === 1 ? 'pipeline' : 'pipelines'} created so far.`;
  }
  const draw = () => drawFrame(device, context.getCurrentTexture(), WHITE, pipeline);

  rebuild();
  corners.forEach((corner, i) =>
    createDragPoint(find('.stage'), corner, {
      size: SIZE,
      label: `Corner ${i}`,
      describe: (p) => {
        const { x, y } = toClip(p);
        return `x ${readable(x)}, y ${readable(y)}`;
      },
      className: 'anchor',
      describedBy: 'clip-hint',
      onMove() {
        rebuild();
        draw();
      },
    }),
  );
  fitCanvases([canvas], draw);
}

void startFigure(root, start);
