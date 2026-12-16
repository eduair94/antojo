'use client';

import { LazyMotion, MotionConfig, domAnimation } from 'motion/react';
import type { ReactNode } from 'react';

/**
 * Motion for the whole site: the small DOM feature set loaded once, and
 * every animation skipped for visitors who ask for reduced motion.
 * Components animate with `m.*` from `motion/react-m` (strict mode refuses `motion.*`).
 */
export function MotionProvider({ children }: { children: ReactNode }) {
  return (
    <LazyMotion features={domAnimation} strict>
      <MotionConfig reducedMotion="user">{children}</MotionConfig>
    </LazyMotion>
  );
}
