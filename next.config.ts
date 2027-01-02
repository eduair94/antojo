import type { NextConfig } from 'next';
import { BUILD_WORKERS } from './lib/build-load';
import { searchHref } from './lib/search';
import { SITE_ADDRESS, hostRedirects } from './lib/site-address';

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
  // Workers that render pages during the build; the reason for so few is in lib/build-load.ts.
  experimental: { cpus: BUILD_WORKERS },
  // The dish index and the direct-order contacts are read from disk at request time (lib/taxonomy/index.ts, lib/contacts.ts, lib/tops/index.ts, lib/creators/index.ts).
  outputFileTracingIncludes: {
    '/**': [
      './data/taxonomy/dishes.json',
      './data/taxonomy/names.json',
      './data/taxonomy/lines.json',
      './data/taxonomy/diet-asks.json',
      './data/taxonomy/redirects.json',
      './data/taxonomy/photos.json',
      './data/contacts.json',
      './data/google-phones.json',
      './data/app-only.json',
      './data/tops/tops.json',
      './data/creators/videos.json',
      './data/weekly/*.json',
    ],
    // The share cards' backdrop and fonts (lib/og/draw.tsx), and the native library sharp loads at run time, which the tracer does not see.
    '/og/**': ['./assets/og/*', './node_modules/@img/**/*'],
  },
  // The deploy copies public/ whole next to the server (deploy/box13/antojo-deploy-gate). A traced file would create
  // that folder first, and the copy would land inside it: every static file of the site would answer 404.
  outputFileTracingExcludes: { '/**': ['./public/**/*'] },
  // The site has had more than one address; links to any of them keep working.
  async redirects() {
    return [
      ...hostRedirects(process.env.SITE_URL ?? SITE_ADDRESS),
      // Some retired dishes sent a permanent redirect to these unpublished categories.
      { source: '/categoria/combos', destination: searchHref({ q: 'combo' }), permanent: false },
      { source: '/categoria/almacen', destination: searchHref({ q: 'almacen' }), permanent: false },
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
