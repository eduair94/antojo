import { describe, expect, it } from 'vitest';
import { limitConcurrency } from '@/lib/limit';

function deferred<T = void>() {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

/** Lets every pending microtask run. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('limitConcurrency', () => {
  it('runs at most max tasks at once and starts the next as one finishes', async () => {
    const limit = limitConcurrency(2);
    const gates = [deferred(), deferred(), deferred()];
    const started: number[] = [];
    const runs = gates.map((gate, i) =>
      limit(async () => {
        started.push(i);
        await gate.promise;
        return i;
      }),
    );
    await settle();
    expect(started).toEqual([0, 1]);
    gates[1].resolve();
    await settle();
    expect(started).toEqual([0, 1, 2]);
    gates[0].resolve();
    gates[2].resolve();
    await expect(Promise.all(runs)).resolves.toEqual([0, 1, 2]);
  });

  it('says how many tasks wait for a slot', async () => {
    const limit = limitConcurrency(1);
    const gate = deferred();
    const runs = [limit(() => gate.promise), limit(() => gate.promise), limit(() => gate.promise)];
    expect(limit.waiting()).toBe(2);
    gate.resolve();
    await Promise.all(runs);
    expect(limit.waiting()).toBe(0);
  });

  it('frees the slot of a task that fails', async () => {
    const limit = limitConcurrency(1);
    const failed = limit(() => Promise.reject(new Error('boom')));
    const next = limit(async () => 'next');
    await expect(failed).rejects.toThrow('boom');
    await expect(next).resolves.toBe('next');
  });

  it('refuses a limit that is not a positive integer', () => {
    expect(() => limitConcurrency(0)).toThrow(RangeError);
    expect(() => limitConcurrency(1.5)).toThrow(RangeError);
  });
});
