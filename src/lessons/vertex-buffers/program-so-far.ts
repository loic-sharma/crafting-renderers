import { highlight } from '../../editor/highlight';
import { runProgram } from '../../editor/run-program';
import { startFigure } from '../../gpu/figure';
import { joinLines, PROGRAM_SO_FAR, SHADERS_SO_FAR } from './program';

const root = document.querySelector<HTMLElement>('[data-figure="so-far"]')!;

document.querySelectorAll('.listing code').forEach((code) => {
  code.replaceChildren(...highlight(code.textContent!));
});

void startFigure(root, async () => {
  const canvas = root.querySelector('canvas')!;
  // The very code that the page shows.
  const picture = await runProgram(
    joinLines(PROGRAM_SO_FAR),
    joinLines(SHADERS_SO_FAR),
    canvas.width,
  );
  canvas.getContext('2d')!.putImageData(picture, 0, 0);
});
