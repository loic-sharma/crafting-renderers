import { expect, test, type Page } from '@playwright/test';
import { joinLines } from '../src/components/program-lines';
import { layoutOf, TYPES, type FieldType } from '../src/lessons/uniforms/layout';
import {
  COLOR_WGSL,
  PROGRAM,
  PROGRAM_SO_FAR,
  SHADERS_SO_FAR,
  STARTER_PROGRAM,
  STARTER_WGSL,
  TARGET_WGSL,
} from '../src/lessons/uniforms/program';

const LESSON = 'lessons/uniforms/';
const FIGURES = ['move', 'so-far', 'exercise'];
const figure = (page: Page, name: string) => page.locator(`[data-figure="${name}"]`);

async function openLesson(page: Page) {
  await page.goto(LESSON);
  for (const name of FIGURES) {
    await expect(figure(page, name)).toHaveAttribute('data-state', 'ready');
  }
}

/** Reads some pixels of a 2D canvas. Positions go from 0 to 1. */
const pixelsAt = (page: Page, selector: string, points: [number, number][]) =>
  page.locator(selector).evaluate((element, at) => {
    const { width, height } = element as HTMLCanvasElement;
    const copy = new OffscreenCanvas(width, height).getContext('2d', { willReadFrequently: true })!;
    copy.drawImage(element as HTMLCanvasElement, 0, 0);
    return at.map(([x, y]) => [
      ...copy.getImageData(Math.floor(x * width), Math.floor(y * height), 1, 1).data,
    ]);
  }, points);

const BACKGROUND = [237, 240, 245, 255];
const PURPLE = [107, 69, 199, 255];
const GREEN = [26, 153, 102, 255];
/** Inside each of the target's triangles, away from the other one. */
const INSIDE_BOTH: [number, number][] = [
  [0.35, 0.5],
  [0.65, 0.8],
];

