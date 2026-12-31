import { expect, test, type Page } from '@playwright/test';
import { joinLines } from '../src/components/program-lines';
import {
  DRAW_CHILD,
  FUNCTIONS,
  PROGRAM,
  PROGRAM_SO_FAR,
  PROGRAM_WITH_CHILD,
  SHADERS_SO_FAR,
  STARTER_PROGRAM,
  STARTER_WGSL,
  TARGET_WGSL,
  TURN,
} from '../src/lessons/coordinates/program';
import * as matrix from '../src/renderer/matrix';

const LESSON = 'lessons/coordinates/';
const FIGURES = ['matrix', 'so-far', 'order', 'perspective', 'exercise'];
const figure = (page: Page, name: string) => page.locator(`[data-figure="${name}"]`);

async function openLesson(page: Page) {
  await page.goto(LESSON);
  for (const name of FIGURES) {
    await expect(figure(page, name)).toHaveAttribute('data-state', 'ready');
  }
}

/** Reads some pixels of a 2D canvas. Positions are in logical pixels, 0 to 200. */
const pixelsAt = (page: Page, selector: string, points: [number, number][]) =>
  page.locator(selector).evaluate((element, at) => {
    const { width, height } = element as HTMLCanvasElement;
    const copy = new OffscreenCanvas(width, height).getContext('2d', { willReadFrequently: true })!;
    copy.drawImage(element as HTMLCanvasElement, 0, 0);
    return at.map(([x, y]) => [
      ...copy.getImageData(Math.floor((x / 200) * width), Math.floor((y / 200) * height), 1, 1)
        .data,
    ]);
  }, points);

const BACKGROUND = [237, 240, 245, 255];
const PURPLE = [107, 69, 199, 255];
const GREEN = [26, 153, 102, 255];
const WHITE = [255, 255, 255, 255];

/** The color on screen, from a screenshot, since a WebGPU canvas reads back as empty. */
async function colorAt(page: Page, name: string, x: number, y: number) {
  const png = await figure(page, name)
    .locator('canvas')
    .screenshot({ style: '.drag-point, .stage svg { opacity: 0 !important }' });
  return page.evaluate(
    async ([source, u, v]) => {
      const image = await createImageBitmap(await (await fetch(source)).blob());
      const copy = new OffscreenCanvas(image.width, image.height).getContext('2d')!;
      copy.drawImage(image, 0, 0);
      return [...copy.getImageData(u * image.width, v * image.height, 1, 1).data];
    },
    // The order demo also shows 60 pixels to the left of the canvas and above it.
    [
      `data:image/png;base64,${png.toString('base64')}`,
      ...(name === 'order' ? [(x + 60) / 260, (y + 60) / 260] : [x / 200, y / 200]),
    ] as [string, number, number],
  );
}

test('the lesson’s matrix functions agree with the renderer’s', () => {
  const scaleCode = /function scale[^]*?\n\}/.exec(PROGRAM_WITH_CHILD)![0];
  const lesson = new Function(
    `${[...FUNCTIONS, scaleCode].join('\n')}
    return { pixelsToClip, translate, rotate, scale, multiply };`,
  )() as Pick<typeof matrix, 'pixelsToClip' | 'translate' | 'rotate' | 'scale' | 'multiply'>;
  const pieces = ({ pixelsToClip, translate, rotate, scale }: typeof lesson) => [
    pixelsToClip(320, 200),
    translate(12, -34),
    rotate(0.7),
    scale(3, -0.5),
  ];
  expect(pieces(lesson)).toEqual(pieces(matrix));
  const [a, b, c, d] = pieces(matrix) as [number[], number[], number[], number[]];
  const nested = lesson.multiply(lesson.multiply(lesson.multiply(a, b), c), d);
  matrix.multiply(a, b, c, d).forEach((value, i) => expect(nested[i]).toBeCloseTo(value, 12));
});

