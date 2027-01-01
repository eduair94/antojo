/**
 * Tells the site how each report of the review ended (review.ts), once its
 * corrections are saved. The site mails the owner the ones that need a person.
 *
 *   npx tsx scripts/reports/close.ts
 */
import type { ReportResult } from '../../lib/reports';
import { readJson } from '../taxonomy/common';
import { RESULTS_FILE, sendResults } from './site';

async function main() {
  const results = readJson<ReportResult[]>(RESULTS_FILE, []);
  if (results.length === 0) return console.log('nothing to close');
  const { closed, waiting, mailed } = await sendResults(results);
  console.log(`${Number(closed)} reports closed, ${Number(waiting)} wait for a person`);
  if (!mailed) throw new Error('the owner was not told about the reports that need a person: read reports.jsonl');
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
