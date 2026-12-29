import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { requestAd } from '@/lib/request-ad';
import { fakeResizeObserver } from './fake-resize-observer';

const ins = (offsetWidth: number, dataset: Record<string, string> = {}) => ({ offsetWidth, dataset }) as unknown as HTMLElement;

let page: { adsbygoogle?: unknown[] };
beforeEach(() => {
  page = {};
  vi.stubGlobal('window', page);
});
afterEach(() => vi.unstubAllGlobals());

describe('requestAd', () => {
  it('asks for one ad for a unit that can be seen', () => {
    fakeResizeObserver();
    requestAd(ins(1120));
    expect(page.adsbygoogle).toHaveLength(1);
  });

  it('asks for nothing while a blocker hides the unit, and once if it shows up', () => {
    const observer = fakeResizeObserver();
    const unit = ins(0);
    requestAd(unit);
    observer.resize();
    expect(page.adsbygoogle).toBeUndefined();
    Object.assign(unit, { offsetWidth: 1120 });
    observer.resize();
    observer.resize();
    expect(page.adsbygoogle).toHaveLength(1);
  });

  it('leaves alone a unit AdSense already took', () => {
    fakeResizeObserver();
    requestAd(ins(1120, { adsbygoogleStatus: 'done' }));
    expect(page.adsbygoogle).toBeUndefined();
  });
});
