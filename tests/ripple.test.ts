import { describe, expect, it } from 'vitest';
import { RIPPLE_CONTROLS, rippleBox, rippleControl, rippleSeconds, rippleWave } from '@/lib/ripple';

const box = { left: 100, top: 50, width: 80, height: 40 };

it('keeps the shared pointer selector valid on browsers without :has (ANTOJO-N)', () => {
  expect(RIPPLE_CONTROLS).not.toContain(':has(');
});

it('only gives a label its own wave when it wraps a toggle or a choice', () => {
  const card = { tagName: 'A' };
  const label = { tagName: 'LABEL', querySelector: (selector: string) => selector.includes('input[type="radio"]'), parentElement: { closest: () => card } };
  const target = { closest: () => label } as unknown as Element;
  expect(rippleControl(target)).toBe(label);
  label.querySelector = () => false;
  expect(rippleControl(target)).toBe(card);
});

describe('rippleWave', () => {
  it('starts under the finger and reaches the furthest corner', () => {
    expect(rippleWave(box, { x: 100, y: 50 })).toEqual({ x: 0, y: 0, radius: Math.ceil(Math.hypot(80, 40)) });
    expect(rippleWave(box, { x: 170, y: 60 })).toEqual({ x: 70, y: 10, radius: Math.ceil(Math.hypot(70, 30)) });
  });

  it('starts in the middle for the keyboard and for a point outside', () => {
    const middle = { x: 40, y: 20, radius: Math.ceil(Math.hypot(40, 20)) };
    expect(rippleWave(box, null)).toEqual(middle);
    expect(rippleWave(box, { x: 10, y: 10 })).toEqual(middle);
  });
});

describe('rippleBox', () => {
  const second = { left: 0, top: 90, width: 60, height: 20 };

  it('takes the line of a link that was touched', () => {
    expect(rippleBox([box, second], { x: 30, y: 100 })).toBe(second);
    expect(rippleBox([box, second], { x: 500, y: 500 })).toBe(box);
    expect(rippleBox([box, second], null)).toBe(box);
  });

  it('draws nothing where there is nothing to see', () => {
    expect(rippleBox([], null)).toBeNull();
    expect(rippleBox([{ ...box, width: 0 }], null)).toBeNull();
  });
});

describe('rippleSeconds', () => {
  it('gives a large card more time than a pill, never more than half a second and a bit', () => {
    expect(rippleSeconds(40)).toBeLessThan(rippleSeconds(200));
    expect(rippleSeconds(5000)).toBe(0.55);
  });
});
