import type { NextConfig } from 'next';

const config: NextConfig = {
  poweredByHeader: false,
  // Self-hosted on box13 (deploy/box13/README.md): server.js plus only the files it needs.
  output: 'standalone',
  env: {
    // Analytics, Clarity and Sentry run on the production deployment only (lib/site.ts TRACKING_ENABLED).
    // The deploy gate builds with DEPLOY_ENV=production (deploy/box13/production.env).
    NEXT_PUBLIC_DEPLOY_ENV: process.env.DEPLOY_ENV ?? '',
    // The commit this build came from, served by /api/health so a deploy can tell it is live.
    ANTOJO_COMMIT: process.env.GIT_COMMIT ?? '',
  },
  // Do not write AGENTS.md on `next dev`.
  agentRules: false,
  // Pages wait out the catalog's rate limit during the build instead of failing.
  staticPageGenerationTimeout: 300,
  // The dish index and the direct-order contacts are read from disk at request time (lib/taxonomy/index.ts, lib/contacts.ts, lib/tops/index.ts, lib/creators/index.ts).
  outputFileTracingIncludes: {
    '/**': [
      './data/taxonomy/dishes.json',
      './data/taxonomy/names.json',
      './data/taxonomy/redirects.json',
      './data/taxonomy/photos.json',
      './data/contacts.json',
      './data/google-phones.json',
      './data/app-only.json',
      './data/tops/tops.json',
      './data/creators/videos.json',
    ],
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
