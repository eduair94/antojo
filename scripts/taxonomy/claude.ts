import { join } from 'node:path';
import Anthropic from '@anthropic-ai/sdk';
import type { AutoParseableOutputFormat } from '@anthropic-ai/sdk/lib/parser';
import { AnswerJournal } from './answers';
import { withClaudeModel, type ClaudeTier } from './claudeModels';
import { CACHE_DIR, env } from './common';
import { GeminiFallback } from './gemini';
import { SpendLedger } from './spend';

/**
 * The newest Claude Haiku: the cheapest model, enough for labelling menu items.
 * CLAUDE_CLI_API_KEY asks through the owner's Claude subscription, first
 * (owner, 2026-12-23), and waits when the gateway asks to slow down. When it does not answer, the credit
 * keys do ("label=key,label=key" in CLAUDE_CREDIT_KEYS, or a single
 * ANTHROPIC_API_KEY); a key out of credits or rejected is skipped. A request
 * no Claude key can answer goes to Gemini (gemini.ts, GEMINI_API_KEY), up to
 * GEMINI_MONTHLY_CAP_USD and GEMINI_RUN_CAP_USD.
 */
const MODEL: ClaudeTier = 'haiku';

/** USD per million tokens of the credit keys (list prices of 2026-12; Haiku's for requests up to 100,000 tokens, more than any here). */
const PRICES: Readonly<Record<ClaudeTier, { input: number; output: number }>> = {
  haiku: { input: 0.1, output: 0.5 },
  sonnet: { input: 2, output: 10 },
  opus: { input: 4, output: 20 },
};

interface PooledKey {
  /** For the logs, which are public in GitHub Actions: a credit key goes by its place in the list, never by its account's name. */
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
          const key = entry.slice(entry.indexOf('=') + 1);
          return { label: `credit key ${index + 1}`, client: new Anthropic({ apiKey: key, maxRetries: 4 }) };
        }),
    );
  } else if (process.env.ANTHROPIC_API_KEY) {
    keys.push({ label: 'default', client: new Anthropic({ apiKey: env('ANTHROPIC_API_KEY'), maxRetries: 4 }) });
  }
  return keys;
}

const ledger = new SpendLedger(join(CACHE_DIR, 'ai-spend.jsonl'));
const gemini = new GeminiFallback({
  apiKey: process.env.GEMINI_API_KEY,
  baseUrl: process.env.GEMINI_BASE_URL,
  ledger,
  monthlyCapUsd: Number(process.env.GEMINI_MONTHLY_CAP_USD || 10),
  // A quarter of the month, so one weekly run cannot use it all.
  runCapUsd: Number(process.env.GEMINI_RUN_CAP_USD || 2.5),
});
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
/** Answers of this run that are not Claude's, by model; `usd` only for those paid now. */
const fromGemini = new Map<string, { answers: number; usd: number }>();
process.on('exit', () => {
  if (used.calls > 0) console.log(`[claude] ${used.calls} answers, ${used.input} input tokens, ${used.output} output tokens`);
  if (used.saved > 0) console.log(`[claude] ${used.saved} answers from an earlier run, not paid again`);
  for (const [model, { answers, usd }] of fromGemini) console.log(`[claude] ${answers} answers of this run are from ${model}, not Claude (USD ${usd.toFixed(4)})`);
});

/** ANSWERS_FILE: the review of reports keeps its answers apart, because the cache of GitHub where the others are kept is public. */
const journal = new AnswerJournal(process.env.ANSWERS_FILE || join(CACHE_DIR, 'answers.jsonl'));

type Ask<T> = Omit<Anthropic.MessageCreateParamsNonStreaming, 'model' | 'output_config'> & {
  output_config: Omit<Anthropic.OutputConfig, 'format'> & { format: AutoParseableOutputFormat<T> };
};

/** `usd` is what the answer cost: 0 from the subscription. An answer kept from an earlier run costs nothing and counts no tokens. */
interface Spent {
  input: number;
  output: number;
  usd: number;
}

