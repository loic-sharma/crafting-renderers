import { Problems } from '../../editor/exercise';

type Program = (
  navigator: { gpu: object },
  canvas: OffscreenCanvas,
  shader: string,
) => Promise<unknown>;

const wrong = (message: string, line?: number) =>
  new Problems([{ editor: 'program', message, line }]);

let count = 0;

/**
 * Turns JavaScript into a function. A script element is used instead of `eval`
 * because only its error events say which line a syntax error is on.
 */
async function load(source: string): Promise<{ program: Program; url: string }> {
  const key = `lessonProgram${count++}`;
  const scope = window as unknown as Record<string, Program | undefined>;
  // The reader's first line is the script's second.
  const script = `self.${key} = async (navigator, canvas, shader) => {\n${source}\n};`;
  const url = URL.createObjectURL(new Blob([script], { type: 'text/javascript' }));
  const element = document.createElement('script');
  element.src = url;
  let problem: Problems | undefined;
  const onError = (event: ErrorEvent) => {
    if (event.filename !== url) return;
    event.preventDefault();
    const line = Math.min(event.lineno - 1, source.trimEnd().split('\n').length);
    problem = wrong(event.message.replace(/^Uncaught /, ''), Math.max(line, 1));
  };
  window.addEventListener('error', onError);
  try {
    await new Promise<void>((resolve, reject) => {
      element.onload = () => resolve();
      element.onerror = () => reject(new Error('This browser couldn’t load the program.'));
      document.head.append(element);
    });
  } finally {
    window.removeEventListener('error', onError);
    element.remove();
    URL.revokeObjectURL(url);
  }
  const program = scope[key];
  delete scope[key];
  if (problem) throw problem;
  if (!program) throw wrong('This isn’t a complete program. Check its brackets.');
  return { program, url };
}

/** The line of the reader's code that threw `error`, if the browser says. */
function lineOf(error: unknown, url: string): number | undefined {
  const { stack } = error as { stack?: string };
  const [, rest] = stack?.split(`${url}:`) ?? [];
  const line = Number.parseInt(rest ?? '', 10);
  return line > 1 ? line - 1 : undefined;
}

/**
 * Runs a whole WebGPU program on a canvas of its own and returns the picture.
 * Throws `Problems` for anything that goes wrong, including the errors WebGPU
 * would only have written to the console.
 */
export async function runProgram(
  source: string,
  shader: string,
  pixels: number,
): Promise<ImageData> {
  const { program, url } = await load(source);
  const devices: GPUDevice[] = [];
  // The real GPU, except that we hear about every device, to listen for its errors.
  const gpu = {
    getPreferredCanvasFormat: () => navigator.gpu.getPreferredCanvasFormat(),
    async requestAdapter(options?: GPURequestAdapterOptions) {
      const adapter = await navigator.gpu.requestAdapter(options);
      if (!adapter) return null;
      const requestDevice = adapter.requestDevice.bind(adapter);
      adapter.requestDevice = async (descriptor) => {
        const device = await requestDevice(descriptor);
        device.pushErrorScope('validation');
        devices.push(device);
        return device;
      };
      return adapter;
    },
  };

  const canvas = new OffscreenCanvas(pixels, pixels);
  const copy = new OffscreenCanvas(pixels, pixels).getContext('2d', { willReadFrequently: true })!;
  try {
    let thrown: Problems | undefined;
    try {
      await program({ gpu }, canvas, shader);
      // An unused canvas is fine to copy: it is see-through.
      copy.drawImage(canvas, 0, 0);
    } catch (error) {
      thrown = wrong(String(error), lineOf(error, url));
    }
    // WebGPU's own message comes first, since it can be the cause of the other.
    for (const device of devices) {
      const error = await device.popErrorScope();
      if (error) throw wrong(error.message.trim());
    }
    if (thrown) throw thrown;
    return copy.getImageData(0, 0, pixels, pixels);
  } finally {
    devices.forEach((device) => device.destroy());
  }
}
