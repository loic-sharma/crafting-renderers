import { expect, test, type Page } from '@playwright/test';
import {
  PROGRAM,
  STARTER_PROGRAM,
  STARTER_WGSL,
  TARGET_WGSL,
} from '../src/lessons/first-triangle/program';

const LESSON = 'lessons/first-triangle/';
const FIGURES = ['program', 'clip', 'exercise'];
const figure = (page: Page, name: string) => page.locator(`[data-figure="${name}"]`);

async function openLesson(page: Page) {
  await page.goto(LESSON);
  for (const name of FIGURES) {
    await expect(figure(page, name)).toHaveAttribute('data-state', 'ready');
  }
}

test.describe('page', () => {
  let errors: string[];
  test.beforeEach(async ({ page }) => {
    errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => ['error', 'warning'].includes(m.type()) && errors.push(m.text()));
    await openLesson(page);
  });
  test.afterEach(() => expect(errors).toEqual([]));

  test('set-up runs once and the frame twice', async ({ page }) => {
    const demo = figure(page, 'program');
    const canvas = demo.locator('canvas');
    const current = demo.locator('pre.current[data-part]');
    const slider = demo.getByRole('slider');
    await expect(slider).toHaveValue('10');
    await slider.focus();
    await page.keyboard.press('Home');
    await expect(demo.locator('[data-setup-count]')).toHaveText('not run yet');
    await expect(current).toHaveCount(0);

    let previous = await canvas.screenshot();
    const parts = [1, 2, 3, 4, 5, 6, 7, 5, 6, 7];
    for (const [i, part] of parts.entries()) {
      await page.keyboard.press('ArrowRight');
      await expect(current).toHaveCount(1);
      await expect(current).toHaveAttribute('data-part', String(part));
      const now = await canvas.screenshot();
      // Only submitting, the last part of a frame, changes the image.
      expect(previous.equals(now), `step ${i + 1}`).toBe(part !== 7);
      previous = now;
    }
    await expect(demo.locator('[data-setup-count]')).toHaveText('ran once');
    await expect(demo.locator('[data-frame-count]')).toHaveText('ran 2 times');
  });

  test('moving a corner rewrites the shader', async ({ page }) => {
    const demo = figure(page, 'clip');
    const code = demo.locator('[data-code]');
    const canvas = demo.locator('canvas');
    await expect(code).toContainText('vec2f(0.0, 0.5)');
    await expect(demo.locator('[data-count]')).toHaveText('1 pipeline created so far.');
    const before = await canvas.screenshot();

    const corner = demo.getByRole('button', { name: /^Corner 0,/ });
    await corner.focus();
    await page.keyboard.press('ArrowUp'); // Up is a larger y in clip space.
    await page.keyboard.press('Shift+ArrowLeft');
    await expect(corner).toHaveAccessibleName('Corner 0, x −0.25, y 0.55');
    await expect(code).toContainText('vec2f(-0.25, 0.55)');
    await expect(demo.locator('[data-count]')).toHaveText('3 pipelines created so far.');
    expect(before.equals(await canvas.screenshot())).toBe(false);

    const box = (await corner.boundingBox())!;
    await page.mouse.move(box.x + 16, box.y + 16);
    await page.mouse.down();
    await page.mouse.move(box.x + 2000, box.y - 2000, { steps: 3 });
    await page.mouse.up();
    await expect(code).toContainText('vec2f(1.0, 1.0)');
  });

  test('exercise can be solved one step at a time', async ({ page }) => {
    const exercise = figure(page, 'exercise');
    const program = exercise.getByLabel('Program');
    const shaders = exercise.getByLabel('Shaders');
    const verdict = exercise.locator('[data-verdict]');
    const message = exercise.locator('[data-errors]');
    await expect(program).toHaveValue(STARTER_PROGRAM);
    await expect(verdict).toContainText('The image is black');

    const submitted = STARTER_PROGRAM.replace(
      /\/\/ TODO: finish.*/,
      'device.queue.submit([encoder.finish()]);',
    );
    await program.fill(submitted);
    await expect(verdict).toContainText('The background is there');
    await program.fill(PROGRAM);
    await expect(verdict).toContainText('drawn by your own code');
    await shaders.fill(TARGET_WGSL.replace('0.42', '0.9'));
    await expect(verdict).toContainText('The colors differ');
    await shaders.fill(TARGET_WGSL);
    await expect(verdict).toContainText('Solved');
    await expect(message).toBeEmpty();

    await exercise.getByRole('button', { name: 'Start over' }).click();
    await expect(program).toHaveValue(STARTER_PROGRAM);
    await expect(shaders).toHaveValue(STARTER_WGSL);
    await expect(verdict).toContainText('The image is black');
  });

  test('exercise explains mistakes', async ({ page }) => {
    const exercise = figure(page, 'exercise');
    const program = exercise.getByLabel('Program');
    const shaders = exercise.getByLabel('Shaders');
    const verdict = exercise.locator('[data-verdict]');
    const message = exercise.locator('[data-errors]');
    await program.fill(PROGRAM);
    await shaders.fill(TARGET_WGSL);
    await expect(verdict).toContainText('Solved');
    const picture = await exercise.locator('[data-output]').screenshot();

    const lineOf = (code: string) =>
      PROGRAM.slice(0, PROGRAM.indexOf(code)).split('\n').length;
    const mistakes: [string, string, string | RegExp][] = [
      // A syntax error, then one while running: both know their line.
      ['pass.draw(3);', 'pass.draw(3;', `Program, line ${lineOf('pass.draw(3);')}: SyntaxError`],
      ['pass.draw(3);', 'pas.draw(3);', `Program, line ${lineOf('pass.draw(3);')}: ReferenceError`],
      ['drawFrame([', 'drawFrame([[', /Program, line \d+: /],
      ['pass.end();', '', /was ended/],
      ['targets: [{ format }]', 'targets: [{ format: "r8unorm" }]', /not compatible/],
      ['pass.setPipeline(pipeline);', '', /No pipeline set/],
    ];
    for (const [from, to, expected] of mistakes) {
      await program.fill(PROGRAM.replace(from, to));
      await expect(message).toContainText(expected);
      await expect(verdict).toContainText('last working picture');
      const now = await exercise.locator('[data-output]').screenshot();
      expect(picture.equals(now), `${from} → ${to}`).toBe(true);
      await program.fill(PROGRAM);
      await expect(message).toBeEmpty();
    }
    await shaders.fill(TARGET_WGSL.replace('index]', 'indx]'));
    await expect(message).toContainText('Shaders, line 10:');
  });

  test('everything the lesson suggests next runs', async ({ page }) => {
    const exercise = figure(page, 'exercise');
    const verdict = exercise.locator('[data-verdict]');
    const pixelAt = (x: number, y: number) =>
      exercise
        .locator('[data-output]')
        .evaluate(
          (canvas: HTMLCanvasElement, at) => {
            // A copy, because Chromium warns when a canvas on the GPU is read repeatedly.
            const copy = new OffscreenCanvas(1, 1).getContext('2d', { willReadFrequently: true })!;
            copy.drawImage(canvas, -at[0]!, -at[1]!);
            return [...copy.getImageData(0, 0, 1, 1).data];
          },
          [x, y],
        );
    const PURPLE = [107, 69, 199, 255];
    const GREEN = [26, 153, 102, 255];

    // The lesson's own code blocks, so that the page and this test can't drift apart.
    const blocks = await page
      .locator('details:has-text("Solutions for 1 and 2") pre')
      .evaluateAll((all) => all.map((pre) => pre.textContent!));
    const [corners, green, pipelines, draws, offsetDraw] = blocks as [
      string,
      string,
      string,
      string,
      string,
    ];

    await exercise.getByLabel('Program').fill(PROGRAM);
    await exercise.getByLabel('Shaders').fill(TARGET_WGSL);
    await expect(verdict).toContainText('Solved');
    const rectangle = TARGET_WGSL.replace('  );\n  return', `${corners}  );\n  return`);
    await exercise.getByLabel('Shaders').fill(rectangle);
    await exercise.getByLabel('Program').fill(PROGRAM.replace('draw(3)', 'draw(6)'));
    await expect(verdict).toContainText('fine for experiments');
    for (const [x, y] of [[0, 0], [79, 0], [0, 79], [79, 79], [40, 40]] as const) {
      expect(await pixelAt(x, y)).toEqual(PURPLE);
    }

    const twoColors = PROGRAM.replace(/const pipeline = [^]*?\n\}\);/, pipelines).replace(
      /  pass\.setPipeline.*\n.*\n/,
      `${draws}\n`,
    );
    const oneVertexShader = twoColors
      .replace('"greenVertex"', '"vertexMain"')
      .replace(/pass\.draw\(3\);(?=\s*pass\.end)/, offsetDraw.trim());
    expect(oneVertexShader).toContain('pass.draw(3, 1, 3);');
    for (const [program, shaders] of [
      [twoColors, `${TARGET_WGSL}\n${green}`],
      [twoColors, `${rectangle}\n${green}`],
      [oneVertexShader, `${rectangle}\n${green}`],
    ] as const) {
      // Back to one triangle first, so that no picture is left over from the last round.
      await exercise.getByLabel('Program').fill(PROGRAM);
      await exercise.getByLabel('Shaders').fill(TARGET_WGSL);
      await expect(verdict).toContainText('Solved');
      await exercise.getByLabel('Shaders').fill(shaders);
      await exercise.getByLabel('Program').fill(program);
      await expect.poll(() => pixelAt(79, 0)).toEqual(GREEN);
      expect(await pixelAt(0, 79)).toEqual(PURPLE);
    }
    await expect(exercise.locator('[data-errors]')).toBeEmpty();
  });

  test('the text shows the program that the demo runs', async ({ page }) => {
    const squash = (text: string) => text.replace(/\s+/g, ' ');
    const shown = squash(
      (await page.locator('pre.astro-code[data-language="js"]').allTextContents()).join('\n'),
    );
    for (const part of PROGRAM.split('\n\n').slice(0, -1)) {
      expect(shown).toContain(squash(part.replace(/\/\/.*\n/, '')).trim());
    }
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

  await figure(page, 'program').getByRole('button', { name: 'Back' }).tap();
  await expect(figure(page, 'program').locator('[data-status]')).toContainText('Frame 2: records');

  const corner = figure(page, 'clip').getByRole('button', { name: /^Corner 0,/ });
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
  await expect(corner).not.toHaveAccessibleName('Corner 0, x 0.0, y 0.5');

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
