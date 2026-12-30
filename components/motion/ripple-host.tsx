'use client';

import { animate } from 'motion/mini';
import { useEffect, useRef } from 'react';
import { RIPPLE_CONTROLS, RIPPLE_IN_FRONT, rippleBox, rippleSeconds, rippleWave, type Box, type Point } from '@/lib/ripple';
import { EASE_OUT } from './reveal';

/** A finger that rests this long is a tap, not the start of a scroll. */
const TOUCH_WAIT_MS = 70;
const FADE_SECONDS = 0.3;

interface Surface {
  box: Box;
  radius: string;
  color: string;
  inFront: boolean;
}

/** A link or button stretched over its card or row (`after:absolute after:inset-0`): what it covers is its positioned parent. */
function stretchedOver(control: HTMLElement): Element | null {
  if (getComputedStyle(control).position !== 'static') return null;
  const stretched = ['::before', '::after'].some((part) => {
    const { content, position } = getComputedStyle(control, part);
    return content !== 'none' && position === 'absolute';
  });
  return stretched ? control.offsetParent : null;
}

function surfaceOf(control: HTMLElement, point: Point | null): Surface | null {
  const element = stretchedOver(control) ?? control;
  const box = rippleBox([...element.getClientRects()], point);
  if (!box) return null;
  const { borderRadius, color } = getComputedStyle(element);
  return { box, radius: borderRadius, color, inFront: Boolean(control.closest(RIPPLE_IN_FRONT)) };
}

/**
 * The wave every control of the site answers a tap with, drawn with Motion.
 * One listener for the whole page: a new button, link, pill or card has it
 * with nothing to add (`data-no-ripple` leaves one out).
 *
 * The waves live in a layer of their own over the page, cut to the shape of
 * what was touched. Inside the control they would be one more child, which
 * moves whatever is spaced by its position among its siblings, and one that
 * React does not know of. They only animate transform and opacity.
 */
export function RippleHost() {
  const layer = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const host = layer.current;
    if (!host) return;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)');
    let waiting: { timer: number; start: () => void } | null = null;
    // The click that follows a press already has its wave; one from the keyboard has none.
    let pressedAt = -Infinity;
    const live = new Set<() => void>();

    const draw = (control: HTMLElement, point: Point | null) => {
      const surface = surfaceOf(control, point);
      if (!surface) return;
      const { box, radius, color, inFront } = surface;
      const wave = rippleWave(box, point);
      const clip = document.createElement('span');
      // Fixed one by one: a fixed layer around them would trap their z-index.
      clip.className = 'pointer-events-none fixed overflow-hidden';
      Object.assign(clip.style, {
        left: `${box.left}px`,
        top: `${box.top}px`,
        width: `${box.width}px`,
        height: `${box.height}px`,
        borderRadius: radius,
        zIndex: inFront ? '60' : '35',
      });
      const circle = document.createElement('span');
      circle.className = 'ripple-wave absolute rounded-full';
      const size = wave.radius * 2;
      Object.assign(circle.style, { left: `${wave.x - wave.radius}px`, top: `${wave.y - wave.radius}px`, width: `${size}px`, height: `${size}px`, color });
      clip.append(circle);
      host.append(clip);

      const seconds = rippleSeconds(wave.radius);
      // Less motion (a setting, and what a phone does to save battery): what was touched lights up and fades, nothing grows.
      const grow = still.matches ? null : animate(circle, { transform: ['scale(0.08)', 'scale(1)'] }, { duration: seconds, ease: [...EASE_OUT] });
      const fade = animate(circle, { opacity: [1, 0] }, { duration: FADE_SECONDS, delay: seconds * 0.55, ease: 'easeOut' });
      const end = () => {
        grow?.stop();
        fade.stop();
        clip.remove();
        live.delete(end);
      };
      live.add(end);
      void fade.finished.then(end, end);
    };

    const controlAt = (event: Event): HTMLElement | null => {
      if (!(event.target instanceof Element)) return null;
      const control = event.target.closest<HTMLElement>(RIPPLE_CONTROLS);
      return !control || control.closest('[data-no-ripple], :disabled, [aria-disabled="true"], [inert]') ? null : control;
    };
    const cancel = () => {
      if (waiting) window.clearTimeout(waiting.timer);
      waiting = null;
    };
    const press = (event: PointerEvent) => {
      cancel();
      if (!event.isPrimary || event.button !== 0) return;
      pressedAt = event.timeStamp;
      const control = controlAt(event);
      if (!control) return;
      const point = { x: event.clientX, y: event.clientY };
      if (event.pointerType !== 'touch') return draw(control, point);
      const start = () => {
        cancel();
        draw(control, point);
      };
      waiting = { timer: window.setTimeout(start, TOUCH_WAIT_MS), start };
    };
    const release = () => waiting?.start();
    const click = (event: MouseEvent) => {
      // detail 0: Enter or Space. A click made by code is not trusted.
      if (!event.isTrusted || event.detail !== 0 || event.timeStamp - pressedAt < 1000) return;
      const control = controlAt(event);
      if (control) draw(control, null);
    };
    // The layer does not scroll with the page: a wave would stay behind its control.
    const scroll = () => {
      cancel();
      for (const end of [...live]) end();
    };

    const quiet = { capture: true, passive: true } as const;
    document.addEventListener('pointerdown', press, quiet);
    document.addEventListener('pointerup', release, quiet);
    document.addEventListener('pointercancel', cancel, quiet);
    document.addEventListener('click', click, quiet);
    document.addEventListener('scroll', scroll, quiet);
    return () => {
      scroll();
      document.removeEventListener('pointerdown', press, quiet);
      document.removeEventListener('pointerup', release, quiet);
      document.removeEventListener('pointercancel', cancel, quiet);
      document.removeEventListener('click', click, quiet);
      document.removeEventListener('scroll', scroll, quiet);
    };
  }, []);

  return <div ref={layer} aria-hidden="true" />;
}
