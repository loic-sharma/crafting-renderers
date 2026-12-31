// Retakes the images shown when WebGPU isn't available, from the live figures.
// Run `npm run dev` first, then `npm run capture-fallbacks`. Add a lesson's name to retake
// only its images: `npm run capture-fallbacks -- how-a-gpu-draws`.
import { chromium } from '@playwright/test';
import astroConfig from '../astro.config.mjs';
import { SOFTWARE_WEBGPU_FLAGS } from './browser-flags.mjs';

const only = process.argv[2];
const browser = await chromium.launch({ args: SOFTWARE_WEBGPU_FLAGS });
const page = await browser.newPage({ deviceScaleFactor: 2, viewport: { width: 1000, height: 900 } });
page.setDefaultTimeout(8000);
let output;

/** Opens a lesson, or returns false if only another one was asked for. */
async function open(lesson) {
  if (only && only !== lesson) return false;
  output = `src/lessons/${lesson}`;
  await page.goto(`http://localhost:4321${astroConfig.base}/lessons/${lesson}/`);
  await page.waitForSelector('[data-figure="exercise"][data-state="ready"]');
  return true;
}

/** Takes a picture of each stage, then lays them out in a grid with labels, and borders if asked. */
async function capture(name, columns, panels, borders = false) {
  const cells = [];
  for (const { label, prepare, stage } of panels) {
    await prepare?.();
    await page.waitForTimeout(500);
    const png = await page.locator(stage).screenshot({
      style: '.drag-point, .cross, .pair :is(.hint, .colors, .presets, [data-count]) { visibility: hidden } .stage { border-color: transparent !important }',
    });
    cells.push(
      `<div><img src="data:image/png;base64,${png.toString('base64')}">${label ? `<p>${label}</p>` : ''}</div>`,
    );
  }
  const sheet = await browser.newPage({ deviceScaleFactor: 2, viewport: { width: 920, height: 900 } });
  await sheet.setContent(`<style>
    body { margin: 0; background: #fff; color: #1b1f26; font: 17px/1.4 system-ui, sans-serif }
    main { display: grid; grid-template-columns: repeat(${columns}, 1fr); gap: 16px; padding: 16px }
    img { width: 100%; display: block; ${borders ? 'border: 1px solid #d5dae1' : ''} } p { margin: 4px 0 0; text-align: center }
  </style><main>${cells.join('')}</main>`);
  await sheet.locator('main').screenshot({ path: `${output}/fallback-${name}.png` });
  await sheet.close();
}

const figure = (name) => page.locator(`[data-figure="${name}"]`);
const goTo = (name, step) => () => figure(name).getByRole('slider').fill(String(step));
const stepCount = async (name) => Number(await figure(name).getByRole('slider').getAttribute('max'));
const exercisePanels = [
  { label: 'Starting point', stage: '[data-figure="exercise"] .stage >> nth=0' },
  { label: 'Target', stage: '[data-figure="exercise"] .stage >> nth=1' },
];

if (await open('how-a-gpu-draws')) {
  const stage = '[data-figure="frame"] .stage';
  await capture('frame', 2, [
    { label: '1. The vertex shader places the corners', prepare: goTo('frame', 6), stage },
    { label: '2. The rasterizer finds the pixels', prepare: goTo('frame', 7), stage },
    { label: '3. The fragment shader colors them', prepare: goTo('frame', 8), stage },
    { label: '4. The image is shown', prepare: goTo('frame', 9), stage },
  ]);
  await capture('exercise', 2, exercisePanels);
}

if (await open('first-triangle')) {
  const stage = '[data-figure="program"] .stage';
  await capture('program', 3, [
    { label: '1. Set up: nothing drawn', prepare: goTo('program', 4), stage },
    { label: '2. Frame 1', prepare: goTo('program', 7), stage },
    { label: '3. Frame 2', prepare: goTo('program', 10), stage },
  ], true);
  await capture('clip', 1, [{ stage: '[data-figure="clip"] .stage' }]);
  await capture('exercise', 2, exercisePanels);
}

