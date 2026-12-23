import { join } from 'node:path';
import Anthropic from '@anthropic-ai/sdk';
import type { AutoParseableOutputFormat } from '@anthropic-ai/sdk/lib/parser';
import { AnswerJournal } from './answers';
import { withClaudeModel, type ClaudeTier } from './claudeModels';
import { CACHE_DIR, env } from './common';

/**
 * The newest Claude Haiku: the cheapest model, enough for labelling menu items.
 * CLAUDE_CLI_API_KEY asks through the owner's Claude subscription, first and
 * (owner, 2026-12-23), and waits when the gateway asks to slow down. When it does not answer, the credit
 * keys do ("label=key,label=key" in CLAUDE_CREDIT_KEYS, or a single
 * ANTHROPIC_API_KEY); a key out of credits or rejected is skipped.
 */
const MODEL: ClaudeTier = 'haiku';

interface PooledKey {
  label: string;
  client: Anthropic;
}

const SUBSCRIPTION_LABEL = 'claude-cli-subscription';

function pool(): PooledKey[] {
  const raw = process.env.CLAUDE_CREDIT_KEYS;
  const keys: PooledKey[] = [];
  if (process.env.CLAUDE_CLI_API_KEY) {
    keys.push({
      label: SUBSCRIPTION_LABEL,
      client: new Anthropic({
        baseURL: process.env.CLAUDE_CLI_API_BASE_URL || 'https://claude-api.checkleaked.com',
        apiKey: process.env.CLAUDE_CLI_API_KEY,
        maxRetries: 0,
      }),
    });
  }
  if (raw) {
    keys.push(
      ...raw
        .split(',')
        .map((entry) => entry.trim())
        .filter(Boolean)
        .map((entry, index) => {
          const [label, key] = entry.includes('=') ? [entry.slice(0, entry.indexOf('=')), entry.slice(entry.indexOf('=') + 1)] : [`key${index}`, entry];
          return { label, client: new Anthropic({ apiKey: key, maxRetries: 4 }) };
        }),
    );
  } else if (process.env.ANTHROPIC_API_KEY) {
    keys.push({ label: 'default', client: new Anthropic({ apiKey: env('ANTHROPIC_API_KEY'), maxRetries: 4 }) });
  }
  return keys;
}

const keys = pool();
const dead = new Set<string>();

/** True when the key itself cannot be used (no credits, revoked): try the next one. */
function keyIsDead(error: unknown): boolean {
  if (error instanceof Anthropic.AuthenticationError || error instanceof Anthropic.PermissionDeniedError) return true;
  if (error instanceof Anthropic.APIError && (error.status === 402 || (error.status === 400 && /credit balance|usage limits/i.test(error.message)))) return true;
  return false;
}

/** True when Claude did not take this request now (rate limit, outage, timeout): the key may answer the next one. */
function claudeIsAway(error: unknown): boolean {
  if (error instanceof Anthropic.APIConnectionError) return true;
  return error instanceof Anthropic.APIError && error.status !== undefined && (error.status === 408 || error.status === 429 || error.status >= 500);
}

/** The gateway takes 60 requests a minute from one address, and its 429 (nginx's page, not Claude's JSON) only means "not yet". */
const GATEWAY_WAITS_MS = [2_000, 5_000, 10_000, 20_000, 30_000, 30_000];

async function whenTheGatewayHasRoom<T>(ask: () => Promise<T>): Promise<T> {
  for (const wait of GATEWAY_WAITS_MS) {
    try {
      return await ask();
    } catch (error) {
      if (!(error instanceof Anthropic.RateLimitError) || error.error) throw error;
      // Requests turned away together come back spread out.
      await new Promise((resolve) => setTimeout(resolve, wait * (0.5 + Math.random())));
    }
  }
  return ask();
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
 * `tier` is for the few questions Haiku gets wrong; `lane` keeps a job off
 * the paid credits (scripts/tops/ask.ts).
 */
export async function askClaude<T>(request: Ask<T>, tier: ClaudeTier = MODEL, lane: Lane = 'any'): Promise<{ answer: T | null; input: number; output: number }> {
  const key = AnswerJournal.key({ tier, request });
  const known = journal.get(key);
  if (known !== undefined) {
    used.saved++;
    return { answer: known as T, input: 0, output: 0 };
  }
  const response = await withClaude(tier, lane, (client, model) => client.messages.parse({ ...request, model }));
  const answer = response.parsed_output as T | null;
  if (answer !== null) journal.add(key, answer);
  const { input_tokens, cache_read_input_tokens, cache_creation_input_tokens, output_tokens } = response.usage;
  return { answer, input: input_tokens + (cache_read_input_tokens ?? 0) + (cache_creation_input_tokens ?? 0), output: output_tokens };
}

/** No key of the pool took the request, and not because of the request: the only case a later fallback should take. */
class NoClaude extends Error {}

/** Which keys a job may use: every one, the owner's subscription first, or only the subscription. */
export type Lane = 'any' | 'subscription';

/** Runs a request with the Claude subscription, then each credit key; on an unusable key moves to the next one. */
async function withClaude<T extends { usage: Anthropic.Usage }>(tier: ClaudeTier, lane: Lane, work: (client: Anthropic, model: string) => Promise<T>): Promise<T> {
  let away: Error | undefined;
  for (const key of keys) {
    if (dead.has(key.label) || (lane === 'subscription' && key.label !== SUBSCRIPTION_LABEL)) continue;
    try {
      const request = () => withClaudeModel(key.client, tier, (model) => work(key.client, model));
      const answer = await (key.label === SUBSCRIPTION_LABEL ? whenTheGatewayHasRoom(request) : request());
      if (key.label === SUBSCRIPTION_LABEL && (answer as { parsed_output?: unknown }).parsed_output === null) {
        throw new Error('The Claude subscription returned no parsed answer');
      }
      used.calls++;
      used.input += answer.usage.input_tokens;
      used.output += answer.usage.output_tokens;
      return answer;
    } catch (error) {
      if (keyIsDead(error)) {
        if (!dead.has(key.label)) console.warn(`[claude] key "${key.label}" unusable (${(error as Error).message.slice(0, 80)}), skipping it`);
        dead.add(key.label);
      } else if (claudeIsAway(error)) {
        away = error as Error;
      } else if (key.label === SUBSCRIPTION_LABEL) {
        // A blank, cut off or otherwise unusable subscription answer also goes to the next provider.
        away = error as Error;
        console.warn(`[claude] subscription did not answer (${(error as Error).message.slice(0, 80)}), skipping it`);
      } else {
        throw error;
      }
    }
  }
  throw new NoClaude(away ? `Claude did not answer (${away.message.slice(0, 120)})` : 'No Claude key in the pool can answer');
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
