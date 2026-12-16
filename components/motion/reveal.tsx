'use client';

import * as m from 'motion/react-m';
import type { ReactNode } from 'react';

/** One easing for the whole site: quick start, soft landing. */
export const EASE_OUT = [0.22, 1, 0.36, 1] as const;

/** Items after this many share the last delay, so a long list never waits. */
const MAX_STAGGER = 8;

/**
 * A list item that rises into place the first time it scrolls into view.
 * `still` renders it in place (items above the fold: their images are the
 * page's largest paint and must not start invisible).
 */
export function RevealItem({ children, index = 0, still = false, className }: { children: ReactNode; index?: number; still?: boolean; className?: string }) {
  return (
    <m.li
      className={className}
      initial={still ? false : { opacity: 0, y: 14 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '0px 0px -8% 0px' }}
      transition={{ duration: 0.4, ease: EASE_OUT, delay: Math.min(index, MAX_STAGGER) * 0.04 }}
    >
      {children}
    </m.li>
  );
}

/** A block (section, notice) that fades up the first time it scrolls into view. */
export function Reveal({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <m.div
      className={className}
      initial={{ opacity: 0, y: 10 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '0px 0px -8% 0px' }}
      transition={{ duration: 0.45, ease: EASE_OUT }}
    >
      {children}
    </m.div>
  );
}
