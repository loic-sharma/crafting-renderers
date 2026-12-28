import { expect, test, type Page } from '@playwright/test';

const LESSON = 'lessons/how-a-gpu-draws/';
const FIGURES = ['frame', 'exercise'];
const figure = (page: Page, name: string) => page.locator(`[data-figure="${name}"]`);

async function openLesson(page: Page) {
  await page.goto(LESSON);
  for (const name of FIGURES) {
    await expect(figure(page, name)).toHaveAttribute('data-state', 'ready');
  }
}

test('the GPU covers the pixels whose centers are inside', async ({ page }) => {
  await page.goto('./');
  const result = await page.evaluate(async () => {
    const load = (path: string) => import(/* @vite-ignore */ new URL(path, location.href).href);
    const { TriangleRenderer, createProbe } = await load('src/lessons/how-a-gpu-draws/triangle.ts');
    const { contains } = await load('src/renderer/path.ts');
    const device = await (await navigator.gpu.requestAdapter())!.requestDevice();
    const format = navigator.gpu.getPreferredCanvasFormat();
    const renderer = new TriangleRenderer(device, format);
    const code = '@fragment fn f() -> @location(0) vec4f { return vec4f(1.0); }';
    const pipeline = renderer.createPipeline(device.createShaderModule({ code }));
    const probe = createProbe(device, format, 16);

    // A GPU rounds corners to a fraction of a pixel, here 1/16, so it can go either
    // way for a center closer than that to an edge.
    type Point = { x: number; y: number };
    const isNearEdge = (corners: Point[], p: Point) =>
      corners.some((a, i) => {
        const b = corners[(i + 1) % 3]!;
        const [dx, dy] = [b.x - a.x, b.y - a.y];
        const t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy);
        const along = Math.min(Math.max(t, 0), 1);
        return Math.hypot(a.x + along * dx - p.x, a.y + along * dy - p.y) < 25 / 16;
      });

    let seed = 7;
    const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
    let wrong = 0;
    let covered = 0;
    let skipped = 0;
    for (let round = 0; round < 40; round++) {
      const corners = [0, 1, 2].map(() => ({ x: random() * 400, y: random() * 400 }));
      const pixels = probe((target: GPUTexture) => renderer.render(target, corners, pipeline));
      for (let i = 0; i < 256; i++) {
        const center = { x: ((i % 16) + 0.5) * 25, y: (Math.floor(i / 16) + 0.5) * 25 };
        const painted = pixels[i * 4 + 3] > 0;
        if (painted) covered++;
        if (isNearEdge(corners, center)) skipped++;
        else if (painted !== contains(corners, center)) wrong++;
      }
    }
    device.destroy();
    return { wrong, covered, skipped };
  });
  expect(result.wrong).toBe(0);
  expect(result.covered).toBeGreaterThan(500);
  expect(result.skipped).toBeLessThan(300);
});

