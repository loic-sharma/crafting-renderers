export interface Gpu {
  device: GPUDevice;
  format: GPUTextureFormat;
}

let shared: Promise<Gpu> | undefined;

/** Every figure on a page shares one device. */
function getGpu(): Promise<Gpu> {
  shared ??= (async () => {
    if (!navigator.gpu) throw new Error('This browser doesn’t support WebGPU.');
    const adapter = await navigator.gpu.requestAdapter();
    if (!adapter) throw new Error('This browser supports WebGPU, but found no GPU it can use.');
    const device = await adapter.requestDevice();
    return { device, format: navigator.gpu.getPreferredCanvasFormat() };
  })();
  return shared;
}

/**
 * Starts a `<GpuFigure>`. Its fallback image is in the page from the start and
 * is only replaced once `start` succeeds, so a failure never leaves a gap.
 */
export async function startFigure(
  root: HTMLElement,
  start: (gpu: Gpu) => void | Promise<void>,
): Promise<void> {
  const fail = (message: string) => {
    root.dataset.state = 'failed';
    root.querySelector('[data-failure]')!.textContent = message;
  };
  try {
    const gpu = await getGpu();
    void gpu.device.lost.then(() =>
      fail('The GPU stopped responding, so this shows an image. Reload the page to try again.'),
    );
    // Show the figure first: canvases have no size while hidden.
    root.dataset.state = 'ready';
    await start(gpu);
  } catch (error) {
    fail(`${error instanceof Error ? error.message : error} Showing an image instead.`);
  }
}

export function configureCanvas(canvas: HTMLCanvasElement, { device, format }: Gpu) {
  const context = canvas.getContext('webgpu');
  if (!context) throw new Error('This browser couldn’t create a WebGPU canvas.');
  context.configure({ device, format, alphaMode: 'premultiplied' });
  return context;
}

/** Keeps canvases at the screen's resolution. Calls `draw` on every change, and once at the start. */
export function fitCanvases(canvases: HTMLCanvasElement[], draw: () => void): void {
  const fit = () => {
    for (const canvas of canvases) {
      const pixels = Math.max(1, Math.round(canvas.clientWidth * devicePixelRatio));
      if (canvas.width !== pixels) canvas.width = canvas.height = pixels;
    }
    draw();
  };
  const observer = new ResizeObserver(fit);
  canvases.forEach((canvas) => observer.observe(canvas));
}
