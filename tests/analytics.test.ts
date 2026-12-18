import { describe, expect, it } from 'vitest';
import { sendToClarity } from '@/lib/analytics';

function recorder() {
  const calls: unknown[][] = [];
  return { calls, clarity: (...args: unknown[]) => void calls.push(args) };
}

describe('sendToClarity', () => {
  it('sends every event as a Clarity custom event', () => {
    const { calls, clarity } = recorder();
    sendToClarity(clarity, { name: 'gallery_open', params: { context: 'local', index: 0, total: 3 } });
    expect(calls).toEqual([['event', 'gallery_open']]);
  });

  it('tags the session with the search term', () => {
    const { calls, clarity } = recorder();
    sendToClarity(clarity, { name: 'search', params: { search_term: 'milanesa', filters: '' } });
    expect(calls).toContainEqual(['set', 'search_term', 'milanesa']);
  });

  it('marks searches that found nothing', () => {
    const { calls, clarity } = recorder();
    sendToClarity(clarity, { name: 'search_results', params: { search_term: 'xyz', results: 0, suggestion: '' } });
    expect(calls).toContainEqual(['set', 'search_empty', 'xyz']);
    sendToClarity(clarity, { name: 'search_results', params: { search_term: 'pizza', results: 12, suggestion: '' } });
    expect(calls.filter(([kind]) => kind === 'set')).toHaveLength(1);
  });

  it('upgrades the session on key events only', () => {
    const { calls, clarity } = recorder();
    sendToClarity(clarity, { name: 'direct_contact', params: { vendor_id: '1', channel: 'whatsapp' } });
    sendToClarity(clarity, { name: 'menu_filter', params: { vendor_id: '1' } });
    expect(calls.filter(([kind]) => kind === 'upgrade')).toEqual([['upgrade', 'direct_contact']]);
  });

  it('does nothing without Clarity', () => {
    expect(() => sendToClarity(undefined, { name: 'login', params: { method: 'google' } })).not.toThrow();
  });
});