test.describe('page', () => {
  let errors: string[];
  test.beforeEach(async ({ page }) => {
    errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => ['error', 'warning'].includes(m.type()) && errors.push(m.text()));
    await openLesson(page);
  });
  test.afterEach(() => expect(errors).toEqual([]));

  test('the image only changes once the GPU runs', async ({ page }) => {
    const demo = figure(page, 'frame');
    const slider = demo.getByRole('slider');
    const status = demo.locator('[data-status]');
    const canvas = demo.locator('canvas');
    const corner = demo.getByRole('button', { name: /^Corner 1,/ });
    await expect(slider).toHaveValue('9');
    await slider.focus();
    await page.keyboard.press('Home');
    await expect(status).toContainText('Start:');
    const empty = await canvas.screenshot();
    for (const step of [1, 2, 3, 4]) {
      await page.keyboard.press('ArrowRight');
      await expect(status).toContainText('CPU:');
      await expect(demo.locator('[aria-current]')).toHaveAttribute('data-stage', String(step));
      expect(empty.equals(await canvas.screenshot()), `step ${step}`).toBe(true);
      await expect(corner).toBeHidden();
    }
    // Clearing, finding pixels and coloring them each show; placing corners adds the outline.
    let previous = empty;
    for (const step of [5, 6, 7, 8, 9]) {
      await page.keyboard.press('ArrowRight');
      await expect(demo.locator('[aria-current]')).toHaveAttribute('data-stage', String(step));
      const now = await canvas.screenshot();
      expect(previous.equals(now), `step ${step}`).toBe(false);
      previous = now;
    }
    await expect(status).toContainText('Show:');
    await expect(corner).toBeVisible();
  });

  test('a smaller triangle needs fewer fragment shader runs', async ({ page }) => {
    const demo = figure(page, 'frame');
    const runs = async () => {
      const text = (await demo.locator('[data-status]').textContent())!;
      expect(text).toContain('3 vertex shader runs');
      return Number(/(\d+) fragment/.exec(text)![1]);
    };
    const before = await runs();
    const corner = demo.getByRole('button', { name: /^Corner 1,/ });
    await corner.focus();
    for (let i = 0; i < 4; i++) await page.keyboard.press('Shift+ArrowDown');
    await expect(corner).toHaveAccessibleName('Corner 1, x 215, y 145');
    const after = await runs();
    expect(after).toBeLessThan(before);

    const box = (await corner.boundingBox())!;
    await page.mouse.move(box.x + 16, box.y + 16);
    await page.mouse.down();
    await page.mouse.move(box.x + 16, box.y - 100, { steps: 4 });
    await page.mouse.up();
    expect(await runs()).toBeGreaterThan(after);
  });

  test('play runs to the end', async ({ page }) => {
    const demo = figure(page, 'frame');
    await demo.getByRole('button', { name: 'Play' }).click();
    await expect(demo.locator('[data-status]')).toContainText('Start:');
    await expect(demo.locator('[data-status]')).toContainText('Show:', { timeout: 25_000 });
    await expect(demo.getByRole('button', { name: 'Play' })).toBeVisible();
  });

  test('exercise can be solved, with hints on the way', async ({ page }) => {
    const exercise = figure(page, 'exercise');
    const editor = exercise.getByLabel('Fragment shader');
    const verdict = exercise.locator('[data-verdict]');
    const message = exercise.locator('[data-errors]');
    const starter = await editor.inputValue();
    const red = (value: string) => editor.fill(starter.replace('0.5', value));
    await expect(verdict).toContainText('Every pixel has the same red');

    const wrongAnswers: [string, RegExp][] = [
      ['pixel.x', /maximum everywhere/],
      ['pixel.y / 40.0', /top to bottom/],
      ['1.0 - pixel.x / 40.0', /isn’t 0 at the left/],
      ['pixel.x / 80.0', /isn’t 0 at the left/],
      ['(pixel.x + pixel.y) / 80.0', /pixel.x alone/],
    ];
    for (const [value, hint] of wrongAnswers) {
      await red(value);
      await expect(verdict).toContainText(hint);
    }
    await editor.fill(starter.replace('0.25', 'pixel.x / 40.0'));
    await expect(verdict).toContainText('Only red should change');

    await red('pixel.x / 40.0');
    await expect(verdict).toContainText('Solved');

    // Everything the lesson suggests next has to run.
    const checkerboard = '(floor(pixel.x) + floor(pixel.y)) % 2.0';
    const circle = `if (distance(pixel.xy, vec2f(20.0, 28.0)) < 8.0) {
        return vec4f(1.0, 1.0, 1.0, 1.0);
      }
      return`;
    for (const code of [
      starter.replace('0.5', checkerboard),
      starter.replace('return', circle),
    ]) {
      await editor.fill(code);
      await expect(verdict).toContainText('fine for experiments');
      await expect(message).toBeEmpty();
      await red('pixel.x / 40'); // Whole numbers work too.
      await expect(verdict).toContainText('Solved');
    }

    await red('pixel.z.z');
    await expect(message).toContainText(/Fragment shader, line 6:/);
    await expect(verdict).toContainText('last working picture');
    await exercise.getByRole('button', { name: 'Start over' }).click();
    await expect(message).toBeEmpty();
    await expect(verdict).toContainText('Not there yet');
  });
});

test('demo and exercise work with touch', async ({ browser }) => {
  const context = await browser.newContext({
    hasTouch: true,
    isMobile: true,
    viewport: { width: 390, height: 844 },
  });
  const page = await context.newPage();
  await openLesson(page);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
    'no sideways scrolling',
  ).toBe(390);

  const demo = figure(page, 'frame');
  await demo.getByRole('button', { name: 'Back' }).tap();
  await expect(demo.locator('[data-status]')).toContainText('ran the fragment shader');
  const corner = demo.getByRole('button', { name: /^Corner 1,/ });
  await corner.scrollIntoViewIfNeeded();
  const box = (await corner.boundingBox())!;
  const client = await context.newCDPSession(page);
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', distance?: number) =>
    client.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: distance === undefined ? [] : [{ x: box.x + 16, y: box.y + 16 + distance }],
    });
  await touch('touchStart', 0);
  for (const distance of [20, 40, 60]) await touch('touchMove', distance);
  await touch('touchEnd');
  await expect(corner).not.toHaveAccessibleName('Corner 1, x 215, y 45');

  const editor = figure(page, 'exercise').getByLabel('Fragment shader');
  await editor.tap();
  await editor.fill((await editor.inputValue()).replace('0.5', 'pixel.x / 40.0'));
  await expect(figure(page, 'exercise').locator('[data-verdict]')).toContainText('Solved');
  await context.close();
});

test('images appear without WebGPU', async ({ page }) => {
  await page.addInitScript(() =>
    Object.defineProperty(navigator, 'gpu', { value: undefined, configurable: true }),
  );
  await page.goto(LESSON);
  for (const name of FIGURES) {
    const root = figure(page, name);
    await expect(root.locator('[data-failure]')).toContainText('Showing an image instead');
    await expect(root.getByRole('img')).toBeVisible();
    await expect(root.locator('canvas').first()).toBeHidden();
  }
});

test('lesson 12 links to the words explained here', async ({ page }) => {
  await page.goto('lessons/stencil-then-cover/');
  await page.getByText('Background from lessons 1–11').click();
  await page.getByRole('link', { name: /pipelines, draw calls/ }).click();
  await expect(page).toHaveURL(/how-a-gpu-draws\/#the-words-to-know$/);
  await expect(page.locator('#the-words-to-know')).toBeInViewport();
});
