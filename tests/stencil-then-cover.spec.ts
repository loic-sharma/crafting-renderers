import { expect, test, type Page } from '@playwright/test';

const LESSON = 'lessons/stencil-then-cover/';
const SOLUTION = `
  stencilFront: { compare: "always", passOp: "increment-wrap" },
  stencilBack: { compare: "always", passOp: "decrement-wrap" },
  cover: { compare: "not-equal", passOp: "replace" },`;

const figure = (page: Page, name: string) => page.locator(`[data-figure="${name}"]`);

/** Compares a canvas's pixels before and after `action`. */
async function changes(page: Page, selector: string, action: () => Promise<unknown>) {
  const shot = () => page.locator(selector).screenshot();
  const before = await shot();
  await action();
  await page.waitForTimeout(100);
  return !before.equals(await shot());
}

test.describe('renderer against Canvas 2D', () => {
  /**
   * Fills the same paths with both and counts the pixels that differ, ignoring
   * any within 1.5 pixels of an outline, where antialiasing may vary.
   */
  function compare(
    page: Page,
    options: { scene: string[]; rule: 'nonzero' | 'evenodd'; jitter?: number; leak?: boolean },
  ) {
    return page.evaluate(async ({ scene, rule, jitter = 0, leak = false }) => {
      const load = (path: string) => import(/* @vite-ignore */ new URL(path, location.href).href);
      const { Renderer } = await load('src/renderer/renderer.ts');
      const { fanTriangles, toSvgPath } = await load('src/renderer/path.ts');
      const { FILL_STATES } = await load('src/renderer/stencil-state.ts');
      const shapes = await load('src/lessons/stencil-then-cover/shapes.ts');

      const adapter = await navigator.gpu.requestAdapter();
      const device = await adapter!.requestDevice();
      const errors: string[] = [];
      device.addEventListener('uncapturederror', (e) => errors.push(e.error.message));
      const format = navigator.gpu.getPreferredCanvasFormat();
      const PIXELS = 800;
      const canvas = new OffscreenCanvas(PIXELS, PIXELS);
      const context = canvas.getContext('webgpu')!;
      context.configure({ device, format, alphaMode: 'premultiplied' });

      let seed = 7;
      const random = () => ((seed = (seed * 48271) % 2147483647) / 2147483647 - 0.5) * 2;
      const paths = scene.map((name) => {
        if (name === 'pentagram') return shapes.pentagram();
        if (name === 'letterA') return shapes.letterA();
        if (name === 'filledDonut') {
          const [outer, inner] = shapes.SHAPES.donut();
          return [outer, shapes.reverse(inner)];
        }
        return shapes.SHAPES[name]();
      });
      for (const anchor of paths.flat(2)) {
        anchor.x += random() * jitter;
        anchor.y += random() * jitter;
      }
      const colors = [
        [0.42, 0.27, 0.78, 0.65],
        [0.05, 0.6, 0.42, 0.65],
        [0.9, 0.3, 0.1, 0.5],
      ];

      const renderer = new Renderer(device, format);
      const state = FILL_STATES[rule];
      const pipelines = leak
        ? renderer.createFillPipelines({ ...state, cover: { ...state.cover, passOp: 'keep' } })
        : rule;
      renderer.render(
        context.getCurrentTexture(),
        shapes.SIZE,
        paths.map((path, i) => ({ triangles: fanTriangles(path), color: colors[i], pipelines })),
      );
      const read = (draw: (c: OffscreenCanvasRenderingContext2D) => void) => {
        // This option draws on the CPU. GPU-drawn Canvas 2D fills have faint seams here.
        const c = new OffscreenCanvas(PIXELS, PIXELS).getContext('2d', {
          willReadFrequently: true,
        })!;
        draw(c);
        return c.getImageData(0, 0, PIXELS, PIXELS).data;
      };
      const actual = read((c) => c.drawImage(canvas, 0, 0));
      const expected = read((c) => {
        c.scale(PIXELS / shapes.SIZE, PIXELS / shapes.SIZE);
        paths.forEach((path, i) => {
          const [r, g, b, a] = colors[i]!;
          c.fillStyle = `rgb(${r! * 255} ${g! * 255} ${b! * 255} / ${a})`;
          c.fill(new Path2D(toSvgPath(path)), rule);
        });
      });

      const edges = read((c) => {
        const scale = PIXELS / shapes.SIZE;
        c.scale(scale, scale);
        c.lineWidth = 3 / scale;
        c.lineJoin = 'round'; // The default cuts sharp corners short.
        paths.forEach((path) => c.stroke(new Path2D(toSvgPath(path))));
      });

      const differs = (i: number) =>
        [0, 1, 2, 3].some((k) => Math.abs(actual[i + k]! - expected[i + k]!) > 4);
      let wrong = 0;
      let painted = 0;
      for (let i = 0; i < expected.length; i += 4) {
        if (expected[i + 3]! > 0) painted++;
        if (edges[i + 3] === 0 && differs(i)) wrong++;
      }
      device.destroy();
      return { wrong, painted, errors };
    }, options);
  }

  test.beforeEach(({ page }) => page.goto('./'));

  for (const rule of ['nonzero', 'evenodd'] as const) {
    test(`every shape, ${rule}`, async ({ page }) => {
      for (const shape of ['star', 'donut', 'filledDonut', 'loop', 'pentagram', 'letterA']) {
        const result = await compare(page, { scene: [shape], rule });
        expect(result, shape).toMatchObject({ wrong: 0, errors: [] });
        expect(result.painted, shape).toBeGreaterThan(10_000);
      }
    });

    test(`tangled points, ${rule}`, async ({ page }) => {
      for (const jitter of [40, 90, 150, 220]) {
        for (const shape of ['star', 'donut', 'loop']) {
          const result = await compare(page, { scene: [shape], rule, jitter });
          expect(result, `${shape} ±${jitter}`).toMatchObject({ wrong: 0, errors: [] });
        }
      }
    });

    test(`overlapping translucent paths, ${rule}`, async ({ page }) => {
      const scene = ['pentagram', 'loop', 'donut'];
      expect(await compare(page, { scene, rule })).toMatchObject({ wrong: 0, errors: [] });
      // The same check has to notice when the cover draw doesn't reset the stencil.
      const leaked = await compare(page, { scene, rule, leak: true });
      expect(leaked.wrong).toBeGreaterThan(1000);
    });
  }
});

