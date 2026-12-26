export interface Limiter {
  <T>(task: () => Promise<T>): Promise<T>;
  /** Tasks waiting for a slot right now. */
  waiting(): number;
}

/**
 * Runs at most `max` tasks at a time; the rest wait their turn in arrival order.
 * A task's failure frees its slot like a success does.
 */
export function limitConcurrency(max: number): Limiter {
  if (!Number.isInteger(max) || max < 1) throw new RangeError(`max must be a positive integer, got ${max}`);
  let running = 0;
  const waiting: (() => void)[] = [];

  const release = () => {
    const next = waiting.shift();
    if (next) next();
    else running--;
  };

  const run = async <T>(task: () => Promise<T>): Promise<T> => {
    if (running < max) running++;
    else await new Promise<void>((resolve) => waiting.push(resolve));
    try {
      return await task();
    } finally {
      release();
    }
  };
  return Object.assign(run, { waiting: () => waiting.length });
}
