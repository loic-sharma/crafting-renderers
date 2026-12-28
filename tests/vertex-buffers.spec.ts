import { expect, test, type Page } from '@playwright/test';
import {
  joinLines,
  PROGRAM,
  PROGRAM_SO_FAR,
  SHADERS_SO_FAR,
  STARTER_PROGRAM,
  STARTER_WGSL,
  TARGET_WGSL,
} from '../src/lessons/vertex-buffers/program';

const LESSON = 'lessons/vertex-buffers/';
const FIGURES = ['buffer', 'so-far', 'mix', 'exercise'];
const figure = (page: Page, name: string) => page.locator(`[data-figure="${name}"]`);

async function openLesson(page: Page) {
  await page.goto(LESSON);
  for (const name of FIGURES) {
    await expect(figure(page, name)).toHaveAttribute('data-state', 'ready');
  }
}

/** Reads some pixels of a canvas. Positions go from 0 to 1. */
const pixelsAt = (page: Page, selector: string, points: [number, number][]) =>
  page.locator(selector).evaluate((element, at) => {
    const canvas = element as HTMLCanvasElement;
    // A copy, because Chromium warns when a canvas on the GPU is read repeatedly.
    const copy = new OffscreenCanvas(canvas.width, canvas.height).getContext('2d', {
      willReadFrequently: true,
    })!;
    copy.drawImage(canvas, 0, 0);
    return at.map(([x, y]) => [
      ...copy.getImageData(Math.floor(x * canvas.width), Math.floor(y * canvas.height), 1, 1).data,
    ]);
  }, points);