test.describe('page', () => {
  let errors: string[];
  test.beforeEach(async ({ page }) => {
    errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => ['error', 'warning'].includes(m.type()) && errors.push(m.text()));
    await page.goto(LESSON);
    for (const name of ['flaw', 'star', 'rules', 'exercise']) {
      await expect(figure(page, name)).toHaveAttribute('data-state', 'ready');
    }
  });
  test.afterEach(() => expect(errors).toEqual([]));

  test('GPU stencil values match the explanation', async ({ page }) => {
    // The first star triangle is one-sided, so its color shows how the GPU saw it.
    const demo = figure(page, 'star');
    await demo.getByRole('slider').fill('1');
    const text = await demo.locator('[data-status]').textContent();
    const [r, , b] = await demo.locator('[data-stencil]').evaluate(async (canvas) => {
      const input = document.querySelector<HTMLInputElement>('[data-figure="star"] [data-step]')!;
      input.dispatchEvent(new Event('input')); // Draw now, so the canvas can be read below.
      const c = document.createElement('canvas').getContext('2d')!;
      const source = canvas as HTMLCanvasElement;
      c.canvas.width = c.canvas.height = source.width;
      c.drawImage(source, 0, 0);
      const { data } = c.getImageData(0, 0, source.width, source.width);
      for (let i = 0; i < data.length; i += 4) if (data[i + 3] === 255) return [...data.slice(i, i + 3)];
      return [0, 0, 0];
    });
    expect(r).not.toBe(b);
    expect(text).toContain(b! > r! ? 'it adds 1' : 'it subtracts 1');
  });

  test('demo works with the keyboard', async ({ page }) => {
    const demo = figure(page, 'star');
    const point = demo.getByRole('button', { name: /^Point 1,/ });
    await point.focus();
    expect(
      await changes(page, '[data-figure="star"] [data-color]', async () => {
        for (let i = 0; i < 4; i++) await page.keyboard.press('Shift+ArrowDown');
      }),
    ).toBe(true);
    await expect(point).toHaveAccessibleName('Point 1, x 200, y 130');

    await demo.getByRole('slider').focus();
    await page.keyboard.press('Home');
    await expect(demo.locator('[data-status]')).toContainText('every counter is 0');
    await page.keyboard.press('ArrowRight');
    await expect(demo.locator('[data-status]')).toContainText('triangle 1 of 8');
    await page.keyboard.press('End');
    await expect(demo.locator('[data-status]')).toContainText('Paint:');

    const rules = figure(page, 'rules');
    const flip = rules.getByRole('button', { name: 'Reverse inner ring' });
    await expect(flip).toBeVisible();
    await rules.getByRole('radio', { name: 'Donut' }).focus();
    await page.keyboard.press('ArrowRight');
    await expect(rules.getByRole('radio', { name: 'Loop' })).toBeChecked();
    await expect(flip).toBeHidden();
  });

  test('demo works with the mouse', async ({ page }) => {
    const demo = figure(page, 'rules');
    await expect(demo.locator('[data-probe]')).toContainText('+1 −1 = 0');
    expect(
      await changes(page, '[data-figure="rules"] [data-color]', () =>
        demo.getByRole('button', { name: 'Reverse inner ring' }).click(),
      ),
    ).toBe(true);
    await expect(demo.locator('[data-probe]')).toContainText('+2');
    expect(await changes(page, '[data-figure="rules"] [data-color]', () => demo.getByRole('radio', { name: 'Even-odd' }).click())).toBe(true);

    const point = demo.getByRole('button', { name: /^Point 1,/ });
    const box = (await point.boundingBox())!;
    await page.mouse.move(box.x + 16, box.y + 16);
    await page.mouse.down();
    await page.mouse.move(box.x + 76, box.y + 96, { steps: 4 });
    await page.mouse.up();
    await expect(point).not.toHaveAccessibleName('Point 1, x 200, y 40');
    await demo.getByRole('button', { name: 'Reset points' }).click();
    await expect(point).toHaveAccessibleName('Point 1, x 200, y 40');
  });

  test('play runs to the end', async ({ page }) => {
    const demo = figure(page, 'star');
    await demo.getByRole('button', { name: 'Play' }).click();
    await expect(demo.locator('[data-status]')).toContainText('triangle 1 of 8');
    await expect(demo.locator('[data-status]')).toContainText('Paint:', { timeout: 15_000 });
    await expect(demo.getByRole('button', { name: 'Play' })).toBeVisible();
  });

  test('exercise can be solved', async ({ page }) => {
    const exercise = figure(page, 'exercise');
    const state = exercise.getByLabel('Stencil state');
    const verdict = exercise.locator('[data-verdict]');
    await expect(verdict).toContainText('Not there yet');
    await state.fill(SOLUTION);
    await expect(verdict).toContainText('Solved');

    const wrongAnswers: [string, string, RegExp][] = [
      ['"replace"', '"keep"', /first path leave/],
      ['"decrement-wrap"', '"decrement-clamp"', /clamping/],
      ['"not-equal"', '"always"', /whole rectangle/],
    ];
    for (const [from, to, hint] of wrongAnswers) {
      await state.fill(SOLUTION.replace(from, to));
      await expect(verdict).toContainText(hint);
    }
    // The mirror image is a right answer too.
    await state.fill(
      SOLUTION.replace('increment', 'x').replace('decrement', 'increment').replace('x-', 'decrement-'),
    );
    await expect(verdict).toContainText('Solved');
  });

  test('editors color code as it is typed', async ({ page }) => {
    const exercise = figure(page, 'exercise');
    const shader = exercise.getByLabel(/Cover shader/);
    const colors = exercise.locator('[data-colors="wgsl"]');
    const code = `// if 1
fn wave(x: f32) -> vec4f { /* let
  "x" */ let y1 = 0x1Fu + 1.5e-3;
  return vec4f(sin(x), @a "open
}
/* unfinished <b>`;
    await shader.fill(code);
    const read = () =>
      colors.evaluate((el) => ({
        text: el.textContent,
        tokens: [...el.children].map((t) => `${t.className.slice(6)} ${t.textContent}`),
      }));
    expect(await read()).toEqual({
      text: code,
      tokens: [
        'comment // if 1',
        'keyword fn',
        'function wave',
        'type f32',
        'type vec4f',
        'comment /* let\n  "x" */',
        'keyword let',
        'number 0x1Fu',
        'number 1.5e-3',
        'keyword return',
        'type vec4f',
        'function sin',
        'attribute @a',
        'string "open',
        'comment /* unfinished <b>',
      ],
    });

    // The colored copy must stay exactly under the real text, also when scrolled.
    await shader.fill('a'.repeat(300));
    await shader.press('End');
    await shader.pressSequentially('bc');
    await expect
      .poll(() =>
        colors.evaluate((el) => {
          const editor = document.querySelector<HTMLElement>('[data-source="wgsl"]')!;
          const shift = editor.getBoundingClientRect().left - el.getBoundingClientRect().left;
          return editor.scrollLeft > 0 && Math.abs(shift - editor.scrollLeft) < 1;
        }),
      )
      .toBe(true);
    expect((await read()).text).toBe('a'.repeat(300) + 'bc');
    await exercise.getByRole('button', { name: 'Start over' }).click();
    await expect(colors).toContainText('fn fragmentMain');
    await expect(exercise.locator('[data-errors]')).toBeEmpty();
  });

  test('shader edits run live', async ({ page }) => {
    const exercise = figure(page, 'exercise');
    const shader = exercise.getByLabel(/Cover shader/);
    await exercise.getByLabel('Stencil state').fill(SOLUTION);
    await expect(exercise.locator('[data-verdict]')).toContainText('Solved');
    const code = await shader.inputValue();
    const stripes = `let stripe = step(0.5, fract((pixel.x + pixel.y) / 24.0));
      return draw.color * mix(0.4, 1.0, stripe);`;
    const changed = await changes(page, '[data-output]', async () => {
      await shader.fill(code.replace('return draw.color;', stripes));
      await page.waitForTimeout(700);
    });
    expect(changed).toBe(true);
    await expect(exercise.locator('[data-verdict]')).toContainText('Solved');
  });

  test('mistakes are explained and keep the last picture', async ({ page }) => {
    const exercise = figure(page, 'exercise');
    const state = exercise.getByLabel('Stencil state');
    const shader = exercise.getByLabel(/Cover shader/);
    const message = exercise.locator('[data-errors]');
    await state.fill(SOLUTION);
    await expect(exercise.locator('[data-verdict]')).toContainText('Solved');
    const code = await shader.inputValue();

    const breakAndCheck = async (editor: typeof state, text: string, expected: RegExp) => {
      const changed = await changes(page, '[data-output]', async () => {
        await editor.fill(text);
        await expect(message).toContainText(expected);
      });
      expect(changed).toBe(false);
    };
    await breakAndCheck(state, SOLUTION.replace('"always"', '"sometimes"'), /line 2: “sometimes”/);
    await breakAndCheck(state, SOLUTION.replace('{', ''), /line 2: Expected “{”/);
    await breakAndCheck(state, SOLUTION.replace('"always"', '"always'), /line 2: .*closing quote/);
    await breakAndCheck(state, '', /stencilFront is missing/);
    await state.fill(SOLUTION);
    await expect(message).toBeEmpty();

    // A compile error, then valid WGSL that doesn't fit the pipeline.
    await breakAndCheck(shader, code.replace('draw.color;', 'draw.colour;'), /line 12: .*colour/);
    await breakAndCheck(shader, code.replace('@binding(0)', '@binding(3)'), /Cover shader: /);
    await breakAndCheck(shader, code.replace('fn fragmentMain', '// fn'), /line \d+:/);
    await shader.fill(code);
    await expect(message).toBeEmpty();
    await expect(exercise.locator('[data-verdict]')).toContainText('Solved');
  });
});

