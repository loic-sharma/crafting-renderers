import { highlight } from '../editor/highlight';
import { runProgram } from '../editor/run-program';
import { startFigure } from '../gpu/figure';

const root = document.querySelector<HTMLElement>('[data-figure="so-far"]')!;

// Read from the page, so that what runs is the very code it shows.
const [program, shaders] = [...document.querySelectorAll('.listing')].map((listing) =>
  [...listing.querySelectorAll('code')].map((code) => code.textContent).join('\n'),
) as [string, string];

document.querySelectorAll('.listing code').forEach((code) => {
  code.replaceChildren(...highlight(code.textContent!));
});

void startFigure(root, async () => {
  const canvas = root.querySelector('canvas')!;
  const picture = await runProgram(program, shaders, canvas.width);
  canvas.getContext('2d')!.putImageData(picture, 0, 0);
});
