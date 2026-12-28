import { describe, expect, it } from 'vitest';
import { sendToClarity, sendToGa } from '@/lib/analytics';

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

describe('sendToGa', () => {
  it('states the page URL without coordinates, so gtag does not read the raw one', () => {
    const { calls, clarity: gtag } = recorder();
    sendToGa(
      gtag,
      { name: 'search_results', params: { search_term: 'pizza', results: 3, suggestion: '' } },
      'https://antojo.cambio-uruguay.com/buscar?q=pizza&lat=-34.9011&lng=-56.1645&envio=1',
    );
    expect(calls).toEqual([
      ['event', 'search_results', { search_term: 'pizza', results: 3, suggestion: '', page_location: 'https://antojo.cambio-uruguay.com/buscar?q=pizza&envio=1' }],
    ]);
  });

  it("leaves out a shared top's address", () => {
    const { calls, clarity: gtag } = recorder();
    sendToGa(gtag, { name: 'top_share', params: { method: 'copy', from: 'page' } }, 'https://antojate.uy/tops/compartido/0123456789abcdef0123-abcdefghij');
    expect(calls).toEqual([['event', 'top_share', { method: 'copy', from: 'page', page_location: 'https://antojate.uy/tops/compartido' }]]);
  });

  it('does nothing without gtag', () => {
    expect(() => sendToGa(undefined, { name: 'login', params: { method: 'google' } }, 'https://antojo.cambio-uruguay.com/')).not.toThrow();
  });
});
