import { afterEach, describe, expect, it, vi } from 'vitest';
import { ClarityRecorder } from '@/components/analytics/clarity';
import { holdRecording } from '@/components/analytics/recording';

vi.mock('next/navigation', () => ({ usePathname: () => window.location.pathname, useSearchParams: () => new URLSearchParams() }));
vi.mock('react', () => ({ useEffect: (run: () => void) => run(), useRef: (current: boolean) => ({ current }) }));

const dish = 'https://antojate.uy/plato/hamburguesa';
const map = '/mapa?plato=hamburguesa';
const point = map + '&lat=-34.9&lng=-56.1';

function visit(href: string, referrer = '') {
  const location = new URL(href, dish);
  const change = (_data: unknown, _unused: string, url: string) => {
    location.href = new URL(url, location).href;
  };
  vi.stubGlobal('window', { location, history: { pushState: change, replaceState: change }, addEventListener: vi.fn() });
  vi.stubGlobal('document', { referrer, createElement: () => ({}), head: { appendChild: vi.fn() } });
  ClarityRecorder({ id: 'test' });
}

afterEach(() => vi.unstubAllGlobals());

describe('ClarityRecorder', () => {
  it('protects the URL even when the tag starts after the map has moved to a saved point', () => {
    visit(dish);
    window.history.pushState({}, '', map);
    window.history.replaceState({}, '', point);
    // The async tag puts its start ahead of all queued calls, including stop.
    window.clarity!('start', { projectId: 'test', drop: ['existing'] });
    const queue = window.clarity!.q!;
    expect(queue).toContainEqual(['stop']);
    expect(queue).toContainEqual(['start', expect.objectContaining({ projectId: 'test', drop: expect.arrayContaining(['existing', 'lat', 'lng', 'amp;lat', 'amp;lng']) })]);
  });

  it.each(['q', 'texto'])('redacts the %s box when an address reaches a delayed upload', (key) => {
    visit(dish);
    window.history.pushState({}, '', map);
    window.history.replaceState({}, '', `/buscar?${key}=CalleSimulada+1234`);
    window.clarity!('start', { projectId: 'test' });
    expect(window.clarity!.q).toContainEqual(['stop']);
    expect(window.clarity!.q).toContainEqual(['start', expect.objectContaining({ drop: expect.arrayContaining([key, `amp;${key}`]) })]);
  });

  it('never starts on a point or on a document whose referrer contains it', () => {
    visit(point);
    expect(window.clarity).toBeUndefined();
    visit(dish, new URL(point, dish).href);
    expect(window.clarity).toBeUndefined();
  });

  it('stops while the cards picker is open and goes on after it', () => {
    visit(dish);
    const heard = vi.mocked(window.addEventListener).mock.calls.find(([name]) => name === 'antojo:grabacion')![1] as () => void;
    vi.stubGlobal('window', Object.assign(window, { dispatchEvent: () => heard() }));
    window.clarity!.q!.length = 0;
    holdRecording(true);
    expect(window.clarity!.q).toEqual([['stop']]);
    holdRecording(false);
    expect(window.clarity!.q).toEqual([['stop'], ['start']]);
  });

  it('masks links to the delivery point in snapshots of an ordinary page', () => {
    visit(dish);
    window.clarity!('start', { projectId: 'test', mask: ['.existing'] });
    expect(window.clarity!.q).toContainEqual(['start', expect.objectContaining({ mask: expect.arrayContaining(['.existing', 'a[href*="lat="]', 'a[href*="lng="]']) })]);
  });
});
