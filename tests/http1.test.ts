import { describe, expect, it } from 'vitest';
import { http1Dispatcher } from '@/lib/http1';

const AGENT_KEY = Symbol.for('undici.globalDispatcher.2');
const LEGACY_KEY = Symbol.for('undici.globalDispatcher.1');

/** Stands in for undici's Agent: records the options it was built with. */
class FakeAgent {
  constructor(readonly options: unknown = {}) {}
  dispatch() {
    return true;
  }
}

describe('http1Dispatcher', () => {
  it("builds an HTTP/1.1-only agent from the global dispatcher's class", () => {
    const agent = http1Dispatcher({ [AGENT_KEY]: new FakeAgent() });
    expect(agent).toBeInstanceOf(FakeAgent);
    expect((agent as FakeAgent).options).toEqual({ allowH2: false, headersTimeout: 20_000, bodyTimeout: 20_000 });
  });

  it('falls back to the older key when the newer one is a wrapper that takes no options', () => {
    class Wrapper {
      constructor(inner?: unknown) {
        if (!inner || typeof (inner as { dispatch?: unknown }).dispatch !== 'function') throw new TypeError('Argument dispatcher must implement dispatch');
      }
      dispatch() {
        return true;
      }
    }
    const agent = http1Dispatcher({ [AGENT_KEY]: new Wrapper(new FakeAgent()), [LEGACY_KEY]: new FakeAgent() });
    expect(agent).toBeInstanceOf(FakeAgent);
    expect((agent as FakeAgent).options).toEqual({ allowH2: false, headersTimeout: 20_000, bodyTimeout: 20_000 });
  });

  it("returns undefined when there is no dispatcher, so fetch keeps Node's default", () => {
    expect(http1Dispatcher({})).toBeUndefined();
    expect(http1Dispatcher({ [AGENT_KEY]: { notADispatcher: true } })).toBeUndefined();
  });

  it('builds a real agent of its own on the Node that runs the tests, before any fetch', () => {
    const agent = http1Dispatcher();
    expect(typeof agent?.dispatch).toBe('function');
    const global = (globalThis as Record<symbol, unknown>)[AGENT_KEY] ?? (globalThis as Record<symbol, unknown>)[LEGACY_KEY];
    expect(agent).not.toBe(global);
  });
});
