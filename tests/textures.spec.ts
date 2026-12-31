import { expect, test, type Page } from '@playwright/test';
import { joinLines } from '../src/components/program-lines';
import { ICONS, texelsOf } from '../src/lessons/textures/icons';
import {
  PROGRAM,
  PROGRAM_SO_FAR,
  SHADERS_SO_FAR,
  STARTER_PROGRAM,
  STARTER_WGSL,
  TARGET_WGSL,
} from '../src/lessons/textures/program';
import { describe } from '../src/lessons/textures/shrink';
import { halve, mipLevels } from '../src/renderer/texture';

const LESSON = 'lessons/textures/';
const FIGURES = ['part', 'so-far', 'filter', 'shrink', 'exercise'];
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
const YELLOW = [255, 209, 77, 255];
const BROWN = [70, 48, 20, 255];
const BLUE = [144, 194, 255, 255];
const RED = [214, 48, 92, 255];
const SHINE = [255, 255, 255, 255];
const GREEN = [26, 153, 102, 255];

/** Colors on screen, from a screenshot, since a WebGPU canvas reads back as empty. From 0 to 200. */
async function colorsAt(page: Page, canvas: string, points: [number, number][]) {
  const png = await page
    .locator(canvas)
    .screenshot({ style: '.drag-point, .stage svg { opacity: 0 !important }' });
  return page.evaluate(
    async ([source, at]) => {
      const image = await createImageBitmap(await (await fetch(source)).blob());
      const copy = new OffscreenCanvas(image.width, image.height).getContext('2d', {
        willReadFrequently: true,
      })!;
      copy.drawImage(image, 0, 0);
      return at.map(([x, y]) => [
        ...copy.getImageData((x / 200) * image.width, (y / 200) * image.height, 1, 1).data,
      ]);
    },
    [`data:image/png;base64,${png.toString('base64')}`, points] as const,
  );
}

const squash = (text: string) => text.replace(/\s+/g, ' ').trim();
const codeBlocks = async (page: Page, language: string) =>
  page.locator(`pre.astro-code[data-language="${language}"]`).allTextContents();

test('mipmap levels average four texels, and the demo names the right ones', () => {
  const gray = (values: number[]) => values.flatMap((value) => [value, value, value, 255]);
  const image = {
    width: 4,
    height: 4,
    data: new Uint8Array(gray([0, 4, 100, 100, 8, 12, 100, 100, 1, 1, 0, 255, 1, 2, 255, 0])),
  };
  expect([...halve(image).data]).toEqual(gray([6, 100, 1, 128]));
  expect(mipLevels(image).map(({ width }) => width)).toEqual([4, 2, 1]);
  expect(describe(32).used).toEqual([3]);
  expect(describe(64).used).toEqual([2]);
  expect(describe(40).used).toEqual([2, 3]);
  expect(describe(4).used).toEqual([6]);
});

