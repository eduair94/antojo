import { readFileSync } from 'node:fs';
import { getPathMatch } from 'next/dist/shared/lib/router/utils/path-match';
import { describe, expect, it } from 'vitest';
import { SITE_ADDRESS, SITE_HOSTS, hostRedirects } from '@/lib/site-address';

const OLD = 'https://antojo.cambio-uruguay.com';
const NEW = 'https://antojate.uy';
const byHost = (siteUrl: string) => new Map(hostRedirects(siteUrl).map((rule) => [rule.has[0].value, rule]));

describe('redirects between the addresses of the site', () => {
  it('before the move, the new hosts come here for now and the old one for good', () => {
    const rules = byHost(OLD);
    expect(rules.has('antojo.cambio-uruguay.com')).toBe(false);
    expect(rules.get('antojo.digitalshopuy.com')).toMatchObject({ destination: `${OLD}/:path`, permanent: true });
    expect(rules.get('antojate.uy')).toMatchObject({ destination: `${OLD}/:path`, permanent: false });
    expect(rules.get('www.antojate.uy')?.permanent).toBe(false);
  });

  it('after the move, every other host goes to the new one for good', () => {
    const rules = byHost(NEW);
    expect(rules.has('antojate.uy')).toBe(false);
    expect(rules.size).toBe(SITE_HOSTS.length - 1);
    for (const rule of rules.values()) expect(rule).toMatchObject({ destination: `${NEW}/:path`, permanent: true });
  });

  it('never sends a host back for good to one that sent its visitors to it for good', () => {
    const permanent = [OLD, NEW].flatMap((url) =>
      hostRedirects(url)
        .filter((rule) => rule.permanent)
        .map((rule) => `${rule.has[0].value}>${new URL(url).host}`),
    );
    for (const pair of permanent) expect(permanent).not.toContain(pair.split('>').reverse().join('>'));
  });

  it('redirects pages, not what the scripts of an open tab and the MCP Registry read', () => {
    // The matcher Next itself uses for `source`.
    const redirected = getPathMatch(hostRedirects(NEW)[0].source, { strict: true });
    for (const path of ['/', '/plato/ramen', '/restaurantes/montevideo/cafes', '/og/plato/ramen.jpg', '/sitemap.xml', '/apio']) expect(redirected(path), path).toBeTruthy();
    for (const path of ['/api/health', '/api/feedback', '/_next/static/x.js', '/.well-known/mcp-registry-auth', '/sugerencias.json']) expect(redirected(path), path).toBe(false);
  });

  it('redirects nobody from a local build', () => {
    expect(hostRedirects('http://localhost:3000')).toEqual([]);
  });
});

describe('one address everywhere', () => {
  // Files that cannot read lib/site-address.ts. A move changes them in the same commit.
  const WRITTEN = [
    'deploy/box13/production.env',
    '.env.example',
    'server.json',
    '.claude-plugin/marketplace.json',
    'plugins/antojo/.claude-plugin/plugin.json',
    'plugins/antojo/skills/antojo/SKILL.md',
    'plugins/antojo/skills/antojo/scripts/antojo.py',
  ];

  it.each(WRITTEN)('%s names the canonical address and no other', (path) => {
    const text = readFileSync(path, 'utf8');
    expect(text).toContain(SITE_ADDRESS);
    for (const host of SITE_HOSTS.filter((other) => other !== new URL(SITE_ADDRESS).host)) expect(text).not.toContain(host);
  });

  it('production builds with it', () => {
    expect(readFileSync('deploy/box13/production.env', 'utf8')).toMatch(new RegExp(`^SITE_URL=${SITE_ADDRESS}$`, 'm'));
  });
});