export interface Answered<T> extends Spent {
  answer: T | null;
  /** The Gemini model that answered in Claude's place; absent when Claude did. For data that is kept: say who said it. */
  fallback?: string;
}

/** Counts an answer that is not Claude's, for the summary of the run. */
function countGemini(model: string, usd: number): void {
  const count = fromGemini.get(model) ?? { answers: 0, usd: 0 };
  fromGemini.set(model, { answers: count.answers + 1, usd: count.usd + usd });
}

/**
 * The one way these scripts ask Claude (tests/answer-journal.test.ts checks
 * it): the parsed answer is on disk before anybody uses it, with the model
 * that gave it, and a request answered in an earlier run is not paid again.
 * `tier` is for the few questions Haiku gets wrong; `lane` keeps a job off
 * everything that is paid, Gemini included (scripts/tops/ask.ts).
 */
export async function askClaude<T>(request: Ask<T>, tier: ClaudeTier = MODEL, lane: Lane = 'any'): Promise<Answered<T>> {
  const key = AnswerJournal.key({ tier, request });
  const known = journal.get(key);
  if (known !== undefined) {
    used.saved++;
    const model = journal.model(key);
    const fallback = model?.startsWith('gemini') ? model : undefined;
    if (fallback) countGemini(fallback, 0);
    return { answer: known as T, input: 0, output: 0, usd: 0, ...(fallback ? { fallback } : {}) };
  }
  try {
    const { message, ...spent } = await withClaude(tier, lane, (client, model) => client.messages.parse({ ...request, model }));
    const answer = message.parsed_output as T | null;
    if (answer !== null) journal.add(key, answer, message.model);
    return { answer, ...spent };
  } catch (error) {
    if (!(error instanceof NoClaude) || lane === 'subscription' || !gemini.configured) throw error;
    const closed = gemini.unavailable();
    if (closed) throw new Error(`${error.message}; Gemini: ${closed}`);
    const { answer, model, ...spent } = await gemini.ask(tier, request);
    journal.add(key, answer, model);
    countGemini(model, spent.usd);
    return { answer, ...spent, fallback: model };
  }
}

/** No key of the pool took the request, and not because of the request: the only case that goes to Gemini. */
class NoClaude extends Error {}

/** Who a job may ask: everyone in order (the owner's subscription, the credit keys, Gemini), or only the subscription. */
export type Lane = 'any' | 'subscription';

/** Runs a request with the Claude subscription, then each credit key; on an unusable key moves to the next one. */
async function withClaude<T extends { usage: Anthropic.Usage; model: string }>(
  tier: ClaudeTier,
  lane: Lane,
  work: (client: Anthropic, model: string) => Promise<T>,
): Promise<Spent & { message: T }> {
  let away: Error | undefined;
  for (const key of keys) {
    if (dead.has(key.label) || (lane === 'subscription' && key.label !== SUBSCRIPTION_LABEL)) continue;
    try {
      const request = () => withClaudeModel(key.client, tier, (model) => work(key.client, model));
      const message = await (key.label === SUBSCRIPTION_LABEL ? whenTheGatewayHasRoom(request) : request());
      if (key.label === SUBSCRIPTION_LABEL && (message as { parsed_output?: unknown }).parsed_output === null) {
        throw new Error('The Claude subscription returned no parsed answer');
      }
      used.calls++;
      const { input_tokens, cache_read_input_tokens, cache_creation_input_tokens, output_tokens: output } = message.usage;
      const input = input_tokens + (cache_read_input_tokens ?? 0) + (cache_creation_input_tokens ?? 0);
      used.input += input;
      used.output += output;
      // The subscription is paid by the month: its answers are not spend.
      if (key.label === SUBSCRIPTION_LABEL) return { message, input, output, usd: 0 };
      const usd = (input * PRICES[tier].input + output * PRICES[tier].output) / 1e6;
      ledger.record('claude', message.model, usd);
      return { message, input, output, usd };
    } catch (error) {
      if (keyIsDead(error)) {
        if (!dead.has(key.label)) console.warn(`[claude] ${key.label} unusable (${(error as Error).message.slice(0, 80)}), skipping it`);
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
