import { compileShader, createExercise } from '../../editor/exercise';
import { runProgram } from '../../editor/run-program';
import { startFigure, type Gpu } from '../../gpu/figure';
import { matches } from '../coordinates/hint';
import { PIXELS } from '../first-triangle/pixels';
import { hintFor } from './hint';
import { PROGRAM, STARTER_PROGRAM, STARTER_WGSL, TARGET_WGSL } from './program';

const root = document.querySelector<HTMLElement>('[data-figure="exercise"]')!;
const show = (selector: string, picture: ImageData) =>
  root.querySelector<HTMLCanvasElement>(selector)!.getContext('2d')!.putImageData(picture, 0, 0);

async function start({ device }: Gpu) {
  const target = await runProgram(PROGRAM, TARGET_WGSL, PIXELS);
  show('[data-target]', target);

  let solved = false;
  createExercise(root, {
    editors: {
      program: { name: 'Program', source: STARTER_PROGRAM },
      wgsl: { name: 'Shaders', source: STARTER_WGSL },
    },
    onRestart: () => (solved = false),
    async run({ program, wgsl }, isLatest) {
      // Compiled here first, only because these errors come with line numbers.
      await compileShader(device, 'wgsl', wgsl);
      if (!isLatest()) return;
      const picture = await runProgram(program, wgsl, PIXELS);
      if (!isLatest()) return;
      show('[data-output]', picture);
      if (matches(picture.data, target.data)) {
        solved = true;
        return 'Solved. Your picture matches the target.';
      }
      // After solving it, the reader is experimenting, so don't call that wrong.
      if (solved) return 'This is different from the target now, which is fine for experiments.';
      return `Not there yet. ${hintFor(picture.data, target.data)}`;
    },
  });
}

void startFigure(root, start);