test('renderer transforms match Canvas 2D', async ({ page }) => {
  await page.goto('./');
  const results = await page.evaluate(async () => {
    const load = (path: string) => import(/* @vite-ignore */ new URL(path, location.href).href);
    const { Renderer } = await load('src/renderer/renderer.ts');
    const { fanTriangles, toSvgPath } = await load('src/renderer/path.ts');
    const { multiply, translate, rotate, scale } = await load('src/renderer/matrix.ts');
    const { SHAPES, SIZE } = await load('src/lessons/stencil-then-cover/shapes.ts');
    const device = await (await navigator.gpu.requestAdapter())!.requestDevice();
    const errors: string[] = [];
    device.addEventListener('uncapturederror', (e) => errors.push(e.error.message));
    const PIXELS = 800;
    const canvas = new OffscreenCanvas(PIXELS, PIXELS);
    const context = canvas.getContext('webgpu')!;
    const format = navigator.gpu.getPreferredCanvasFormat();
    context.configure({ device, format, alphaMode: 'premultiplied' });
    const renderer = new Renderer(device, format);
    const path = SHAPES.star();
    const read = (draw: (c: OffscreenCanvasRenderingContext2D) => void) => {
      const c = new OffscreenCanvas(PIXELS, PIXELS).getContext('2d', { willReadFrequently: true })!;
      draw(c);
      return c.getImageData(0, 0, PIXELS, PIXELS).data;
    };

    /** Each change as our matrix, and as the same call on a 2D canvas. */
    type Change = [number[], (c: OffscreenCanvasRenderingContext2D) => void];
    const move = (x: number, y: number): Change => [translate(x, y), (c) => c.translate(x, y)];
    const turn = (angle: number): Change => [rotate(angle), (c) => c.rotate(angle)];
    const stretch = (x: number, y: number): Change => [scale(x, y), (c) => c.scale(x, y)];
    const cases: Record<string, Change[]> = {
      move: [move(40, -25)],
      turn: [turn(0.4)],
      flip: [move(400, 0), stretch(-1, 0.6)],
      'move, turn, stretch': [move(150, 40), turn(0.5), stretch(0.7, 0.4)],
      'stretch, turn, move': [stretch(0.7, 0.4), turn(0.5), move(150, 40)],
      'around the center': [move(200, 200), turn(-1), move(-200, -200)],
    };
    const found = Object.entries(cases).map(([name, changes]) => {
      const transform = multiply(...changes.map(([m]) => m));
      const fill = { triangles: fanTriangles(path), color: [0.4, 0.3, 0.8, 0.6], transform };
      renderer.render(context.getCurrentTexture(), SIZE, [{ ...fill, pipelines: 'nonzero' }]);
      const actual = read((c) => c.drawImage(canvas, 0, 0));
      const prepare = (c: OffscreenCanvasRenderingContext2D) => {
        c.scale(PIXELS / SIZE, PIXELS / SIZE);
        changes.forEach(([, apply]) => apply(c));
      };
      const expected = read((c) => {
        prepare(c);
        c.fillStyle = 'rgb(102 76.5 204 / 0.6)';
        c.fill(new Path2D(toSvgPath(path)));
      });
      const edges = read((c) => {
        const placed = new Path2D();
        c.save();
        prepare(c);
        placed.addPath(new Path2D(toSvgPath(path)), c.getTransform());
        c.restore();
        c.lineWidth = 3;
        c.lineJoin = 'round';
        c.stroke(placed);
      });
      let [wrong, painted] = [0, 0];
      for (let i = 0; i < expected.length; i += 4) {
        if (expected[i + 3]! > 0) painted++;
        const differs = [0, 1, 2, 3].some((k) => Math.abs(actual[i + k]! - expected[i + k]!) > 4);
        if (edges[i + 3] === 0 && differs) wrong++;
      }
      return { name, wrong, enough: painted > 10_000 };
    });
    device.destroy();
    return { found, errors };
  });
  expect(results.errors).toEqual([]);
  expect(results.found).toHaveLength(6);
  for (const result of results.found) expect(result).toMatchObject({ wrong: 0, enough: true });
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

  test('the matrix demo follows its arrows and buttons', async ({ page }) => {
    const demo = figure(page, 'matrix');
    const cells = demo.locator('[data-cell]');
    const sums = demo.locator('[data-sum]');
    await expect(cells).toHaveText(['25', '0', '90', '0', '25', '40']);
    await expect(sums).toHaveText(['3 × 25 + 1 × 0 + 90 = 165', '3 × 0 + 1 × 25 + 40 = 65']);
    await expect.poll(() => colorAt(page, 'matrix', 158, 50)).toEqual(PURPLE);

    await demo.getByRole('button', { name: 'Rotate' }).click();
    await expect(cells).toHaveText(['20', '−15', '90', '15', '20', '40']);
    await expect(sums).toHaveText([
      '3 × 20 + 1 × (−15) + 90 = 135',
      '3 × 15 + 1 × 20 + 40 = 105',
    ]);
    // Just inside the corner that the demo marks, and the bottom of the stem.
    await expect.poll(() => colorAt(page, 'matrix', 133, 100)).toEqual(PURPLE);
    expect(await colorAt(page, 'matrix', 27, 135)).toEqual(PURPLE);
    expect(await colorAt(page, 'matrix', 158, 50)).toEqual(WHITE);

    await demo.getByRole('button', { name: 'Start over' }).click();
    const tip = demo.getByRole('button', { name: /^Tip of the x arrow,/ });
    await tip.focus();
    await page.keyboard.press('Shift+ArrowDown');
    await expect(tip).toHaveAccessibleName('Tip of the x arrow, x 25, y 25 from the origin');
    await expect(cells).toHaveText(['25', '0', '90', '25', '25', '40']);

    // Dragging the origin takes the arrows along.
    const origin = demo.getByRole('button', { name: /^Origin,/ });
    await origin.scrollIntoViewIfNeeded();
    const box = (await origin.boundingBox())!;
    await page.mouse.move(box.x + 16, box.y + 16);
    await page.mouse.down();
    await page.mouse.move(box.x - 2000, box.y - 2000, { steps: 3 });
    await page.mouse.up();
    await expect(cells).toHaveText(['25', '0', '0', '25', '25', '0']);
    // The buttons still have their own numbers.
    await demo.getByRole('button', { name: 'Stretch' }).click();
    await expect(cells).toHaveText(['35', '0', '90', '0', '25', '40']);
  });

  test('the order demo turns around the point that it names', async ({ page }) => {
    const demo = figure(page, 'order');
    const steps = demo.locator('[data-steps] li');
    const code = demo.locator('[data-code]');
    await expect(steps).toHaveCount(2);
    await expect(steps.first()).toContainText('which is its own top left corner');
    await expect.poll(() => colorAt(page, 'order', 125, 97)).toEqual(PURPLE);

    await demo.getByRole('radio', { name: 'rotate, translate' }).click();
    await expect(steps.first()).toHaveText('translate(100, 60) moves it 100 pixels right and 60 down.');
    await expect(code.locator('li').first()).toContainText('let place = rotate(angle);');
    await expect(steps.last()).toContainText('which is neither its corner nor its center');
    await expect.poll(() => colorAt(page, 'order', 81, 139)).toEqual(PURPLE);

    await demo.getByRole('radio', { name: 'Around the center' }).click();
    await expect(steps).toHaveCount(3);
    await demo.getByRole('slider').fill('90');
    await expect(demo.locator('[data-angle]')).toHaveText('90°');
    // Standing upright around (100, 60): 40 wide and 80 high.
    await expect.poll(() => colorAt(page, 'order', 100, 97)).toEqual(PURPLE);
    expect(await colorAt(page, 'order', 100, 23)).toEqual(PURPLE);
    expect(await colorAt(page, 'order', 123, 60)).toEqual(WHITE);
    await expect(steps.nth(1)).toContainText('which is its center');
  });

  test('the order demo’s code can be edited', async ({ page }) => {
    const demo = figure(page, 'order');
    const steps = demo.locator('[data-steps] li');
    const lines = demo.locator('[data-code] li');
    const button = (name: string) => demo.getByRole('button', { name, exact: true });
    const chosen = demo.getByRole('radio', { checked: true });

    // Swapping the two lines by keyboard gives the second order, and keeps the focus on the line.
    await button('Move line 2 up').focus();
    await page.keyboard.press('Enter');
    await expect(steps.first()).toContainText('translate(100, 60)');
    await expect(chosen).toHaveAccessibleName('rotate, translate');
    await expect(button('Move line 1 down')).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(chosen).toHaveAccessibleName('translate, rotate');
    await expect(button('Move line 1 up')).toBeDisabled();

    // Another number, which none of the three orders has.
    await demo.getByLabel('Line 1, translate x').fill('20');
    await expect(chosen).toHaveCount(0);
    await demo.getByRole('slider').fill('0');
    await expect.poll(() => colorAt(page, 'order', 25, 65)).toEqual(PURPLE);
    expect(await colorAt(page, 'order', 103, 65)).toEqual(WHITE);
    await demo.getByLabel('Line 1, translate x').fill('');
    await expect(steps.last()).toHaveText('translate(0, 60) moves it 60 pixels down.');

    // The new line is last, so it is applied first: 80 pixels wide become 120.
    await button('scale').click();
    await expect(steps.first()).toContainText('scale(1.5, 1) stretches it away from (0, 0)');
    await expect.poll(() => colorAt(page, 'order', 115, 65)).toEqual(PURPLE);

    for (let i = 0; i < 3; i++) await button('translate').click();
    await expect(lines).toHaveCount(6);
    await expect(button('rotate')).toBeDisabled();
    for (let i = 0; i < 5; i++) await button('Remove line 1').click();
    await expect(lines).toHaveCount(1);
    await expect(button('Remove line 1')).toBeDisabled();
    await expect(button('rotate')).toBeEnabled();

    // The three orders still have their own numbers.
    await demo.getByRole('radio', { name: 'translate, rotate' }).click();
    await expect(steps.last()).toContainText('translate(100, 60)');
  });

  test('the perspective demo divides by the w that it shows', async ({ page }) => {
    const demo = figure(page, 'perspective');
    const labels = demo.locator('[data-labels] text');
    const [first, second] = [demo.getByRole('slider').first(), demo.getByRole('slider').last()];
    const painted = async (x: number, y: number) =>
      (await colorAt(page, 'perspective', x, y)).join() !== WHITE.join();
    await expect(labels).toHaveText(['0.80', '0.80', '1.20', '1.20']);
    await expect(demo.locator('[data-entry]')).toHaveText(
      [...'100001000010', '0', '0.005', '0', '1'],
    );
    // The top edge is 40 / 0.8 = 50 from the center, and the bottom edge 40 / 1.2 = 33.
    await expect.poll(() => painted(100, 52)).toBe(true);
    expect(await painted(100, 48)).toBe(false);
    expect(await painted(100, 131)).toBe(true);
    expect(await painted(100, 136)).toBe(false);
    expect(await painted(148, 52)).toBe(true);
    expect(await painted(136, 131)).toBe(false);

    await first.fill('-7');
    await second.fill('0');
    await expect(labels).toHaveText(['1.28', '0.72', '0.72', '1.28']);
    await demo.getByRole('button', { name: 'Set both to 0' }).click();
    await expect(labels).toHaveText(['1.00', '1.00', '1.00', '1.00']);
    await expect(demo.locator('[data-status]')).toContainText('changes nothing');
    await expect.poll(() => painted(138, 138)).toBe(true);
    expect(await painted(142, 100)).toBe(false);
  });

  test('the program so far is shown, and draws at the top left', async ({ page }) => {
    const shown = await page
      .locator('.listing')
      .evaluateAll((all) =>
        all.map((listing) =>
          [...listing.querySelectorAll('pre')].map((pre) => pre.textContent).join('\n'),
        ),
      );
    expect(shown).toEqual([joinLines(PROGRAM_SO_FAR), joinLines(SHADERS_SO_FAR)]);
    const pixels = () =>
      pixelsAt(page, '[data-figure="so-far"] canvas', [
        [1, 1],
        [98, 48],
        [102, 25],
        [50, 52],
      ]);
    await expect.poll(pixels).toEqual([PURPLE, PURPLE, BACKGROUND, BACKGROUND]);
  });

  test('exercise can be solved one step at a time, and explains mistakes', async ({ page }) => {
    const exercise = figure(page, 'exercise');
    const program = exercise.getByLabel('Program');
    const shaders = exercise.getByLabel('Shaders');
    const verdict = exercise.locator('[data-verdict]');
    await expect(program).toHaveValue(STARTER_PROGRAM);
    await expect(verdict).toContainText('The shader doesn’t use the matrix yet');
    await shaders.fill(TARGET_WGSL);
    await expect(verdict).toContainText('Finish pixelsToClip');

    const flipped = STARTER_PROGRAM.replace('0, 2 / height', '0, -2 / height');
    const moved = (source: string) => source.replace('0, 0, 0, 1,', '-1, 1, 0, 1,');
    const placed = moved(flipped);
    const place = (code: string) => PROGRAM.replace(`translate(20, 50);\n${TURN}`, code);
    const turn = (code: string) => PROGRAM.replace(TURN, code);
    const cases: [string, string][] = [
      [flipped, 'Now y points down'],
      [moved(STARTER_PROGRAM), 'does y point down?'],
      [STARTER_PROGRAM.replace('0, 0, 0, 1,', '-1, -1, 0, 1,'), 'at the bottom left'],
      [placed, 'The rectangle is in the right place'],
      [turn('place = multiply(place, rotate(Math.PI / 6));'), 'its own top left corner'],
      [
        place('rotate(Math.PI / 6);\nplace = multiply(place, translate(20, 50));'),
        'the canvas’s top left corner',
      ],
      [PROGRAM.replace('Math.PI / 6', '-Math.PI / 6'), 'the wrong way'],
      [
        PROGRAM.replace('(50, 25)', '(-50, -25)').replace(
          '(-50, -25));\n\nconst',
          '(50, 25));\n\nconst',
        ),
        'in the wrong order',
      ],
      [PROGRAM.replace('Math.PI / 6', '30'), 'Compare your rectangle'],
      [PROGRAM.replace('translate(20, 50)', 'translate(900, 50)'), 'outside the canvas'],
      [PROGRAM.replace('\n\ndrawFrame();', ''), 'never drew'],
    ];
    for (const [source, hint] of cases) {
      await program.fill(source);
      await expect(verdict, hint).toContainText(hint);
    }

    // The shorter solution that the lesson mentions, which rounds differently.
    await program.fill(
      place(`translate(70, 75);\n${TURN.slice(TURN.indexOf('\n') + 1)}`),
    );
    await expect(verdict).toContainText('Solved');
    await expect(exercise.locator('[data-errors]')).toBeEmpty();
    await exercise.getByRole('button', { name: 'Start over' }).click();
    await expect(verdict).toContainText('The shader doesn’t use the matrix yet');
    await expect(shaders).toHaveValue(STARTER_WGSL);

    await shaders.fill(TARGET_WGSL);
    await program.fill(PROGRAM);
    await expect(verdict).toContainText('Solved');
  });

  test('everything the lesson suggests next does what it says', async ({ page }) => {
    const exercise = figure(page, 'exercise');
    const program = exercise.getByLabel('Program');
    const verdict = exercise.locator('[data-verdict]');
    const message = exercise.locator('[data-errors]');
    /** The lesson's own code blocks, so that the page and this test can't drift apart. */
    const blocks = (
      await page
        .locator('details:has(summary:text-is("Solutions")) pre')
        .evaluateAll((all) => all.map((pre) => pre.textContent!))
    ).map((text) => text.trim());
    const [child, drawChild, tilt] = blocks as [string, string, string];
    await exercise.getByLabel('Shaders').fill(TARGET_WGSL);
    async function solve() {
      await program.fill(PROGRAM);
      await expect(verdict).toContainText('Solved');
    }

    // 1. The green rectangle, near the purple one's top left corner.
    await solve();
    const squash = (text: string) => text.replace(/\s+/g, ' ').trim();
    expect(squash(PROGRAM_WITH_CHILD)).toContain(squash(child));
    expect(squash(DRAW_CHILD)).toBe(squash(drawChild));
    await program.fill(PROGRAM_WITH_CHILD);
    await expect(verdict).toContainText('different from the target');
    await expect(message).toBeEmpty();
    // The centers of the green and the purple one, turned by 30 degrees around (70, 75).
    expect(await pixelsAt(page, '[data-output]', [[48.3, 62.5], [70, 75]])).toEqual([
      GREEN,
      PURPLE,
    ]);

    // 2. Twice as many logical pixels.
    await solve();
    await program.fill(PROGRAM.replace('200, 200', '400, 400'));
    await expect(verdict).toContainText('different from the target');
    expect(await pixelsAt(page, '[data-output]', [[35, 37], [70, 75]])).toEqual([
      PURPLE,
      BACKGROUND,
    ]);

    // 3. The tilt: without the turn, the top edge is longer and the bottom edge shorter.
    await solve();
    const tilted = PROGRAM.replace(`let place = translate(20, 50);\n${TURN}`, tilt);
    await program.fill(tilted.replace('Math.PI / 6', '0'));
    await expect(verdict).toContainText('different from the target');
    await expect(message).toBeEmpty();
    // Edges at 70 ± 50 / 0.75 along the top, and 70 ± 50 / 1.25 along the bottom.
    expect(
      await pixelsAt(page, '[data-output]', [[8, 45], [132, 45], [25, 92], [34, 92], [116, 92]]),
    ).toEqual([PURPLE, PURPLE, BACKGROUND, PURPLE, BACKGROUND]);
    await solve();
    await program.fill(tilted);
    await expect(verdict).toContainText('different from the target');
    await expect(message).toBeEmpty();
  });

  test('the text shows the code that the page runs', async ({ page }) => {
    const squash = (text: string) => text.replace(/\s+/g, ' ').trim();
    const code = async (language: string) =>
      squash(
        (await page.locator(`pre.astro-code[data-language="${language}"]`).allTextContents()).join(
          '\n',
        ),
      );
    const js = await code('js');
    for (const part of [
      ...FUNCTIONS,
      /function scale[^]*?\n\}/.exec(PROGRAM_WITH_CHILD)![0],
      /const transform = [^]*?\]\);/.exec(joinLines(PROGRAM_SO_FAR))![0],
      /const transform = multiply.*/.exec(PROGRAM)![0],
      `let place = translate(20, 50);\n${TURN}`,
    ]) {
      expect(js).toContain(squash(part));
    }
    expect(await code('wgsl')).toContain(squash(TARGET_WGSL.split('\n\n@fragment')[0]!));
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

  // Before the drag, because Chromium ignores a tap right after a scripted one.
  await figure(page, 'order').getByRole('radio', { name: 'Around the center' }).tap();
  await expect(figure(page, 'order').locator('[data-steps] li')).toHaveCount(3);

  const client = await context.newCDPSession(page);
  const tip = figure(page, 'matrix').getByRole('button', { name: /^Tip of the y arrow,/ });
  await tip.scrollIntoViewIfNeeded();
  const before = (await tip.getAttribute('aria-label'))!;
  const box = (await tip.boundingBox())!;
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', distance?: number) =>
    client.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: distance === undefined ? [] : [{ x: box.x + 16, y: box.y + 16 + distance }],
    });
  await touch('touchStart', 0);
  for (const distance of [20, 40, 60]) await touch('touchMove', distance);
  await touch('touchEnd');
  await expect(tip).not.toHaveAccessibleName(before);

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
  await expect(page.locator('#figure-turn svg')).toBeVisible();
});
