import { highlight } from './highlight';

export interface Problem {
  /** Which editor it is in. */
  editor: string;
  message: string;
  line?: number;
}

/** Everything wrong with the reader's code, thrown together. */
export class Problems extends Error {
  constructor(readonly list: Problem[]) {
    super('The code has mistakes.');
  }
}

/** Runs `body` and throws any validation error WebGPU reports for it. */
export async function validated<T>(device: GPUDevice, editor: string, body: () => T): Promise<T> {
  device.pushErrorScope('validation');
  let result: T;
  let failure: Promise<GPUError | null>;
  try {
    result = body();
  } finally {
    failure = device.popErrorScope();
  }
  const error = await failure;
  if (error) throw new Problems([{ editor, message: error.message }]);
  return result;
}

export async function compileShader(
  device: GPUDevice,
  editor: string,
  code: string,
): Promise<GPUShaderModule> {
  // The compilation messages have line numbers; the scope only keeps the same
  // errors out of the console.
  device.pushErrorScope('validation');
  const module = device.createShaderModule({ code });
  void device.popErrorScope();
  const { messages } = await module.getCompilationInfo();
  const errors = messages.filter((m) => m.type === 'error');
  if (errors.length > 0) {
    throw new Problems(
      errors.map((m) => ({ editor, message: m.message, line: m.lineNum || undefined })),
    );
  }
  return module;
}

/** Brings an `<ExerciseFigure>` to life: its editors, error messages and verdict. */
export function createExercise<Id extends string>(
  root: HTMLElement,
  options: {
    /** What each editor is called in error messages, and the code it starts with. */
    editors: Record<Id, { name: string; source: string }>;
    /**
     * Runs the reader's code and returns the verdict, or throws `Problems`.
     * Stop when `isLatest` turns false: the reader has typed more since.
     */
    run: (sources: Record<Id, string>, isLatest: () => boolean) => Promise<string | undefined>;
    onRestart?: () => void;
  },
): void {
  const { editors, run, onRestart } = options;
  const find = <T extends Element>(selector: string) => root.querySelector<T>(selector)!;
  const ids = Object.keys(editors) as Id[];
  const textareas = new Map(
    ids.map((id) => [id, find<HTMLTextAreaElement>(`[data-source="${id}"]`)]),
  );
  const wrongLines = new Map<Id, Set<number | undefined>>();
  const verdict = find('[data-verdict]');

  /** Redraws everything around an editor's text: its height, colors and line numbers. */
  function paintEditor(id: Id) {
    const textarea = textareas.get(id)!;
    const count = textarea.value.split('\n').length;
    textarea.rows = count;
    find(`[data-colors="${id}"]`).replaceChildren(...highlight(textarea.value));
    find(`[data-lines="${id}"]`).replaceChildren(
      ...Array.from({ length: count }, (_, i) => {
        const line = document.createElement('span');
        line.textContent = String(i + 1);
        if (wrongLines.get(id)?.has(i + 1)) line.className = 'wrong';
        return line;
      }).flatMap((line) => [line, '\n']),
    );
  }

  function showProblems(problems: Problem[]) {
    find('[data-errors]').textContent = problems
      .map(({ editor, line, message }) => {
        const { name } = editors[editor as Id];
        return `${line ? `${name}, line ${line}` : name}: ${message}`;
      })
      .join('\n');
    for (const id of ids) {
      const mine = problems.filter((p) => p.editor === id);
      wrongLines.set(id, new Set(mine.map((p) => p.line)));
      textareas.get(id)!.setAttribute('aria-invalid', String(mine.length > 0));
      paintEditor(id);
    }
  }

  let latest = 0;
  async function runLatest() {
    const current = ++latest;
    const isLatest = () => current === latest;
    try {
      const sources = Object.fromEntries(ids.map((id) => [id, textareas.get(id)!.value]));
      const result = await run(sources as Record<Id, string>, isLatest);
      if (!isLatest() || result === undefined) return;
      showProblems([]);
      verdict.textContent = result;
    } catch (error) {
      if (!isLatest()) return;
      showProblems(
        error instanceof Problems
          ? error.list
          : [{ editor: ids[ids.length - 1]!, message: String(error) }],
      );
      verdict.textContent = 'Fix the mistake to run your code. This is the last working picture.';
    }
  }

  let typing: number | undefined;
  for (const [id, textarea] of textareas) {
    textarea.addEventListener('input', () => {
      paintEditor(id); // At once: the textarea's own text is see-through.
      clearTimeout(typing);
      typing = window.setTimeout(runLatest, 250);
    });
    textarea.addEventListener('scroll', () => {
      find<HTMLElement>(`[data-colors="${id}"]`).style.transform =
        `translate(${-textarea.scrollLeft}px, ${-textarea.scrollTop}px)`;
    });
  }
  find('[data-restart]').addEventListener('click', () => {
    for (const [id, textarea] of textareas) {
      textarea.value = editors[id].source;
      paintEditor(id);
    }
    clearTimeout(typing);
    onRestart?.();
    void runLatest();
  });

  showProblems([]);
  void runLatest();
}