test('the layout explorer agrees with the GPU', async ({ page }) => {
  await page.goto(LESSON);
  const types = Object.keys(TYPES) as FieldType[];
  const cases = types.flatMap((a) =>
    types.flatMap((b) =>
      types.map((c) => {
        const fields = [a, b, c];
        return { fields, ...layoutOf(fields), counts: fields.map((type) => TYPES[type].size / 4) };
      }),
    ),
  );
  const results = await page.evaluate(async (all) => {
    const adapter = await navigator.gpu.requestAdapter();
    const device = await adapter!.requestDevice();
    // Every number in the buffer is its own index, so reading one tells where it is.
    const uniforms = device.createBuffer({
      size: 64,
      usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    });
    device.queue.writeBuffer(uniforms, 0, Float32Array.from({ length: 16 }, (_, i) => i));
    return Promise.all(
      all.map(async ({ fields, counts, size }) => {
        const reads = counts.flatMap((count, i) =>
          Array.from({ length: count }, (_, k) => `s.f${i}${count > 1 ? `[${k}]` : ''}`),
        );
        const module = device.createShaderModule({
          code: `struct S { ${fields.map((type, i) => `f${i}: ${type},`).join(' ')} }
            @group(0) @binding(0) var<uniform> s: S;
            @group(0) @binding(1) var<storage, read_write> out: array<f32>;
            @compute @workgroup_size(1) fn main() {
              ${reads.map((read, i) => `out[${i}] = ${read};`).join('\n')}
            }`,
        });
        const pipeline = device.createComputePipeline({ layout: 'auto', compute: { module } });
        const out = device.createBuffer({
          size: 48,
          usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC,
        });
        const copy = device.createBuffer({
          size: 48,
          usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST,
        });
        const bind = (bytes: number) => {
          device.pushErrorScope('validation');
          const group = device.createBindGroup({
            layout: pipeline.getBindGroupLayout(0),
            entries: [
              { binding: 0, resource: { buffer: uniforms, size: bytes } },
              { binding: 1, resource: { buffer: out } },
            ],
          });
          return { group, error: device.popErrorScope() };
        };
        const tooSmall = bind(size - 4);
        const { group, error } = bind(size);
        const encoder = device.createCommandEncoder();
        const pass = encoder.beginComputePass();
        pass.setPipeline(pipeline);
        pass.setBindGroup(0, group);
        pass.dispatchWorkgroups(1);
        pass.end();
        encoder.copyBufferToBuffer(out, 0, copy, 0, 48);
        device.queue.submit([encoder.finish()]);
        await copy.mapAsync(GPUMapMode.READ);
        return {
          read: [...new Float32Array(copy.getMappedRange())].slice(0, reads.length),
          fits: (await error) === null,
          smallerFits: (await tooSmall.error) === null,
        };
      }),
    );
  }, cases);
  expect(results).toHaveLength(64);
  results.forEach((result, i) => {
    const { fields, offsets, counts } = cases[i]!;
    const read = offsets.flatMap((offset, f) =>
      Array.from({ length: counts[f]! }, (_, k) => offset / 4 + k),
    );
    expect(result, fields.join()).toEqual({ read, fits: true, smallerFits: false });
  });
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

  test('moving or recoloring the star writes only that uniform', async ({ page }) => {
    const demo = figure(page, 'move');
    const count = demo.locator('[data-count]');
    const changed = demo.locator('.changed span');
    /** The color on screen, from a screenshot, since a WebGPU canvas reads back as empty. */
    async function colorAt(x: number, y: number) {
      const png = await demo.locator('canvas').screenshot({ style: '.drag-point { opacity: 0 }' });
      return page.evaluate(
        async ([source, u, v]) => {
          const image = await createImageBitmap(await (await fetch(source)).blob());
          const copy = new OffscreenCanvas(image.width, image.height).getContext('2d')!;
          copy.drawImage(image, 0, 0);
          return [...copy.getImageData(u * image.width, v * image.height, 1, 1).data];
        },
        [`data:image/png;base64,${png.toString('base64')}`, x, y] as const,
      );
    }
    await expect(count).toHaveText('The vertex buffer was written once. So was the uniform buffer.');
    await expect(changed).toHaveCount(0);
    await expect.poll(() => colorAt(0.35, 0.4)).toEqual(PURPLE);

    const star = demo.getByRole('button', { name: /^Star,/ });
    await expect(star).toHaveAccessibleName('Star, x −0.3, y 0.2');
    await star.focus();
    for (let i = 0; i < 3; i++) await page.keyboard.press('Shift+ArrowRight');
    await expect(star).toHaveAccessibleName('Star, x 0.45, y 0.2');
    await expect(changed).toHaveText(['0.45', '0.2']);
    await expect(count).toHaveText(
      'The vertex buffer was written once. The uniform buffer was written 4 times. The last write replaced 8 bytes.',
    );
    await expect.poll(() => colorAt(0.725, 0.4)).toEqual(PURPLE);
    expect(await colorAt(0.35, 0.4)).toEqual([255, 255, 255, 255]);

    await demo.getByLabel('Color').fill('#00ff33');
    await expect(changed).toHaveText(['0', '1', '0.2', '1']);
    await expect(count).toContainText('written 5 times. The last write replaced 16 bytes.');
    await expect.poll(() => colorAt(0.725, 0.4)).toEqual([0, 255, 51, 255]);

    await star.scrollIntoViewIfNeeded();
    const box = (await star.boundingBox())!;
    await page.mouse.move(box.x + 16, box.y + 16);
    await page.mouse.down();
    await page.mouse.move(box.x - 2000, box.y - 2000, { steps: 3 });
    await page.mouse.up();
    await expect(star).toHaveAccessibleName('Star, x −1, y 1');
  });

  test('the layout explorer shows gaps, and its puzzle can be solved', async ({ page }) => {
    const demo = page.locator('#figure-layout');
    const summary = demo.locator('[data-summary]');
    const starts = demo.locator('.start');
    await expect(summary).toHaveText(
      'a starts at byte 0, b starts at byte 16, c starts at byte 32. The struct takes 48 bytes, and 20 of them are padding.',
    );
    await expect(starts).toHaveText(['0', '16', '32']);
    await demo.getByLabel('b:').selectOption('f32');
    await demo.getByLabel('c:').selectOption('vec4f');
    await expect(summary).toContainText('The struct takes 32 bytes, and 4 of them are padding.');
    await expect(demo.locator('.cell')).toHaveText(
      ['a.x', 'a.y', 'b', '', 'c.x', 'c.y', 'c.z', 'c.w'],
    );
    // What the text says about vec3f.
    await demo.getByLabel('a:').selectOption('f32');
    await demo.getByLabel('b:').selectOption('vec3f');
    await expect(summary).toContainText('b starts at byte 16');
    await demo.getByLabel('a:').selectOption('vec3f');
    await demo.getByLabel('b:').selectOption('f32');
    await expect(summary).toContainText('b starts at byte 12');
  });

  test('the program so far is shown, and draws a moved triangle', async ({ page }) => {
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
        [0.65, 0.4],
        [0.35, 0.65],
      ]);
    await expect.poll(pixels).toEqual([PURPLE, BACKGROUND]);
  });

  test('exercise can be solved one step at a time', async ({ page }) => {
    const exercise = figure(page, 'exercise');
    const program = exercise.getByLabel('Program');
    const shaders = exercise.getByLabel('Shaders');
    const verdict = exercise.locator('[data-verdict]');
    await expect(program).toHaveValue(STARTER_PROGRAM);
    await expect(verdict).toContainText('The purple triangle isn’t the target’s yet');

    const oneDraw = PROGRAM.replace('  pass.setBindGroup(0, bindGroup2);\n  pass.draw(3);\n', '');
    await program.fill(oneDraw);
    await shaders.fill(TARGET_WGSL);
    await expect(verdict).toContainText('The green one is missing');
    await program.fill(PROGRAM.replace('0.75, // scale', '0.5, // scale'));
    await expect(verdict).toContainText('Check the second triangle’s numbers');
    await program.fill(PROGRAM.replace('bindGroup);\n  pass.draw', 'bindGroup2);\n  pass.draw'));
    await expect(verdict).toContainText('Only the green triangle shows');
    await program.fill(PROGRAM);
    await expect(verdict).toContainText('Solved');
    await expect(exercise.locator('[data-errors]')).toBeEmpty();
    expect(await pixelsAt(page, '[data-output]', INSIDE_BOTH)).toEqual([PURPLE, GREEN]);

    // The solution's other place for the scale.
    await shaders.fill(
      TARGET_WGSL.replace('  scale: f32,\n', '').replace('vec4f,\n}', 'vec4f,\n  scale: f32,\n}'),
    );
    await program.fill(
      PROGRAM.replace(/(\S+), \/\/ scale\n  0, \/\/ padding\n(.*)/g, '0, 0,\n$2\n  $1, 0, 0, 0,'),
    );
    await expect(verdict).toContainText('Solved');

    await exercise.getByRole('button', { name: 'Start over' }).click();
    await expect(program).toHaveValue(STARTER_PROGRAM);
    await expect(shaders).toHaveValue(STARTER_WGSL);
    await expect(verdict).toContainText('The purple triangle isn’t the target’s yet');
  });

  test('everything the lesson suggests next does what it says', async ({ page }) => {
    const exercise = figure(page, 'exercise');
    const program = exercise.getByLabel('Program');
    const shaders = exercise.getByLabel('Shaders');
    const verdict = exercise.locator('[data-verdict]');
    const message = exercise.locator('[data-errors]');
    /** The lesson's own code blocks, so that the page and this test can't drift apart. */
    const blocksIn = async (summary: string) =>
      (
        await page
          .locator(`details:has(summary:text-is("${summary}")) pre`)
          .evaluateAll((all) => all.map((pre) => pre.textContent!))
      ).map((text) => text.trim());
    const listOf = (name: string) =>
      new RegExp(`const ${name} = new Float32Array[^]*?\\]\\);`).exec(PROGRAM)![0];
    async function solve() {
      await program.fill(PROGRAM);
      await shaders.fill(TARGET_WGSL);
      await expect(verdict).toContainText('Solved');
      await expect(message).toBeEmpty();
    }
    await solve();

    // The offset and color without padding between them, from the text.
    const unpadded = PROGRAM.replace(/  0, \/\/ padding\n/g, '').replace(/.*\/\/ scale\n/g, '');
    await shaders.fill(COLOR_WGSL);
    await program.fill(unpadded);
    await expect(message).toContainText('24');
    await expect(message).toContainText('32');

    // 1. Color first.
    await solve();
    const [colorFirst, third, drawThird] = (await blocksIn('Solutions')) as [string, string, string];
    const reordered = colorFirst.split('\n');
    const second = listOf('uniforms2').split('\n');
    const [head, offset, scale, padding, color, tail] = second;
    const both = PROGRAM.replace(listOf('uniforms'), colorFirst).replace(
      listOf('uniforms2'),
      [head, color, offset, scale, padding, tail].join('\n'),
    );
    expect(reordered).toHaveLength(6);
    await shaders.fill(
      TARGET_WGSL.replace('  color: vec4f,\n', '').replace('Draw {\n', 'Draw {\n  color: vec4f,\n'),
    );
    await expect(verdict).toContainText('different from the target');
    await program.fill(both);
    await expect(verdict).toContainText('Solved');
    await program.fill(both.replace(/  0, \/\/ padding\n/g, ''));
    await expect(message).toContainText('28');

    // 2. Writing between the draws.
    await solve();
    await program.fill(
      PROGRAM.replace(
        '  pass.setBindGroup(0, bindGroup2);',
        '  device.queue.writeBuffer(uniformBuffer, 0, uniforms2);',
      ),
    );
    await expect(verdict).toContainText('different from the target');
    await expect(message).toBeEmpty();
    expect(await pixelsAt(page, '[data-output]', INSIDE_BOTH)).toEqual([BACKGROUND, GREEN]);

    // 3. One buffer, from the text, then a third triangle.
    await solve();
    const jsBlocks = await page
      .locator('pre.astro-code[data-language="js"]')
      .evaluateAll((all) => all.map((pre) => pre.textContent!));
    const at = jsBlocks.findIndex((block) => block.startsWith('const bigBuffer'));
    const bigBuffer = `${jsBlocks[at]}\n${jsBlocks[at + 1]}`;
    const start = PROGRAM.indexOf(listOf('uniforms'));
    const shared = [
      PROGRAM.slice(0, start),
      listOf('uniforms'),
      listOf('uniforms2'),
      bigBuffer,
      PROGRAM.slice(PROGRAM.indexOf('function drawFrame')),
    ].join('\n');
    await program.fill(shared.replaceAll('256', '32'));
    await expect(message).toContainText('256');
    await program.fill(shared);
    await expect(message).toBeEmpty();
    await expect(verdict).toContainText('Solved');
    await program.fill(
      shared
        .replace('256 * 2', '256 * 3')
        .replace('function drawFrame', `${third}\nfunction drawFrame`)
        .replace('  pass.end();', `${drawThird}\n  pass.end();`),
    );
    await expect(verdict).toContainText('different from the target');
    await expect(message).toBeEmpty();
    expect(await pixelsAt(page, '[data-output]', [...INSIDE_BOTH, [0.75, 0.22]])).toEqual([
      PURPLE,
      GREEN,
      [255, 204, 51, 255],
    ]);

    // Asking for the GPU's own alignment.
    await solve();
    const [limits] = await blocksIn('Is it always 256?');
    await program.fill(PROGRAM.replace(/const device = .*/, limits!));
    await expect(message).toBeEmpty();
    await expect(verdict).toContainText('Solved');

    // Moving the triangle, from the text.
    const move = jsBlocks.find((block) => block.includes('drawFrame();'))!;
    await program.fill(PROGRAM + move);
    await expect(verdict).toContainText('different from the target');
    await expect(message).toBeEmpty();
    expect(await pixelsAt(page, '[data-output]', [[0.25, 0.7]])).toEqual([PURPLE]);
    await solve();

    // Two groups, from the text: one for the frame and one for each draw.
    const [groups] = await blocksIn('Why are bindings in groups?');
    await shaders.fill(
      TARGET_WGSL.replace(/@group.*/, groups!)
        .replace(/draw\.scale \+ draw\.offset/, 'screenSize + offset')
        .replace('return draw.color', 'return vec4f(1.0)'),
    );
    await program.fill(
      PROGRAM.replace(
        '  pass.setBindGroup(0, bindGroup);',
        `  const group1 = device.createBindGroup({
    layout: pipeline.getBindGroupLayout(1),
    entries: [{ binding: 0, resource: { buffer: uniformBuffer } }],
  });
  pass.setBindGroup(1, group1);
  pass.setBindGroup(0, bindGroup);`,
      ),
    );
    await expect(verdict).toContainText('different from the target');
    await expect(message).toBeEmpty();
    await solve();

    // The layout written by hand.
    const [byHand] = await blocksIn('When is \\"auto\\" not enough?');
    await program.fill(
      PROGRAM.replace('const pipeline =', `${byHand}\nconst pipeline =`)
        .replace('layout: "auto"', 'layout: pipelineLayout')
        .replaceAll('pipeline.getBindGroupLayout(0)', 'groupLayout'),
    );
    await expect(message).toBeEmpty();
    await expect(verdict).toContainText('Solved');
  });

  test('the text shows the code that the page runs', async ({ page }) => {
    const squash = (text: string) => text.replace(/\s+/g, ' ');
    const code = async (language: string) =>
      squash(
        (await page.locator(`pre.astro-code[data-language="${language}"]`).allTextContents()).join(
          '\n',
        ),
      );
    const js = await code('js');
    const soFar = joinLines(PROGRAM_SO_FAR);
    for (const part of [
      /const uniforms = [^]*?writeBuffer\(uniformBuffer.*/.exec(soFar)![0].replace('\n\n', '\n'),
      /const bindGroup = [^]*?\n\}\);/.exec(soFar)![0],
      /  pass\.setPipeline[^]*?draw\(3\);/.exec(soFar)![0],
      /const uniforms = [^]*?\]\);/.exec(PROGRAM)![0],
      /const uniforms2 = [^]*?\]\);/.exec(PROGRAM)![0],
      /const uniformBuffer2 = [^]*?\n\nconst bindGroup2 = [^]*?\n\}\);/.exec(PROGRAM)![0],
    ]) {
      expect(js).toContain(squash(part).trim());
    }
    expect(await code('wgsl')).toContain(squash(COLOR_WGSL).trim());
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
  const star = figure(page, 'move').getByRole('button', { name: /^Star,/ });
  await star.scrollIntoViewIfNeeded();
  const before = (await star.getAttribute('aria-label'))!;
  const box = (await star.boundingBox())!;
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', distance?: number) =>
    client.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: distance === undefined ? [] : [{ x: box.x + 16, y: box.y + 16 + distance }],
    });
  await touch('touchStart', 0);
  for (const distance of [20, 40, 60]) await touch('touchMove', distance);
  await touch('touchEnd');
  await expect(star).not.toHaveAccessibleName(before);

  const exercise = figure(page, 'exercise');
  await exercise.getByLabel('Program').tap();
  await exercise.getByLabel('Program').fill(PROGRAM);
  await exercise.getByLabel('Shaders').fill(TARGET_WGSL);
  await expect(exercise.locator('[data-verdict]')).toContainText('Solved');
  await context.close();
});

test('images appear without WebGPU, and the layout explorer still works', async ({ page }) => {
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
  const layout = page.locator('#figure-layout');
  await layout.getByLabel('a:').selectOption('vec4f');
  await expect(layout.locator('[data-summary]')).toContainText('b starts at byte 16');
});
