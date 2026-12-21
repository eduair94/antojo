import { snapshotForRoute, textResponse } from '@/lib/llms';
import { llmsFullText } from '@/lib/llms-text';

export const dynamic = 'force-static';
/** Regenerated in the background at most every 30 min, like every page (lib/llms.ts: a few aggregate reads, never per request). */
export const revalidate = 1800;

/** llms-full.txt: /llms.txt plus the full indexes of types of food, cuisines, cities, barrios and top dishes. */
export async function GET() {
  const started = performance.now();
  const text = llmsFullText(await snapshotForRoute());
  console.info(`[llms] llms-full.txt generated in ${Math.round(performance.now() - started)} ms, ${text.length} chars`);
  return textResponse(text);
}