test('demo and exercise work with touch', async ({ browser }) => {
  const context = await browser.newContext({
    hasTouch: true,
    isMobile: true,
    viewport: { width: 390, height: 844 },
  });
  const page = await context.newPage();
  await page.goto(LESSON);
  const demo = figure(page, 'rules');
  await expect(demo).toHaveAttribute('data-state', 'ready');
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
    'no sideways scrolling',
  ).toBe(390);

  await demo.locator('.segmented label', { hasText: 'Loop' }).tap();
  const point = demo.getByRole('button', { name: /^Point 2,/ });
  await point.scrollIntoViewIfNeeded();
  const box = (await point.boundingBox())!;
  const scroll = await page.evaluate(() => scrollY);
  const client = await context.newCDPSession(page);
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', distance?: number) =>
    client.send('Input.dispatchTouchEvent', {
      type,
      touchPoints:
        distance === undefined ? [] : [{ x: box.x + 16 - distance, y: box.y + 16 + distance }],
    });
  await touch('touchStart', 0);
  for (const distance of [15, 30, 45, 60]) await touch('touchMove', distance);
  await touch('touchEnd');
  await expect(point).not.toHaveAccessibleName('Point 2, x 300, y 150');
  expect(await page.evaluate(() => scrollY), 'dragging must not scroll').toBe(scroll);

  const exercise = figure(page, 'exercise');
  await exercise.getByLabel('Stencil state').tap();
  await exercise.getByLabel('Stencil state').fill(SOLUTION);
  await expect(exercise.locator('[data-verdict]')).toContainText('Solved');
  await exercise.getByRole('button', { name: 'Start over' }).tap();
  await expect(exercise.locator('[data-verdict]')).toContainText('Not there yet');
  await context.close();
});

