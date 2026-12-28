import { describe, expect, it } from 'vitest';
import { hideLinkScript, LINK_KEY, mayOffer, OFFER_REST_DAYS, safeReturn, SIGN_IN_COPY, signInProblem, signInUrl, waysIn } from '@/lib/sign-in';

const DAY = 86_400_000;
const now = Date.parse('2026-12-28T12:00:00Z');

describe('when the prompt comes up by itself', () => {
  it('is the first time, and not again for days after a "no"', () => {
    expect(mayOffer(null, now)).toBe(true);
    expect(mayOffer(now, now)).toBe(false);
    expect(mayOffer(now - OFFER_REST_DAYS * DAY + 1, now)).toBe(false);
    expect(mayOffer(now - OFFER_REST_DAYS * DAY, now)).toBe(true);
  });

  it('survives a broken memory and a clock that went back', () => {
    expect(mayOffer(Number.NaN, now)).toBe(true);
    expect(mayOffer(now + 400 * DAY, now)).toBe(true);
  });

  it('says something of its own for each reason', () => {
    const copies = Object.values(SIGN_IN_COPY);
    expect(new Set(copies.map(({ title }) => title)).size).toBe(copies.length);
    for (const { title, text } of copies) expect(title.length > 10 && text.length > 40 && text.length < 160).toBe(true);
  });
});

describe('the page to go back to', () => {
  it('is always one of this site', () => {
    expect(safeReturn('/mis-tops?top=abc')).toBe('/mis-tops?top=abc');
    for (const bad of [
      null,
      '',
      'https://evil.com',
      '//evil.com',
      '/\\evil.com',
      'javascript:alert(1)',
      '/a\\b',
      '/a\nb',
      `/${'x'.repeat(600)}`,
      '/ingresar?volver=/x',
      '/.//evil.com/%25',
      '/..//evil.com/x',
      '/a/..//evil.com',
      '/%2e//evil.com',
      '/x/../ingresar',
    ])
      expect(safeReturn(bad), String(bad)).toBe('/');
  });

  it('travels in the link without the address of the visitor', () => {
    expect(signInUrl('https://antojate.uy', '/')).toBe('https://antojate.uy/ingresar');
    expect(signInUrl('https://antojate.uy', '/buscar?q=pizza&lat=-34.9&lng=-56.1')).toBe('https://antojate.uy/ingresar?volver=%2Fbuscar%3Fq%3Dpizza');
  });
});

describe('the script that hides the code', () => {
  function run(href: string) {
    const stored = new Map<string, string>();
    let url = href;
    new Function('location', 'sessionStorage', 'history', hideLinkScript())(
      { href },
      { setItem: (key: string, value: string) => stored.set(key, value) },
      { replaceState: (_: unknown, __: string, next: string) => (url = next) },
    );
    return { url, stored: stored.get(LINK_KEY) };
  }

  it('keeps the link and leaves only the page to go back to', () => {
    const link = 'https://antojate.uy/ingresar?volver=%2Ffavoritos&apiKey=k&oobCode=secret&mode=signIn';
    expect(run(link)).toEqual({ url: '/ingresar?volver=%2Ffavoritos', stored: link });
    expect(run('https://antojate.uy/ingresar?apiKey=k&oobCode=secret&mode=signIn').url).toBe('/ingresar');
  });

  it('leaves a visit without a link alone', () => {
    expect(run('https://antojate.uy/ingresar')).toEqual({ url: 'https://antojate.uy/ingresar', stored: undefined });
  });
});

describe('problems', () => {
  it('are told in words, and a dead link asks for another', () => {
    expect(signInProblem({ code: 'auth/expired-action-code' })?.needsNewLink).toBe(true);
    expect(signInProblem({ code: 'auth/invalid-action-code' })?.needsNewLink).toBe(true);
    expect(signInProblem({ code: 'auth/quota-exceeded' })).toMatchObject({ needsNewLink: false, text: expect.stringContaining('Google') });
    expect(signInProblem({ code: 'auth/popup-closed-by-user' })).toBeNull();
    for (const odd of [new Error('x'), null, { code: 'toString' }, { code: 7 }]) expect(signInProblem(odd)?.text).toBe('No pudimos iniciar sesión. Probá de nuevo.');
  });

  it('do not confuse an account that has both ways in', () => {
    expect(waysIn(['google.com', 'password'])).toContain('misma cuenta');
    expect(waysIn(['password'])).not.toContain('Google');
    expect(waysIn([])).toBeNull();
  });
});