if (await open('vertex-buffers')) {
  // The table and the bars are half of what these two show.
  await capture('buffer', 1, [{ stage: '[data-figure="buffer"] .pair' }]);
  await capture('so-far', 1, [{ stage: '[data-figure="so-far"] .stage' }]);
  await capture('mix', 1, [{ stage: '[data-figure="mix"] .pair' }]);
  await capture('exercise', 2, exercisePanels);
}

if (await open('uniforms')) {
  // The numbers are half of what this one shows.
  await capture('move', 1, [{ stage: '[data-figure="move"] .pair' }]);
  await capture('so-far', 1, [{ stage: '[data-figure="so-far"] .stage' }]);
  await capture('exercise', 2, exercisePanels);
}

if (await open('coordinates')) {
  // The numbers are half of what this one shows.
  const rotate = () => figure('matrix').getByRole('button', { name: 'Rotate' }).click();
  await capture('matrix', 1, [{ prepare: rotate, stage: '[data-figure="matrix"] .pair' }]);
  await capture('so-far', 1, [{ stage: '[data-figure="so-far"] .stage' }]);
  const choose = (order) => () => figure('order').getByRole('radio', { name: order }).click();
  const stage = '[data-figure="order"] .stage';
  await capture('order', 3, [
    { label: 'translate, rotate', prepare: choose('translate, rotate'), stage },
    { label: 'rotate, translate', prepare: choose('rotate, translate'), stage },
    { label: 'Around the center', prepare: choose('Around the center'), stage },
  ], true);
  await capture('perspective', 1, [{ stage: '[data-figure="perspective"] .pair' }]);
  await capture('exercise', 2, exercisePanels);
}

if (await open('textures')) {
  // Both pictures, or the numbers beside one, are what these show.
  const heart = () => figure('part').getByRole('button', { name: 'Only the heart' }).click();
  await capture('part', 1, [{ prepare: heart, stage: '[data-figure="part"] .pair' }]);
  await capture('so-far', 1, [{ stage: '[data-figure="so-far"] .stage' }]);
  await capture('filter', 1, [{ stage: '[data-figure="filter"] .pair' }]);
  await capture('shrink', 1, [{ stage: '[data-figure="shrink"] .three' }]);
  await capture('exercise', 2, exercisePanels);
}

if (await open('stencil-then-cover')) {
  await capture('flaw', 2, [
    { stage: '[data-figure="flaw"] .stage >> nth=0' },
    { stage: '[data-figure="flaw"] .stage >> nth=1' },
  ]);

  const stencilOf = (name) => `[data-figure="${name}"] .stage >> nth=0`;
  const colorOf = (name) => `[data-figure="${name}"] .stage >> nth=1`;

  const starSteps = await stepCount('star');
  await capture('star', 2, [
    { label: '1. The first triangle subtracts 1', prepare: goTo('star', 1), stage: stencilOf('star') },
    { label: '2. The next ones add 1, and the spill cancels', prepare: goTo('star', 3), stage: stencilOf('star') },
    { label: '3. Fan finished: only the star isn’t 0', prepare: goTo('star', starSteps - 1), stage: stencilOf('star') },
    { label: '4. Paint where it isn’t 0', prepare: goTo('star', starSteps), stage: colorOf('star') },
  ]);

  await figure('rules').getByRole('radio', { name: 'Loop' }).click();
  const loopSteps = await stepCount('rules');
  const chooseRule = (rule, step) => async () => {
    await figure('rules').getByRole('radio', { name: rule }).click();
    await goTo('rules', step)();
  };
  await capture('rules', 2, [
    { label: 'Nonzero: the counts', prepare: chooseRule('Nonzero', loopSteps - 1), stage: stencilOf('rules') },
    { label: 'Nonzero: painted', prepare: chooseRule('Nonzero', loopSteps), stage: colorOf('rules') },
    { label: 'Even-odd: the counts', prepare: chooseRule('Even-odd', loopSteps - 1), stage: stencilOf('rules') },
    { label: 'Even-odd: painted', prepare: chooseRule('Even-odd', loopSteps), stage: colorOf('rules') },
  ]);

  await capture('exercise', 2, exercisePanels);
}
await browser.close();
