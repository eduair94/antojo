/**
 * An HTTP/1.1-only dispatcher for Node's fetch, built without adding undici as a dependency.
 *
 * Node 26's fetch (undici 8) negotiates HTTP/2 with the catalog, which sits behind Cloudflare.
 * When that one HTTP/2 session stalls, every request riding on it hangs until undici gives up on
 * the session a minute or two later. On box13 that showed as bursts of 100-150 "fetch failed" at
 * once (2026-12-19) and, after the 15 s deadline, as about 530 timed-out page renders a day in
 * runs of one to two minutes (2026-12-20). Over HTTP/1.1 each request has its own keep-alive
 * socket, so a dead socket costs one request and its retry goes out on another.
 *
 * Node bundles undici but does not export its Agent. The global dispatcher is one, so its
 * constructor builds another with `allowH2: false`. Node 26 keeps the Agent under `.2` (`.1` is a
 * compatibility wrapper that takes no options); older versions keep it under `.1`. Node loads
 * undici lazily (the symbols appear once a Headers, Request or Response exists), so one is built
 * first. Anything unexpected returns undefined and fetch keeps its default dispatcher.
 *
 * Next's own background revalidations reuse this agent without the request deadline, so the agent
 * carries its own: a socket that sends nothing for AGENT_TIMEOUT_MS is given up (undici's default
 * is 300 s).
 */

const AGENT_TIMEOUT_MS = 20_000;
const GLOBAL_DISPATCHER_KEYS = [Symbol.for('undici.globalDispatcher.2'), Symbol.for('undici.globalDispatcher.1')];

/** What fetch needs from a dispatcher; kept opaque so callers pass it through untouched. */
export interface Dispatcher {
  dispatch: (...args: never[]) => unknown;
}

function isDispatcher(value: unknown): value is Dispatcher {
  return typeof value === 'object' && value !== null && typeof (value as { dispatch?: unknown }).dispatch === 'function';
}

export function http1Dispatcher(scope: object = globalThis): Dispatcher | undefined {
  if (scope === globalThis && typeof Headers === 'function') void new Headers();
  for (const key of GLOBAL_DISPATCHER_KEYS) {
    const current: unknown = (scope as Record<symbol, unknown>)[key];
    if (!isDispatcher(current)) continue;
    try {
      const Agent = current.constructor as new (options: { allowH2: boolean; headersTimeout: number; bodyTimeout: number }) => unknown;
      const agent = new Agent({ allowH2: false, headersTimeout: AGENT_TIMEOUT_MS, bodyTimeout: AGENT_TIMEOUT_MS });
      if (isDispatcher(agent)) return agent;
    } catch {
      // Not an Agent (Node 26's `.1` wrapper rejects options): try the next key.
    }
  }
  return undefined;
}
