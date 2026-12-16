import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const root = dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  resolve: {
    alias: [
      { find: /^@\//, replacement: `${root.replace(/\\/g, '/')}/` },
      // Server modules import 'server-only', which throws outside Next.
      { find: /^server-only$/, replacement: join(root, 'tests', 'server-only.ts') },
    ],
  },
  test: { include: ['tests/**/*.test.ts'] },
});
