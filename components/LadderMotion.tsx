'use client';

import { motion, useReducedMotion, type Variants } from 'motion/react';
import type { ComponentProps } from 'react';

/**
 * The one authored moment: rungs are hung on the board one after another,
 * top to bottom, the way a stall keeper hangs price boards. Every rung is
 * readable from the first frame (it only swings into place), and reduced
 * motion renders the plain list.
 */
const list: Variants = {
  hung: {},
  settled: { transition: { staggerChildren: 0.075, delayChildren: 0.1 } },
};

const rung: Variants = {
  hung: { rotate: -2.2, x: -14, transformOrigin: '0% 0%' },
  settled: { rotate: 0, x: 0, transition: { type: 'spring', stiffness: 220, damping: 14, mass: 0.7 } },
};

export function LadderMotion({ children, className, ...rest }: Omit<ComponentProps<'ol'>, 'ref'>) {
  const reduce = useReducedMotion();
  if (reduce) {
    return (
      <ol className={className} {...rest}>
        {children}
      </ol>
    );
  }
  return (
    <motion.ol className={className} aria-label={rest['aria-label']} initial="hung" whileInView="settled" viewport={{ once: true, amount: 0.25 }} variants={list}>
      {children}
    </motion.ol>
  );
}

export function RungMotion({ children, className }: { children: React.ReactNode; className: string }) {
  const reduce = useReducedMotion();
  if (reduce) return <li className={className}>{children}</li>;
  return (
    <motion.li className={className} variants={rung}>
      {children}
    </motion.li>
  );
}
