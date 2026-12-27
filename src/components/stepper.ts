export interface Stepper {
  /** The step showing now, from 0 to `last()`. */
  step: number;
  /** Shows the current step in the controls, with a sentence about it. */
  sync: (description: string) => void;
  stop: () => void;
}

/** Brings a `<Stepper>` inside `root` to life. `onStep` runs when the reader changes the step. */
export function createStepper(
  root: HTMLElement,
  options: { last: () => number; interval: () => number; onStep: () => void },
): Stepper {
  const find = <T extends Element>(selector: string) => root.querySelector<T>(selector)!;
  const slider = find<HTMLInputElement>('[data-step]');
  const previous = find<HTMLButtonElement>('[data-previous]');
  const next = find<HTMLButtonElement>('[data-next]');
  const play = find<HTMLButtonElement>('[data-play]');
  const status = find<HTMLElement>('[data-status]');
  const { last, interval, onStep } = options;
  let timer: number | undefined;

  const stepper: Stepper = {
    step: 0,
    sync(description) {
      slider.max = String(last());
      slider.value = String(stepper.step);
      previous.disabled = stepper.step === 0;
      next.disabled = stepper.step === last();
      status.textContent = description;
      slider.setAttribute('aria-valuetext', description);
    },
    stop() {
      clearInterval(timer);
      timer = undefined;
      play.textContent = 'Play';
      status.setAttribute('aria-live', 'polite');
    },
  };

  function goTo(value: number) {
    stepper.stop();
    stepper.step = Math.max(0, Math.min(value, last()));
    onStep();
  }

  previous.addEventListener('click', () => goTo(stepper.step - 1));
  next.addEventListener('click', () => goTo(stepper.step + 1));
  slider.addEventListener('input', () => goTo(slider.valueAsNumber));
  play.addEventListener('click', () => {
    if (timer !== undefined) return stepper.stop();
    if (stepper.step === last()) stepper.step = 0;
    onStep();
    play.textContent = 'Pause';
    // Otherwise a screen reader would try to announce every step.
    status.setAttribute('aria-live', 'off');
    timer = window.setInterval(() => {
      stepper.step += 1;
      if (stepper.step >= last()) stepper.stop();
      onStep();
    }, interval());
  });
  return stepper;
}
