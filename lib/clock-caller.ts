import 'server-only';
import { timingSafeEqual } from 'node:crypto';
import { clockHeaders } from './clock';

/** Whether a request comes from the clock of this same process (lib/clock.ts). */
export function fromOwnClock(request: Request): boolean {
  return Object.entries(clockHeaders()).every(([name, token]) => {
    const [sent, own] = [Buffer.from(request.headers.get(name) ?? ''), Buffer.from(token)];
    return sent.length === own.length && timingSafeEqual(sent, own);
  });
}