test('renderer images match Canvas 2D', async ({ page }) => {
  await page.goto('./');
  const results = await page.evaluate(async () => {
    const load = (path: string) => import(/* @vite-ignore */ new URL(path, location.href).href);
    const { Renderer } = await load('src/renderer/renderer.ts');
    const { uploadTexture } = await load('src/renderer/texture.ts');
    const { multiply, translate, rotate, scale } = await load('src/renderer/matrix.ts');
    const { ICONS, texelsOf } = await load('src/lessons/textures/icons.ts');
    const device = await (await navigator.gpu.requestAdapter())!.requestDevice();
    const errors: string[] = [];
    device.addEventListener('uncapturederror', (e) => errors.push(e.error.message));
    const [PIXELS, SIZE] = [800, 400];
    const canvas = new OffscreenCanvas(PIXELS, PIXELS);
    const context = canvas.getContext('webgpu')!;
    const format = navigator.gpu.getPreferredCanvasFormat();
    context.configure({ device, format, alphaMode: 'premultiplied' });
    const renderer = new Renderer(device, format);
    const icons = texelsOf(ICONS);
    const texture = uploadTexture(device, [icons]);
    const image = new OffscreenCanvas(16, 8);
    image
      .getContext('2d')!
      .putImageData(new ImageData(new Uint8ClampedArray(icons.data), 16, 8), 0, 0);
    const read = (draw: (c: OffscreenCanvasRenderingContext2D) => void) => {
      const c = new OffscreenCanvas(PIXELS, PIXELS).getContext('2d', { willReadFrequently: true })!;
      draw(c);
      return c.getImageData(0, 0, PIXELS, PIXELS).data;
    };

    type Rect = [left: number, top: number, right: number, bottom: number];
    const bounds = ([left, top, right, bottom]: Rect) => ({ left, top, right, bottom });
    const none: [number[], (c: OffscreenCanvasRenderingContext2D) => void] = [
      translate(0, 0),
      () => {},
    ];
    const turned: typeof none = [
      multiply(translate(200, 60), rotate(0.5), scale(0.7, 0.9)),
      (c) => {
        c.translate(200, 60);
        c.rotate(0.5);
        c.scale(0.7, 0.9);
      },
    ];
    const whole: Rect = [0, 0, 16, 8];
    const cases: [string, Rect, Rect, typeof none][] = [
      ['whole', whole, [40, 60, 360, 220], none],
      ['heart', [8, 0, 16, 8], [40, 40, 360, 360], none],
      ['some texels', [2, 1, 13, 6], [10, 20, 340, 270], none],
      ['turned', whole, [0, 0, 320, 160], turned],
    ];
    const found = [];
    for (const [name, source, destination, [transform, apply]] of cases) {
      for (const filter of ['nearest', 'linear'] as const) {
        const sampler = device.createSampler({ magFilter: filter });
        renderer.renderImages(context.getCurrentTexture(), SIZE, [
          {
            texture,
            sampler,
            source: bounds(source),
            destination: bounds(destination),
            transform,
          },
        ]);
        const actual = read((c) => c.drawImage(canvas, 0, 0));
        const [left, top, right, bottom] = destination;
        const [sx, sy] = [source[2] - source[0], source[3] - source[1]];
        const step = [(right - left) / sx, (bottom - top) / sy] as const;
        const prepare = (c: OffscreenCanvasRenderingContext2D) => {
          c.scale(PIXELS / SIZE, PIXELS / SIZE);
          apply(c);
        };
        const expected = read((c) => {
          prepare(c);
          c.imageSmoothingEnabled = filter === 'linear';
          c.imageSmoothingQuality = 'low';
          c.drawImage(image, source[0], source[1], sx, sy, left, top, right - left, bottom - top);
        });
        // Pixels at the outline are smoothed. A turned pixel may round to either side of a
        // texel's edge. Canvas 2D also never mixes in texels from outside the source.
        const ignored = read((c) => {
          prepare(c);
          c.lineWidth = 1.5;
          c.strokeRect(left, top, right - left, bottom - top);
          if (filter === 'linear') {
            c.lineWidth = Math.max(...step) * 1.02;
            if (sx < 16) c.strokeRect(left, top, right - left, bottom - top);
          } else if (name === 'turned') {
            c.lineWidth = 0.5;
            for (let x = 1; x < sx; x++) {
              c.strokeRect(left + x * step[0], top, 0, bottom - top);
            }
            for (let y = 1; y < sy; y++) {
              c.strokeRect(left, top + y * step[1], right - left, 0);
            }
          }
        });
        let [wrong, compared] = [0, 0];
        for (let i = 0; i < expected.length; i += 4) {
          if (ignored[i + 3] !== 0) continue;
          if (expected[i + 3]! > 0) compared++;
          if ([0, 1, 2, 3].some((k) => Math.abs(actual[i + k]! - expected[i + k]!) > 4)) wrong++;
        }
        found.push({ name: `${name}, ${filter}`, wrong, enough: compared > 50_000 });
      }
    }
    device.destroy();
    return { found, errors };
  });
  expect(results.errors).toEqual([]);
  expect(results.found).toHaveLength(8);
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

  test('the first demo shows the part between A and B', async ({ page }) => {
    const demo = figure(page, 'part');
    const cells = demo.locator('tbody td');
    const result = (points: [number, number][]) => colorsAt(page, '[data-result]', points);
    await expect(cells).toHaveText(['0.00', '0.00', '1.00', '1.00']);
    // One spot in each icon: the open eye and the heart.
    const spots: [number, number][] = [[45, 80], [145, 110]];
    await expect.poll(() => result(spots)).toEqual([BROWN, RED]);

    await demo.getByRole('button', { name: 'Only the heart' }).click();
    await expect(cells).toHaveText(['0.50', '0.00', '1.00', '1.00']);
    await expect.poll(() => result([[50, 70], [100, 110], [30, 30]])).toEqual([SHINE, RED, BLUE]);

    await demo.getByRole('button', { name: 'Mirror' }).click();
    await expect(cells).toHaveText(['1.00', '0.00', '0.00', '1.00']);
    await expect.poll(() => result([[155, 80], [55, 110]])).toEqual([BROWN, RED]);

    // Zoomed out, A is at (−0.5, −0.5), so (0, 0) is a quarter of the way in, at 60.
    await demo.getByRole('button', { name: 'Zoom out' }).click();
    await expect(cells).toHaveText(['−0.50', '−0.50', '1.50', '1.50']);
    // Left of the image, level with the mouth, where the edge is yellow: another heart if repeated.
    const outside: [number, number][] = [[42, 90]];
    await expect.poll(() => result(outside)).toEqual([YELLOW]);
    await demo.getByRole('radio', { name: 'repeat', exact: true }).check({ force: true });
    await expect.poll(() => result(outside)).toEqual([RED]);
    await demo.getByRole('radio', { name: 'mirror-repeat' }).check({ force: true });
    await expect.poll(() => result(outside)).toEqual([YELLOW]);

    await demo.getByRole('button', { name: 'Whole image' }).click();
    const a = demo.getByRole('button', { name: /^Corner A,/ });
    await a.focus();
    await page.keyboard.press('Shift+ArrowRight');
    await expect(a).toHaveAccessibleName('Corner A, u 0.25, v 0.00');
    const b = demo.getByRole('button', { name: /^Corner B,/ });
    await b.scrollIntoViewIfNeeded();
    const box = (await b.boundingBox())!;
    await page.mouse.move(box.x + 16, box.y + 16);
    await page.mouse.down();
    await page.mouse.move(box.x + 2000, box.y + 2000, { steps: 3 });
    await page.mouse.up();
    await expect(cells).toHaveText(['0.25', '0.00', '1.50', '2.50']);
    // The buttons still have their own numbers.
    await demo.getByRole('button', { name: 'Whole image' }).click();
    await expect(cells).toHaveText(['0.00', '0.00', '1.00', '1.00']);
  });

  test('the filter demo works out the color that the GPU draws', async ({ page }) => {
    const demo = figure(page, 'filter');
    const mix = demo.locator('[data-mix]');
    const point = demo.getByRole('button', { name: /^Point,/ });
    async function expectSameColor() {
      const [x, y] = (await point.getAttribute('aria-label'))!.match(/\d+/g)!.map(Number);
      const said = (await mix.textContent())!.match(/\d+/g)!.map(Number);
      // A quarter of a unit further, the middle of a pixel, which can be off by a little.
      const [drawn] = await colorsAt(page, '[data-figure="filter"] canvas', [[x!, y!]]);
      said.forEach((value, k) => expect(Math.abs(drawn![k]! - value)).toBeLessThanOrEqual(6));
    }
    await expect(mix).toHaveText('A mix of red and blue: 209, 58, 103.');
    await expect(demo.locator('[data-share]')).toHaveText(['15%', '55%', '7%', '23%']);
    await expectSameColor();
    await point.focus();
    for (const key of ['ArrowDown', 'ArrowDown', 'Shift+ArrowRight', 'Shift+ArrowUp']) {
      await page.keyboard.press(key);
      await expectSameColor();
    }
    // In the corner, all four neighbors are the same texel.
    for (let i = 0; i < 9; i++) {
      await page.keyboard.press('Shift+ArrowLeft');
      await page.keyboard.press('Shift+ArrowUp');
    }
    await expect(mix).toHaveText('Only blue: 144, 194, 255.');

    await demo.getByRole('radio', { name: 'nearest' }).check({ force: true });
    await expect(demo.locator('[data-share]')).toHaveText(['100%', '–', '–', '–']);
    await expect(demo.locator('[data-place]').first()).toHaveText('Nearest');
    await page.locator('body').press('Tab');
    await point.focus();
    for (let i = 0; i < 4; i++) await page.keyboard.press('Shift+ArrowRight');
    for (let i = 0; i < 3; i++) await page.keyboard.press('Shift+ArrowDown');
    await expect(mix).toHaveText('Only red: 214, 48, 92.');
  });

  test('the shrink demo only stays even with mipmaps', async ({ page }) => {
    const demo = figure(page, 'shrink');
    const slider = demo.getByRole('slider');
    const used = demo.locator('li.used');
    await expect(used).toHaveText([/2: 64/, /3: 32/]);
    // The wall between the left window and the door. Without mipmaps, bricks and mortar are
    // single pixels with very different colors.
    const spread = async (id: string) => {
      const points = Array.from({ length: 12 }, (_, i): [number, number] => [
        ((16 + 14.5 + (i % 2)) / 72) * 200,
        ((16 + 19.5 + Math.floor(i / 2)) / 72) * 200,
      ]);
      const greens = (await colorsAt(page, `[data-sampler="${id}"]`, points)).map((c) => c[1]!);
      return Math.max(...greens) - Math.min(...greens);
    };
    await expect.poll(() => spread('mipmaps')).toBeLessThan(60);
    expect(await spread('nearest')).toBeGreaterThan(100);
    await slider.fill('32');
    await expect(used).toHaveText([/3: 32/]);
    await expect(demo.locator('[data-status]')).toContainText('exactly 1 texel');
    await slider.fill('4');
    await expect(used).toHaveText([/6: 4/]);
  });

  test('the program so far is shown, and draws the image', async ({ page }) => {
    const shown = await page
      .locator('.listing')
      .evaluateAll((all) =>
        all.map((listing) =>
          [...listing.querySelectorAll('pre')].map((pre) => pre.textContent).join('\n'),
        ),
      );
    expect(shown).toEqual([joinLines(PROGRAM_SO_FAR), joinLines(SHADERS_SO_FAR)]);
    // The middle of every texel, which is 10 logical pixels wide.
    const middles = Array.from({ length: 128 }, (_, i): [number, number] => [
      25 + (i % 16) * 10,
      25 + Math.floor(i / 16) * 10,
    ]);
    const expected = [...texelsOf(ICONS).data];
    await expect
      .poll(async () => (await pixelsAt(page, '[data-figure="so-far"] canvas', middles)).flat())
      .toEqual(expected);
    expect(
      await pixelsAt(page, '[data-figure="so-far"] canvas', [[18, 60], [182, 60], [100, 102]]),
    ).toEqual([BACKGROUND, BACKGROUND, BACKGROUND]);
  });

  test('exercise can be solved one step at a time, and explains mistakes', async ({ page }) => {
    const exercise = figure(page, 'exercise');
    const program = exercise.getByLabel('Program');
    const shaders = exercise.getByLabel('Shaders');
    const verdict = exercise.locator('[data-verdict]');
    await expect(program).toHaveValue(STARTER_PROGRAM);
    await expect(verdict).toContainText('Every pixel has the same color');
    await shaders.fill(TARGET_WGSL);
    await expect(verdict).toContainText('The whole image is there');

    const linear = (source: string) =>
      source.replace('createSampler()', 'createSampler({ magFilter: "linear" })');
    const half = (source: string) => source.replaceAll(', 0.0, ', ', 0.5, ');
    const taller = (source: string) => source.replaceAll(', 100, ', ', 180, ');
    const cases: [string, string][] = [
      [half(STARTER_PROGRAM), 'it’s squashed'],
      [taller(STARTER_PROGRAM), 'still shows the whole image'],
      [linear(PROGRAM), 'make its texels crisp'],
      [
        PROGRAM.replaceAll(', 1.0, ', ', 9.9, ').replaceAll(', 0.5, ', ', 1.0, ').replaceAll('9.9', '0.5'),
        'mirrored',
      ],
      [PROGRAM.replaceAll(', 0.5, ', ', 0.0, ').replaceAll(', 1.0, ', ', 0.5, '), 'the other half'],
      [PROGRAM.replaceAll(', 180, ', ', 150, '), 'isn’t where the target’s is'],
      [PROGRAM.replaceAll(', 0.5, ', ', 0.75, '), 'wrong part of the image, or a corner'],
      [PROGRAM.replace('\n\ndrawFrame();', ''), 'never drew'],
    ];
    for (const [source, hint] of cases) {
      await program.fill(source);
      await expect(verdict, hint).toContainText(hint);
    }
    await expect(exercise.locator('[data-errors]')).toBeEmpty();

    await program.fill(PROGRAM);
    await expect(verdict).toContainText('Solved');
    await exercise.getByRole('button', { name: 'Start over' }).click();
    await expect(verdict).toContainText('Every pixel has the same color');
    await expect(shaders).toHaveValue(STARTER_WGSL);
  });

  test('everything the lesson suggests next does what it says', async ({ page }) => {
    const exercise = figure(page, 'exercise');
    const program = exercise.getByLabel('Program');
    const shaders = exercise.getByLabel('Shaders');
    const verdict = exercise.locator('[data-verdict]');
    const message = exercise.locator('[data-errors]');
    /** The lesson's own code blocks, so that the page and this test can't drift apart. */
    const blocks = (
      await page
        .locator('details:has(summary:text-is("Solutions")) pre')
        .evaluateAll((all) => all.map((pre) => pre.textContent!))
    ).map((text) => text.trim());
    const [gray, corners, green] = blocks as [string, string, string];
    const LIST = /const vertices = [^]*?\]\);/;
    async function solve() {
      await shaders.fill(TARGET_WGSL);
      await program.fill(PROGRAM);
      await expect(verdict).toContainText('Solved');
    }
    async function run(source: string, points: [number, number][]) {
      await program.fill(source);
      await expect(verdict).toContainText('different from the target');
      await expect(message).toBeEmpty();
      return pixelsAt(page, '[data-output]', points);
    }

    // 1. Gray.
    await solve();
    await shaders.fill(TARGET_WGSL.replace('return textureSample(image, imageSampler, uv);', gray));
    await expect(verdict).toContainText('different from the target');
    const [heart] = await pixelsAt(page, '[data-output]', [[100, 110]]);
    expect(heart).toEqual([118, 118, 118, 255]);

    // 2. The yellow edge, in a row where the heart's own first texel is blue.
    await solve();
    const smooth = PROGRAM.replace('createSampler()', 'createSampler({ magFilter: "linear" })');
    const edge: [number, number][] = [[21, 30]];
    const [[, , bleeding]] = (await run(smooth, edge)) as [number[]];
    expect(bleeding).toBeLessThan(200);
    await solve();
    const [clean] = (await run(smooth.replace(LIST, corners), edge)) as [number[]];
    // Linear filtering may round by one.
    clean.forEach((value, k) => expect(Math.abs(value - BLUE[k]!)).toBeLessThanOrEqual(1));

    // 3. The green level: gone at 20 logical pixels, and all there is at 10.
    await solve();
    const twoLevels = PROGRAM.replace(
      'size: [16, 8],',
      'size: [16, 8],\n  mipLevelCount: 2,',
    ).replace('const sampler', `${green}\n\nconst sampler`);
    const list = LIST.exec(PROGRAM)![0];
    const sized = (end: number) =>
      twoLevels.replace(list, list.replaceAll('180', String(end)));
    const [large] = await run(sized(40), [[31, 31]]);
    expect(large).toEqual(RED);
    await solve();
    expect(await run(sized(30), [[24, 24], [28, 28]])).toEqual([GREEN, GREEN]);
  });

  test('the text shows the code that the page runs', async ({ page }) => {
    const js = squash((await codeBlocks(page, 'js')).join('\n'));
    const soFar = joinLines(PROGRAM_SO_FAR);
    for (const part of [
      /const vertices = [^]*?\]\);/,
      /const cornerLayout = [^]*?\n\};/,
      /const icons = [^]*?const texels = [^]*?\n\);/,
      /const texture = [^]*?\n\);/,
      /const sampler = .*/,
      /const bindGroup = [^]*?\n\}\);/,
    ]) {
      expect(js).toContain(squash(part.exec(soFar)![0]));
    }
    expect(js).toContain(squash(/const vertices = [^]*?\]\);/.exec(PROGRAM)![0]));
    expect(squash((await codeBlocks(page, 'wgsl')).join('\n'))).toContain(squash(TARGET_WGSL));
  });

  test('the text’s other code works', async ({ page }) => {
    const blocks = await codeBlocks(page, 'js');
    const find = (text: string) => blocks.find((block) => block.includes(text))!;
    const [halveCode, levelsCode, mipSampler, photo, repeat] = [
      find('function halve'),
      find('mipLevelCount: 9'),
      find('mipmapFilter: "linear"'),
      find('createImageBitmap'),
      find('addressModeU'),
    ];

    // The function agrees with the renderer's.
    const image = {
      width: 8,
      height: 8,
      data: new Uint8Array(Array.from({ length: 256 }, (_, i) => (i * 97) % 256)),
    };
    const lesson = new Function(`${halveCode}\nreturn halve;`)() as (
      texels: Uint8Array,
      size: number,
    ) => Uint8Array;
    expect([...lesson(image.data, 8)]).toEqual([...halve(image).data]);

    const exercise = figure(page, 'exercise');
    const shaders = exercise.getByLabel('Shaders');
    const program = exercise.getByLabel('Program');
    const verdict = exercise.locator('[data-verdict]');
    async function run(source: string, wgsl = TARGET_WGSL) {
      // Solved in between, so that each verdict is a new one.
      await shaders.fill(TARGET_WGSL);
      await program.fill(PROGRAM);
      await expect(verdict).toContainText('Solved');
      await shaders.fill(wgsl);
      await program.fill(source);
      await expect(verdict).toContainText('different from the target');
      await expect(exercise.locator('[data-errors]')).toBeEmpty();
    }
    const TEXTURE = /const icons = [^]*?createSampler\(\);/;
    // Stripes of black and white, one texel wide, turn gray.
    const stripes = `const photoTexels = new Uint8Array(256 * 256 * 4)
      .map((_, i) => (i % 4 === 3 || (i >> 2) % 2 ? 255 : 0));`;
    await run(
      PROGRAM.replace(TEXTURE, `${stripes}\n${halveCode}\n${levelsCode}\n${mipSampler}`),
    );
    const [[red]] = (await pixelsAt(page, '[data-output]', [[100, 100]])) as [number[]];
    expect(Math.abs(red! - 128)).toBeLessThanOrEqual(2);

    await page.route('**/photo.jpg', async (route) =>
      route.fulfill({
        path: 'src/lessons/uniforms/fallback-so-far.png',
        headers: { 'content-type': 'image/png' },
      }),
    );
    await run(PROGRAM.replace(TEXTURE, `${photo}\n${repeat}`));

    // Showing the UVs as a color.
    const debug = (await codeBlocks(page, 'wgsl')).find((block) => block.includes('vec4f(uv, 0.0'))!;
    await run(
      `${joinLines(PROGRAM_SO_FAR)} `,
      TARGET_WGSL.replace('return textureSample(image, imageSampler, uv);', debug),
    );
    const near = await pixelsAt(page, '[data-output]', [[21, 21], [179, 21], [21, 99]]);
    expect(near.map((color) => color.slice(0, 2).map((v) => Math.round(v / 255)))).toEqual([
      [0, 0],
      [1, 0],
      [0, 1],
    ]);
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
  await figure(page, 'filter').getByRole('radio', { name: 'nearest' }).tap();
  await expect(figure(page, 'filter').locator('[data-share]').first()).toHaveText('100%');

  const client = await context.newCDPSession(page);
  const corner = figure(page, 'part').getByRole('button', { name: /^Corner B,/ });
  await corner.scrollIntoViewIfNeeded();
  const before = (await corner.getAttribute('aria-label'))!;
  const box = (await corner.boundingBox())!;
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', distance?: number) =>
    client.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: distance === undefined ? [] : [{ x: box.x + 16, y: box.y + 16 + distance }],
    });
  await touch('touchStart', 0);
  for (const distance of [-20, -30, -40]) await touch('touchMove', distance);
  await touch('touchEnd');
  await expect(corner).not.toHaveAccessibleName(before);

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
