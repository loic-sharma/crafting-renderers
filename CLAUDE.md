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

## Layout

- `src/renderer/`: the mini Impeller. Every lesson after the first extends this one renderer.
- `src/gpu/figure.ts`, `src/components/GpuFigure.astro`: starting a live figure, and its fallback image.
- `src/components/ExerciseFigure.astro`, `src/editor/exercise.ts`: an exercise's editors, errors and verdict.
- `src/components/Stepper.astro`, `stepper.ts`, `drag-point.ts`: step controls and draggable points.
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
- When a test guards against a bug, check that it fails with the bug in place.
- Passing tests don't show that a figure teaches its point. Look at screenshots in light and dark mode and
  at phone width.
- After changing a figure, retake its fallback image. See the README.
- After publishing, open the live site and check that every figure starts and nothing is missing.

The stencil view's colors are in both `src/renderer/shaders/stencil-view.wgsl` and
`src/styles/global.css`. Change them together.
