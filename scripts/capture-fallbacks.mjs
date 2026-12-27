// Retakes the images shown when WebGPU isn't available, from the live figures.
// Run `npm run dev` first, then `npm run capture-fallbacks`.
import { chromium } from '@playwright/test';
import astroConfig from '../astro.config.mjs';
import { SOFTWARE_WEBGPU_FLAGS } from './browser-flags.mjs';

const OUTPUT = 'src/lessons/11';
const browser = await chromium.launch({ args: SOFTWARE_WEBGPU_FLAGS });
const page = await browser.newPage({ deviceScaleFactor: 2, viewport: { width: 1000, height: 900 } });
page.setDefaultTimeout(8000);
await page.goto(`http://localhost:4321${astroConfig.base}/lessons/11-stencil-then-cover/`);
await page.waitForSelector('[data-figure="exercise"][data-state="ready"]');

/** Takes a picture of each stage, then lays them out in a grid with labels. */
async function capture(name, columns, panels) {
  const cells = [];
  for (const { label, prepare, stage } of panels) {
    await prepare?.();
    await page.waitForTimeout(500);
    const png = await page.locator(stage).screenshot({
      style: '.drag-point, .cross { visibility: hidden } .stage { border-color: transparent !important }',
    });
    cells.push(
      `<div><img src="data:image/png;base64,${png.toString('base64')}">${label ? `<p>${label}</p>` : ''}</div>`,
    );
  }
  const sheet = await browser.newPage({ deviceScaleFactor: 2, viewport: { width: 920, height: 900 } });
  await sheet.setContent(`<style>
    body { margin: 0; background: #fff; color: #1b1f26; font: 17px/1.4 system-ui, sans-serif }
    main { display: grid; grid-template-columns: repeat(${columns}, 1fr); gap: 16px; padding: 16px }
    img { width: 100%; display: block } p { margin: 4px 0 0; text-align: center }
  </style><main>${cells.join('')}</main>`);
  await sheet.locator('main').screenshot({ path: `${OUTPUT}/fallback-${name}.png` });
  await sheet.close();
}

const figure = (name) => page.locator(`[data-figure="${name}"]`);

await capture('flaw', 2, [
  { stage: '[data-figure="flaw"] .stage >> nth=0' },
  { stage: '[data-figure="flaw"] .stage >> nth=1' },
]);

await figure('demo').getByRole('radio', { name: 'Loop' }).click();
const slider = figure('demo').getByRole('slider');
const last = Number(await slider.getAttribute('max'));
const stencil = '[data-figure="demo"] .stage >> nth=0';
const goTo = (step) => () => slider.fill(String(step));
await capture('demo', 2, [
  { label: '1. Partway through the fan', prepare: goTo(Math.round(last * 0.3)), stage: stencil },
  { label: '2. Later: triangles add and subtract', prepare: goTo(Math.round(last * 0.7)), stage: stencil },
  { label: '3. Fan finished: the winding numbers', prepare: goTo(last - 1), stage: stencil },
  {
    label: '4. Cover draw: paint where it isn’t 0',
    prepare: goTo(last),
    stage: '[data-figure="demo"] .stage >> nth=1',
  },
]);

await capture('exercise', 2, [
  { label: 'Starting point', stage: '[data-figure="exercise"] .stage >> nth=0' },
  { label: 'Target', stage: '[data-figure="exercise"] .stage >> nth=1' },
]);
await browser.close();
