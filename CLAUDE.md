# Working rules

- Read [PLAN.md](PLAN.md) first. Its decisions are settled. [IMPELLER_NOTES.md](IMPELLER_NOTES.md)
  has findings about Impeller, including things that are easy to get wrong.
- **Do not start another lesson until the course owner approves lesson 11's format.**
- The course owner is an expert in the Flutter framework and embedders, and a beginner at graphics.
  Readers are UI engineers new to graphics. Compare to Flutter freely, and explain every graphics term
  on first use.
- WebGPU and WGSL only. No WebGL, and no engine such as Three.js.
- Flutter is read-only reference material. Pin source links to the commit in `IMPELLER_NOTES.md`.
- Write original WGSL. If you adapt code, keep its license notice.

## Layout

- `src/renderer/`: the mini Impeller. Every lesson extends this one renderer.
- `src/gpu/figure.ts`, `src/components/GpuFigure.astro`: starting a live figure, and its fallback image.
- `src/editor/highlight.ts`: syntax coloring for the code editors.
- `src/link.ts`: use this for every link between pages, not a relative address.
- `src/lessons/<number>/`: one lesson's figures. Its text is in `src/pages/lessons/`.
- `tests/`: compares the renderer with Canvas 2D, and uses the page by mouse, touch and keyboard.

## Checks

Run `npm run build` and `npm test`. When Astro detects an AI agent it moves the dev server to the
background, which Playwright takes for a crash, so agents must start `npm run dev` before `npm test`, and
run `npx astro dev stop` afterwards.

Headless Chromium without a GPU crashes when drawing to a WebGPU canvas unless it gets the flags in
`scripts/browser-flags.mjs`.

The stencil view's colors are in both `src/renderer/shaders/stencil-view.wgsl` and
`src/styles/global.css`. Change them together.
