import type { Point } from '../../renderer/path';
import { SIZE } from './shapes';

export interface DragPoint {
  element: HTMLButtonElement;
  /** Moves the dot to where its point is now. */
  sync: () => void;
}

/** A dot that moves `point` by mouse, touch or arrow keys. */
export function createDragPoint(
  stage: HTMLElement,
  point: Point,
  options: { label: string; className: string; describedBy: string; onMove: () => void },
): DragPoint {
  const element = document.createElement('button');
  element.type = 'button';
  element.className = `drag-point ${options.className}`;
  element.setAttribute('aria-describedby', options.describedBy);

  const sync = () => {
    element.style.left = `${(point.x / SIZE) * 100}%`;
    element.style.top = `${(point.y / SIZE) * 100}%`;
    element.setAttribute('aria-label', `${options.label}, x ${point.x}, y ${point.y}`);
  };
  const moveTo = (x: number, y: number) => {
    point.x = Math.round(Math.min(Math.max(x, 0), SIZE));
    point.y = Math.round(Math.min(Math.max(y, 0), SIZE));
    sync();
    options.onMove();
  };

  // Distance from the pointer to the dot's center, so the dot doesn't jump on grab.
  let grab: Point | undefined;
  const toLogical = (event: PointerEvent): Point => {
    const box = stage.getBoundingClientRect();
    return {
      x: ((event.clientX - box.left) / box.width) * SIZE,
      y: ((event.clientY - box.top) / box.height) * SIZE,
    };
  };
  element.addEventListener('pointerdown', (event) => {
    element.setPointerCapture(event.pointerId);
    const p = toLogical(event);
    grab = { x: point.x - p.x, y: point.y - p.y };
  });
  element.addEventListener('pointermove', (event) => {
    if (!grab) return;
    const p = toLogical(event);
    moveTo(p.x + grab.x, p.y + grab.y);
  });
  element.addEventListener('lostpointercapture', () => (grab = undefined));

  element.addEventListener('keydown', (event) => {
    const directions: Record<string, [number, number]> = {
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
      ArrowUp: [0, -1],
      ArrowDown: [0, 1],
    };
    const direction = directions[event.key];
    if (!direction) return;
    event.preventDefault();
    const distance = event.shiftKey ? 25 : 5;
    moveTo(point.x + direction[0] * distance, point.y + direction[1] * distance);
  });

  sync();
  stage.append(element);
  return { element, sync };
}
