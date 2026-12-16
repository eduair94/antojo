import type { NextConfig } from 'next';

const config: NextConfig = {
  poweredByHeader: false,
  // Do not write AGENTS.md on `next dev`.
  agentRules: false,
  // Pages wait out the catalog's rate limit during the build instead of failing.
  staticPageGenerationTimeout: 300,
  // The dish index and the direct-order contacts are read from disk at request time (lib/taxonomy/index.ts, lib/contacts.ts).
  outputFileTracingIncludes: {
    '/**': ['./data/taxonomy/dishes.json', './data/taxonomy/names.json', './data/taxonomy/redirects.json', './data/contacts.json', './data/app-only.json'],
  },
  // The site moved from digitalshopuy.com; old links keep working.
  async redirects() {
    return [
      {
        source: '/:path*',
        has: [{ type: 'host', value: 'antojo.digitalshopuy.com' }],
        destination: 'https://antojo.cambio-uruguay.com/:path*',
        permanent: true,
      },
    ];
  },
  images: {
    // AI dish images are local and optimized. Restaurant photos and logos are
    // served as-is from the menus' CDN (`unoptimized` on those images), so they
    // do not spend the host's image-optimization quota.
    remotePatterns: [{ protocol: 'https', hostname: 'pedidosya.dhmedia.io' }],
  },
};

export default config;