test('renderer mixes the corners’ colors', async ({ page }) => {
  await page.goto(LESSON);
  const result = await page.evaluate(async () => {
    const load = (path: string) => import(/* @vite-ignore */ new URL(path, location.href).href);
    const { Renderer } = await load('../../src/renderer/renderer.ts');
    const { mix, sharesAt } = await load('../../src/lessons/vertex-buffers/mix.ts');
    const adapter = await navigator.gpu.requestAdapter();
    const device = await adapter!.requestDevice();
    const errors: string[] = [];
    device.addEventListener('uncapturederror', (e) => errors.push(e.error.message));
    const PIXELS = 200;
    const format = navigator.gpu.getPreferredCanvasFormat();
    const texture = device.createTexture({
      size: [PIXELS, PIXELS],
      format,
      usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC,
    });
    // Two triangles, translucent in places, at half a unit per pixel.
    const corners = [
      { x: 10, y: 5, color: [1, 0.8, 0.2, 1] },
      { x: 5, y: 90, color: [0.9, 0.2, 0.5, 0.2] },
      { x: 60, y: 80, color: [0.2, 0.4, 0.9, 0.7] },
      { x: 20, y: 5, color: [0, 1, 0, 1] },
      { x: 95, y: 10, color: [1, 0, 0, 0] },
      { x: 90, y: 95, color: [0, 0, 1, 1] },
    ];
    new Renderer(device, format).renderVertices(texture, 100, corners);

    // The bytes themselves: a canvas would undo the premultiplying, and round.
    const rowBytes = 1024;
    const buffer = device.createBuffer({
      size: rowBytes * PIXELS,
      usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ,
    });
    const encoder = device.createCommandEncoder();
    encoder.copyTextureToBuffer({ texture }, { buffer, bytesPerRow: rowBytes }, [PIXELS, PIXELS]);
    device.queue.submit([encoder.finish()]);
    await buffer.mapAsync(GPUMapMode.READ);
    const bytes = new Uint8Array(buffer.getMappedRange());
    const order = format === 'bgra8unorm' ? [2, 1, 0, 3] : [0, 1, 2, 3];

    /** Distance to the nearest edge, in units: a share times the height over that edge. */
    const nearEdge = (triangle: { x: number; y: number }[], p: { x: number; y: number }) =>
      triangle.some((a, i) => {
        const b = triangle[(i + 1) % 3]!;
        const [dx, dy] = [b.x - a.x, b.y - a.y];
        const t = Math.max(
          0,
          Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy)),
        );
        return Math.hypot(a.x + t * dx - p.x, a.y + t * dy - p.y) < 0.75;
      });
    let wrong = 0;
    let checked = 0;
    for (let row = 0; row < PIXELS; row++) {
      for (let column = 0; column < PIXELS; column++) {
        const p = { x: (column + 0.5) / 2, y: (row + 0.5) / 2 };
        const triangles = [corners.slice(0, 3), corners.slice(3)];
        if (triangles.some((triangle) => nearEdge(triangle, p))) continue;
        let wanted = [0, 0, 0, 0];
        for (const triangle of triangles) {
          const shares: number[] = sharesAt(triangle, p);
          if (shares.some((share) => share < 0)) continue;
          checked++;
          const color: number[] = mix(
            shares,
            triangle.map(({ color: [r, g, b, a] }) => [r! * a!, g! * a!, b! * a!, a]),
          );
          wanted = wanted.map((behind, k) => color[k]! + behind * (1 - color[3]!));
        }
        const at = row * rowBytes + column * 4;
        if (order.some((from, k) => Math.abs(bytes[at + from]! - wanted[k]! * 255) > 2)) wrong++;
      }
    }
    device.destroy();
    return { wrong, checked, errors };
  });
  expect(result.errors).toEqual([]);
  expect(result.checked).toBeGreaterThan(10000);
  expect(result.wrong).toBe(0);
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

  test('moving a corner or picking a color writes only those bytes', async ({ page }) => {
    const demo = figure(page, 'buffer');
    const canvas = demo.locator('canvas');
    const count = demo.locator('[data-count]');
    const changed = demo.locator('.changed');
    const row = (i: number) => demo.locator(`[data-corner="${i}"] [data-value]`);
    await expect(row(1)).toHaveText(['−0.8', '−0.8', '0.9', '0.2', '0.5']);
    await expect(count).toHaveText(
      '1 pipeline created. The buffer was written once: all 60 bytes.',
    );
    await expect(changed).toHaveCount(0);
    let before = await canvas.screenshot();

    const corner = demo.getByRole('button', { name: /^Corner 1,/ });
    await corner.focus();
    await page.keyboard.press('ArrowUp');
    await expect(corner).toHaveAccessibleName('Corner 1, x −0.8, y −0.75');
    await expect(row(1)).toHaveText(['−0.8', '−0.75', '0.9', '0.2', '0.5']);
    await expect(count).toHaveText(
      '1 pipeline created. The buffer was written 2 times. The last write replaced 8 bytes, from byte 20.',
    );
    await expect(changed).toHaveText(['−0.8', '−0.75']);
    let after = await canvas.screenshot();
    expect(before.equals(after)).toBe(false);
    before = after;

    await demo.getByLabel('Corner 2', { exact: true }).fill('#00ff33');
    await expect(row(2)).toHaveText(['0.8', '−0.8', '0.0', '1.0', '0.2']);
    await expect(count).toContainText('replaced 12 bytes, from byte 48.');
    await expect(changed).toHaveText(['0.0', '1.0', '0.2']);
    after = await canvas.screenshot();
    expect(before.equals(after)).toBe(false);

    const top = demo.getByRole('button', { name: /^Corner 0,/ });
    await top.scrollIntoViewIfNeeded();
    const box = (await top.boundingBox())!;
    await page.mouse.move(box.x + 16, box.y + 16);
    await page.mouse.down();
    await page.mouse.move(box.x - 2000, box.y - 2000, { steps: 3 });
    await page.mouse.up();
    await expect(row(0)).toHaveText(['−1.0', '1.0', '1.0', '0.8', '0.2']);
  });

  test('the point shows the color the GPU painted there', async ({ page }) => {
    const demo = figure(page, 'mix');
    const shares = demo.locator('[data-share]');
    const status = demo.locator('[data-mix]');
    const point = demo.getByRole('button', { name: /^Point,/ });
    await expect(point).toHaveAccessibleName('Point, x 92, y 100');
    await expect(shares).toHaveText(['50%', '30%', '20%']);
    await expect(status).toHaveText('Red 0.81, green 0.54, blue 0.43.');

    await point.focus();
    for (const key of ['ArrowDown', 'Shift+ArrowDown', 'ArrowLeft', 'Shift+ArrowRight']) {
      await page.keyboard.press(key);
      const [, x, y] = /x (\d+), y (\d+)/.exec((await point.getAttribute('aria-label'))!)!;
      // From a screenshot, because a WebGPU canvas can't be read back once it is on screen.
      // Hiding the point with `visibility` would also take its focus away.
      const png = await demo.locator('canvas').screenshot({
        style: '.drag-point, .stage svg { opacity: 0 }',
      });
      const pixel = await page.evaluate(
        async ([source, u, v]) => {
          const image = await createImageBitmap(await (await fetch(source)).blob());
          const copy = new OffscreenCanvas(image.width, image.height).getContext('2d')!;
          copy.drawImage(image, 0, 0);
          return [...copy.getImageData(u * image.width, v * image.height, 1, 1).data];
        },
        [
          `data:image/png;base64,${png.toString('base64')}`,
          Number(x) / 200,
          Number(y) / 200,
        ] as const,
      );
      const percents = (await shares.allTextContents()).map((text) => Number.parseInt(text, 10));
      expect(percents.reduce((sum, value) => sum + value)).toBe(100);
      const shown = [...(await status.textContent())!.matchAll(/\d\.\d+/g)].map(Number);
      shown.forEach((value, k) => expect(Math.abs(value * 255 - pixel[k]!)).toBeLessThan(4));
    }

    for (let i = 0; i < 4; i++) await page.keyboard.press('Shift+ArrowUp');
    await expect(status).toContainText('Outside the triangle');
    await expect(shares).toHaveText(['–', '–', '–']);
  });

  const listOf = (program: string) => /const vertices = [^]*?\]\);/.exec(program)![0];
  const layoutOf = (program: string) => /const cornerLayout = [^]*?\n\};/.exec(program)![0];

  test('the program so far is shown, and draws a purple triangle', async ({ page }) => {
    const shown = await page
      .locator('.listing')
      .evaluateAll((all) =>
        all.map((listing) =>
          [...listing.querySelectorAll('pre')].map((pre) => pre.textContent).join('\n'),
        ),
      );
    expect(shown).toEqual([joinLines(PROGRAM_SO_FAR), joinLines(SHADERS_SO_FAR)]);
    // The exercise starts from the same program, apart from its comments.
    const code = (text: string) => text.replace(/\s*\/\/.*/g, '').trim();
    expect(code(joinLines(PROGRAM_SO_FAR))).toBe(code(STARTER_PROGRAM));

    const pixels = () =>
      pixelsAt(page, '[data-figure="so-far"] canvas', [
        [0.5, 0.5],
        [0.1, 0.1],
      ]);
    await expect.poll(pixels).toEqual([
      [107, 69, 199, 255],
      [237, 240, 245, 255],
    ]);

    await page.getByRole('link', { name: 'the table in the demo' }).click();
    await expect(figure(page, 'buffer')).toBeInViewport();
  });

  test('exercise can be solved one step at a time', async ({ page }) => {
    const exercise = figure(page, 'exercise');
    const program = exercise.getByLabel('Program');
    const shaders = exercise.getByLabel('Shaders');
    const verdict = exercise.locator('[data-verdict]');
    const message = exercise.locator('[data-errors]');
    await expect(program).toHaveValue(STARTER_PROGRAM);
    await expect(verdict).toContainText('every pixel still has the same color');

    const withColors = STARTER_PROGRAM.replace(listOf(STARTER_PROGRAM), listOf(PROGRAM));
    await program.fill(withColors);
    await expect(verdict).toContainText('in the wrong places');
    const described = withColors.replace(layoutOf(withColors), layoutOf(PROGRAM));
    expect(described).toBe(PROGRAM);
    await program.fill(described);
    await expect(verdict).toContainText('every pixel still has the same color');
    await program.fill(described.replace('offset: 8', 'offset: 4'));
    await shaders.fill(TARGET_WGSL);
    await expect(verdict).toContainText('aren’t the target’s');
    await program.fill(described);
    await expect(verdict).toContainText('Solved');
    await expect(message).toBeEmpty();

    await exercise.getByRole('button', { name: 'Start over' }).click();
    await expect(program).toHaveValue(STARTER_PROGRAM);
    await expect(shaders).toHaveValue(STARTER_WGSL);
    await expect(verdict).toContainText('every pixel still has the same color');
  });

  test('exercise explains steps done out of order', async ({ page }) => {
    const exercise = figure(page, 'exercise');
    const message = exercise.locator('[data-errors]');
    // The layout first: the buffer is too short for it.
    await exercise
      .getByLabel('Program')
      .fill(STARTER_PROGRAM.replace(layoutOf(STARTER_PROGRAM), layoutOf(PROGRAM)));
    await expect(message).toContainText(/requires a larger buffer/);
    // The shaders first: the pipeline has no such attribute.
    await exercise.getByLabel('Program').fill(STARTER_PROGRAM);
    await expect(message).toBeEmpty();
    await exercise.getByLabel('Shaders').fill(TARGET_WGSL);
    await expect(message).toContainText(/attribute slot 1/i);
  });

  test('everything the lesson suggests next does what it says', async ({ page }) => {
    const exercise = figure(page, 'exercise');
    const program = exercise.getByLabel('Program');
    const verdict = exercise.locator('[data-verdict]');
    const message = exercise.locator('[data-errors]');
    const output = '[data-figure="exercise"] [data-output]';
    // The lesson's own code blocks, so that the page and this test can't drift apart.
    const blocks = await page
      .locator('details:has(summary:text-is("Solutions")) pre')
      .evaluateAll((all) => all.map((pre) => pre.textContent!));
    const [gradient, move, indexed, indexedDraw] = blocks as [string, string, string, string];

    await program.fill(PROGRAM);
    await exercise.getByLabel('Shaders').fill(TARGET_WGSL);
    await expect(verdict).toContainText('Solved');
    /** Runs a changed program, starting from the solution so that no old picture is left. */
    async function run(changed: string) {
      await program.fill(PROGRAM);
      await expect(verdict).toContainText('Solved');
      await expect(message).toBeEmpty();
      await program.fill(changed);
      await expect(verdict).not.toContainText('Solved');
    }
    const swap = (list: string, draw: string) =>
      PROGRAM.replace(listOf(PROGRAM), list.trim()).replace('pass.draw(3);', draw.trim());

    for (const changed of [swap(gradient, 'pass.draw(6);'), swap(indexed, indexedDraw)]) {
      await run(changed);
      const pixels = await pixelsAt(page, output, [
        [0, 0],
        [0.99, 0],
        [0, 0.99],
        [0.99, 0.99],
        [0.5, 0.5],
      ]);
      const wanted = [
        [255, 204, 51],
        [255, 204, 51],
        [51, 102, 230],
        [51, 102, 230],
        [153, 153, 140],
      ];
      pixels.forEach((pixel, i) =>
        wanted[i]!.forEach((value, k) => expect(Math.abs(pixel[k]! - value)).toBeLessThan(5)),
      );
    }

    // Inside the triangle only once corner 2 has moved, then only before.
    const probes: [number, number][] = [
      [0.75, 0.4],
      [0.75, 0.85],
    ];
    const BACKGROUND = [237, 240, 245, 255];
    const [emptyBefore, coveredBefore] = await (async () => {
      await program.fill(PROGRAM);
      await expect(verdict).toContainText('Solved');
      return pixelsAt(page, output, probes);
    })();
    expect(emptyBefore).toEqual(BACKGROUND);
    expect(coveredBefore).not.toEqual(BACKGROUND);
    await run(PROGRAM + move);
    const [coveredAfter, emptyAfter] = await pixelsAt(page, output, probes);
    expect(coveredAfter).not.toEqual(BACKGROUND);
    expect(emptyAfter).toEqual(BACKGROUND);

    // Near corner 1, whose x and y are negative: no red or green, and its real red as blue.
    const nearCorner1: [number, number][] = [[0.13, 0.88]];
    await run(PROGRAM.replace('offset: 8', 'offset: 0'));
    await expect(message).toBeEmpty();
    const [[red, green, blue]] = (await pixelsAt(page, output, nearCorner1)) as [number[]];
    expect([red, green]).toEqual([0, 0]);
    expect(blue).toBeGreaterThan(200);
    await run(PROGRAM.replace('float32x3', 'float32x2'));
    await expect(message).toBeEmpty();
    const [noBlue] = await pixelsAt(page, output, [[0.5, 0.6]]);
    expect(noBlue![0]).toBeGreaterThan(100);
    expect(noBlue![2]).toBe(0);
    await run(PROGRAM.replace('arrayStride: 20', 'arrayStride: 16'));
    await expect(message).toContainText('16');
  });

  test('the text shows the program that the exercise runs', async ({ page }) => {
    const squash = (text: string) => text.replace(/\s+/g, ' ');
    const code = async (language: string) =>
      squash(
        (await page.locator(`pre.astro-code[data-language="${language}"]`).allTextContents()).join(
          '\n',
        ),
      );
    const js = await code('js');
    for (const part of [
      listOf(PROGRAM),
      layoutOf(PROGRAM),
      /const pipeline = [^]*?\n\}\);/.exec(PROGRAM)![0],
      /const buffer = [^]*?writeBuffer.*/.exec(PROGRAM)![0],
      /  pass\.setPipeline[^]*?draw\(3\);/.exec(PROGRAM)![0].trim(),
    ]) {
      expect(js).toContain(squash(part));
    }
    expect(await code('wgsl')).toContain(squash(TARGET_WGSL).trim());
  });
});

test('demos and exercise work with touch', async ({ browser }) => {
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

  const client = await context.newCDPSession(page);
  for (const [name, label] of [
    ['buffer', /^Corner 0,/],
    ['mix', /^Point,/],
  ] as const) {
    const point = figure(page, name).getByRole('button', { name: label });
    await point.scrollIntoViewIfNeeded();
    const before = (await point.getAttribute('aria-label'))!;
    const box = (await point.boundingBox())!;
    const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', distance?: number) =>
      client.send('Input.dispatchTouchEvent', {
        type,
        touchPoints: distance === undefined ? [] : [{ x: box.x + 16, y: box.y + 16 + distance }],
      });
    await touch('touchStart', 0);
    for (const distance of [20, 40, 60]) await touch('touchMove', distance);
    await touch('touchEnd');
    await expect(point).not.toHaveAccessibleName(before);
  }

  const exercise = figure(page, 'exercise');
  await exercise.getByLabel('Program').tap();
  await exercise.getByLabel('Program').fill(PROGRAM);
  await exercise.getByLabel('Shaders').fill(TARGET_WGSL);
  await expect(exercise.locator('[data-verdict]')).toContainText('Solved');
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
