import { snapshotForRoute, textResponse } from '@/lib/llms';
import { llmsText } from '@/lib/llms-text';

export const dynamic = 'force-static';
/** Regenerated in the background at most every 30 min, like every page (lib/llms.ts: a few aggregate reads, never per request). */
export const revalidate = 1800;

/** llms.txt (https://llmstxt.org): what the site is, what it covers and how to search and cite it. */
export async function GET() {
  const started = performance.now();
  const text = llmsText(await snapshotForRoute());
  console.info(`[llms] llms.txt generated in ${Math.round(performance.now() - started)} ms, ${text.length} chars`);
  return textResponse(text);
}