test('images appear without WebGPU or a GPU', async ({ page }) => {
  for (const broken of ['missing', 'no adapter']) {
    await page.addInitScript((kind) => {
      const value = kind === 'missing' ? undefined : { requestAdapter: async () => null };
      Object.defineProperty(navigator, 'gpu', { value, configurable: true });
    }, broken);
    await page.goto(LESSON);
    for (const name of ['flaw', 'star', 'rules', 'exercise']) {
      const root = figure(page, name);
      await expect(root.locator('[data-failure]')).toContainText('Showing an image instead');
      const image = root.getByRole('img');
      await expect(image).toBeVisible();
      expect(await image.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(400);
      await expect(root.locator('canvas').first()).toBeHidden();
    }
  }
});

test('links work with and without a trailing slash', async ({ page, baseURL }) => {
  const home = baseURL!;
  const lesson = new URL(LESSON, home).href;
  for (const trim of [false, true]) {
    const open = (url: string) => page.goto(trim ? url.replace(/\/$/, '') : url);
    await open(home);
    await page.getByRole('link', { name: /Stencil-then-cover/ }).click();
    await expect(page).toHaveURL(lesson);
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Stencil-then-cover');
    await open(lesson);
    await page.getByRole('link', { name: 'All lessons' }).click();
    await expect(page).toHaveURL(home);
    await expect(page.getByRole('heading', { level: 1 })).toContainText('UI engineers');
  }
});

test('the first published address still works', async ({ page, baseURL }) => {
  await page.goto('lessons/11-stencil-then-cover/');
  await expect(page).toHaveURL(new URL(LESSON, baseURL).href);
});
