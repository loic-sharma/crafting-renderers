# Working rules

- Read [PLAN.md](PLAN.md) first. Its decisions are settled. [IMPELLER_NOTES.md](IMPELLER_NOTES.md)
  has findings about Impeller, including things that are easy to get wrong.
- The format of lesson 12, stencil-then-cover, is approved. Follow it in other lessons.
- The course owner is an expert in the Flutter framework and embedders, and a beginner at graphics.
  Readers are UI engineers new to graphics. Compare to Flutter freely, and explain every graphics term
  on first use.
- WebGPU and WGSL only. No WebGL, and no engine such as Three.js.
- Flutter is read-only reference material. Pin source links to the commit in `IMPELLER_NOTES.md`.
- Write original WGSL. If you adapt code, keep its license notice.

## Writing lessons

Check claims about Flutter against the pinned source, including the course owner's. If they differ, say so
and write only what holds either way.

- Don't explain something only by comparing it to Dart. Not every reader knows Dart.
- Use the future tense for code that the reader hasn't seen yet.
- "Go further" tasks: use only what has been taught, or give hints. Write the solution that readers are
  likely to reach first.
- The opening flaw and "What it costs" sections are optional. Skip one if it doesn't add value.
- The opening flaw can be text. Skip its figure if it doesn't add value.

The pull request that adds a lesson also marks it as published, since merging publishes it. In `PLAN.md`,
update the status and the suggested next lesson. Update the lesson lists in `README.md` and on the home page
too. Don't write "waiting for review" or leave this for a later pull request.

## Layout

- `src/renderer/`: the mini Impeller. Every lesson after the second extends this one renderer.
- `src/gpu/figure.ts`, `src/components/GpuFigure.astro`: starting a live figure, and its fallback image.
- `src/components/ExerciseFigure.astro`, `src/editor/exercise.ts`: an exercise's editors, errors and verdict.
- `src/components/Stepper.astro`, `stepper.ts`, `drag-point.ts`: step controls and draggable points.
- `src/components/ProgramSoFar.astro`, `program-lines.ts`: a lesson's whole program, its new lines marked.
- `src/components/Matrix.astro`, `Equation.astro`: a matrix as math books write it, and signs between them.
- `src/editor/run-program.ts`: runs a whole WebGPU program that a reader wrote, and catches its errors.
- `src/editor/highlight.ts`: syntax coloring for the code editors.
- `src/link.ts`: use this for every link between pages, not a relative address.
- `src/lessons/<name>/`: one lesson's figures. Its text is `src/pages/lessons/<name>.mdx`. Keep lesson
  numbers out of file names and addresses, so that the plan can change without breaking links.
- `tests/`: compares the renderer with Canvas 2D, and uses the page by mouse, touch and keyboard.

## Checks

Run `npm run build` and `npm test`. When Astro detects an AI agent it moves the dev server to the
background, which Playwright takes for a crash, so agents must start `npm run dev` before `npm test`, and
run `npx astro dev stop` afterwards.

Headless Chromium without a GPU crashes when drawing to a WebGPU canvas unless it gets the flags in
`scripts/browser-flags.mjs`.

Testing notes:

- Don't edit files while tests run, or just before. The dev server reloads the page, and a test fails with
  "Execution context was destroyed". Run it again before looking for a bug.
- The renderer tests ignore pixels within 1.5 pixels of an outline, where antialiasing may differ. Every
  other pixel must match, so look into even a single wrong one.
- Draw the Canvas 2D reference with `willReadFrequently: true`, which keeps it on the CPU. Drawn on the GPU
  here, it had faint seams inside shapes.
- A GPU rounds corners to a fraction of a pixel, 1/16 in the software GPU here. Without antialiasing, a
  pixel center closer than that to an edge can go either way.
- When a test guards against a bug, check that it fails with the bug in place.
- Passing tests don't show that a figure teaches its point. Look at screenshots in light and dark mode and
  at phone width.
- After changing a figure, retake its fallback image, for that lesson only. See the README. Lesson 12's
  exercise image can come out shifted by a pixel with nothing changed. Restore it then.
- A WebGPU canvas that is on screen reads back as empty. Sample a screenshot of it instead.
- `hidden` does nothing on SVG elements unless the CSS says so.
- After publishing, open the live site and check that every figure starts and nothing is missing. First
  check on GitHub that the pull request is merged and the run on `main` has finished. On a pull request,
  `deploy` is always skipped.

The stencil view's colors are in both `src/renderer/shaders/stencil-view.wgsl` and
`src/styles/global.css`. Change them together.
