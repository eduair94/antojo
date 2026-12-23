import { join } from 'node:path';
import Anthropic from '@anthropic-ai/sdk';
import type { AutoParseableOutputFormat } from '@anthropic-ai/sdk/lib/parser';
import { AnswerJournal } from './answers';
import { withClaudeModel, type ClaudeTier } from './claudeModels';
import { CACHE_DIR, env } from './common';

/**
 * The newest Claude Haiku: the cheapest model, enough for labelling menu items.
 * Keys come from a pool ("label=key,label=key" in CLAUDE_CREDIT_KEYS, or a
 * single ANTHROPIC_API_KEY); a key out of credits or rejected is skipped.
 */
const MODEL: ClaudeTier = 'haiku';

interface PooledKey {
  label: string;
  client: Anthropic;
}

function pool(): PooledKey[] {
  const raw = process.env.CLAUDE_CREDIT_KEYS;
  if (raw) {
    return raw
      .split(',')
      .map((entry) => entry.trim())
      .filter(Boolean)
      .map((entry, index) => {
        const [label, key] = entry.includes('=') ? [entry.slice(0, entry.indexOf('=')), entry.slice(entry.indexOf('=') + 1)] : [`key${index}`, entry];
        return { label, client: new Anthropic({ apiKey: key, maxRetries: 4 }) };
      });
  }
  return [{ label: 'default', client: new Anthropic({ apiKey: env('ANTHROPIC_API_KEY'), maxRetries: 4 }) }];
}

const keys = pool();
const dead = new Set<string>();

/** True when the key itself cannot be used (no credits, revoked): try the next one. */
function keyIsDead(error: unknown): boolean {
  if (error instanceof Anthropic.AuthenticationError || error instanceof Anthropic.PermissionDeniedError) return true;
  if (error instanceof Anthropic.APIError && (error.status === 402 || (error.status === 400 && /credit balance/i.test(error.message)))) return true;
  return false;
}

/** What this run asked for, printed when it ends: the cost of a step is these tokens at the model's price. */
const used = { calls: 0, input: 0, output: 0, saved: 0 };
process.on('exit', () => {
  if (used.calls > 0) console.log(`[claude] ${used.calls} answers, ${used.input} input tokens, ${used.output} output tokens`);
  if (used.saved > 0) console.log(`[claude] ${used.saved} answers from an earlier run, not paid again`);
});

const journal = new AnswerJournal(join(CACHE_DIR, 'answers.jsonl'));

type Ask<T> = Omit<Anthropic.MessageCreateParamsNonStreaming, 'model' | 'output_config'> & {
  output_config: Omit<Anthropic.OutputConfig, 'format'> & { format: AutoParseableOutputFormat<T> };
};

/**
 * The one way these scripts ask Claude (tests/answer-journal.test.ts checks
 * it): the parsed answer is on disk before anybody uses it, and a request
 * answered in an earlier run is not paid again. Tokens are 0 for those.
 * `tier` is for the few questions Haiku gets wrong.
 */
export async function askClaude<T>(request: Ask<T>, tier: ClaudeTier = MODEL): Promise<{ answer: T | null; input: number; output: number }> {
  const key = AnswerJournal.key({ tier, request });
  const known = journal.get(key);
  if (known !== undefined) {
    used.saved++;
    return { answer: known as T, input: 0, output: 0 };
  }
  const response = await withClaude(tier, (client, model) => client.messages.parse({ ...request, model }));
  const answer = response.parsed_output as T | null;
  if (answer !== null) journal.add(key, answer);
  const { input_tokens, cache_read_input_tokens, cache_creation_input_tokens, output_tokens } = response.usage;
  return { answer, input: input_tokens + (cache_read_input_tokens ?? 0) + (cache_creation_input_tokens ?? 0), output: output_tokens };
}

/** Runs a request with the current key and the model to send; on a dead key moves to the next one. */
async function withClaude<T extends { usage: Anthropic.Usage }>(tier: ClaudeTier, work: (client: Anthropic, model: string) => Promise<T>): Promise<T> {
  for (const key of keys) {
    if (dead.has(key.label)) continue;
    try {
      const answer = await withClaudeModel(key.client, tier, (model) => work(key.client, model));
      used.calls++;
      used.input += answer.usage.input_tokens;
      used.output += answer.usage.output_tokens;
      return answer;
    } catch (error) {
      if (!keyIsDead(error)) throw error;
      if (!dead.has(key.label)) console.warn(`[claude] key "${key.label}" unusable (${(error as Error).message.slice(0, 80)}), skipping it`);
      dead.add(key.label);
    }
  }
  throw new Error('No Claude key in the pool can answer');
}

/** Runs `work` over `items` with at most `limit` in flight. */
export async function mapLimit<T, R>(items: T[], limit: number, work: (item: T, index: number) => Promise<R>): Promise<R[]> {
  const results = new Array<R>(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (next < items.length) {
        const index = next++;
        results[index] = await work(items[index], index);
      }
    }),
  );
  return results;
}
