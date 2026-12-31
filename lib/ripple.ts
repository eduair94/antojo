/**
 * The wave drawn where a control is touched (components/motion/ripple-host.tsx).
 * Pure, tested in tests/ripple.test.ts.
 */

const ACTIONS = 'a[href], button, summary, select, [role="button"], [role="tab"], [role="option"], [role="menuitem"], [role="switch"]';
export const RIPPLE_CONTROLS = `${ACTIONS}, label`;

/** Check the label separately. A browser without :has rejects the entire selector on every tap. */
export function rippleControl(target: Element): HTMLElement | null {
  const control = target.closest<HTMLElement>(RIPPLE_CONTROLS);
  if (control?.tagName !== 'LABEL' || control.querySelector('input[type="checkbox"], input[type="radio"], [role="switch"], [role="checkbox"]')) return control;
  return control.parentElement?.closest<HTMLElement>(ACTIONS) ?? null;
}

/** Controls in front of the page: their wave goes in front too. The wave of the rest stays under the header and the tab bar. */
export const RIPPLE_IN_FRONT = '[data-site-chrome], [role="dialog"], [role="alertdialog"], [role="listbox"], [role="menu"], [data-radix-popper-content-wrapper]';

export interface Point {
  x: number;
  y: number;
}

export interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

const middle = ({ left, top, width, height }: Box): Point => ({ x: left + width / 2, y: top + height / 2 });

export const holds = ({ left, top, width, height }: Box, { x, y }: Point): boolean => x >= left && x <= left + width && y >= top && y <= top + height;

/** The box a wave fills: the first that holds the point (a link of two lines has two boxes, a card's link covers the card), else the first there is. */
export function rippleBox(boxes: readonly Box[], point: Point | null): Box | null {
  const visible = boxes.filter(({ width, height }) => width > 0 && height > 0);
  return (point && visible.find((box) => holds(box, point))) ?? visible[0] ?? null;
}

/** Where the wave starts inside its box and the radius that reaches its furthest corner. No point (keyboard) or one outside starts in the middle. */
export function rippleWave(box: Box, point: Point | null): Point & { radius: number } {
  const from = point && holds(box, point) ? point : middle(box);
  const x = from.x - box.left;
  const y = from.y - box.top;
  return { x, y, radius: Math.ceil(Math.hypot(Math.max(x, box.width - x), Math.max(y, box.height - y))) };
}

/** Seconds the wave takes: a large card a little more than a small button, never slow. */
export const rippleSeconds = (radius: number): number => Math.min(0.55, 0.3 + radius / 1600);
