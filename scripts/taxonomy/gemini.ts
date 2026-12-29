/**
 * Gemini in Claude's place, for the requests no Claude key can answer
 * (claude.ts decides when). Paid by the token on this app's own Google key,
 * so the spend of the month and of the run is checked before every call and
 * written after it. Requests already in
 * the air can pass a cap by a little (half a dollar at the very worst).
 */
import type Anthropic from '@anthropic-ai/sdk';
import type { AutoParseableOutputFormat } from '@anthropic-ai/sdk/lib/parser';
import type { ClaudeTier } from './claudeModels';
import type { SpendLedger } from './spend';

interface GeminiModel {
  id: string;
  /** Thinking is billed as output: the lowest level that suits the tier's work. */
  thinkingLevel: 'MINIMAL' | 'LOW';
  /** USD per million tokens. */
  input: number;
  output: number;
}

/** The Gemini model for the work of each Claude tier (list prices of 2026-12, https://aistudio.google.com/docs/pricing). Pinned: the spend is worked out from these prices. */
const GEMINI_MODELS: Readonly<Record<ClaudeTier, GeminiModel>> = {
  haiku: { id: 'gemini-3.5-flash-lite', thinkingLevel: 'MINIMAL', input: 0.3, output: 2.5 },
  sonnet: { id: 'gemini-helium', thinkingLevel: 'LOW', input: 1.5, output: 7.5 },
  opus: { id: 'gemini-4-carbon', thinkingLevel: 'LOW', input: 4, output: 20 },
};

/** Thinking counts against maxOutputTokens: without this room an answer that fits Claude's limit could be cut. */
const THINKING_ROOM = 1024;
const TIMEOUT_MS = 180_000;
const DOWNLOAD_TIMEOUT_MS = 20_000;
/** Waits before asking again after a 429, a 5xx or no connection. */
const RETRY_MS = [2_000, 8_000];

type Part = { text: string } | { inlineData: { mimeType: string; data: string } };

interface GeminiResponse {
  candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] }; finishReason?: string }[];
  promptFeedback?: { blockReason?: string };
  usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number; thoughtsTokenCount?: number };
}

/** The part of a Claude request these scripts use. */
export interface GeminiRequest<T> {
  max_tokens: number;
  system?: Anthropic.MessageCreateParams['system'];
  messages: Anthropic.MessageParam[];
  output_config: { format: AutoParseableOutputFormat<T> };
}

export interface GeminiAnswer<T> {
  answer: T;
  model: string;
  input: number;
  output: number;
  usd: number;
}

export interface GeminiOptions {
  apiKey: string | undefined;
  ledger: SpendLedger;
  monthlyCapUsd: number;
  runCapUsd: number;
  baseUrl?: string;
  retryMs?: readonly number[];
}

export class GeminiFallback {
  /** Google refused the key: asking again only costs time (and the download of the pictures). */
  private rejected = false;

  constructor(private readonly options: GeminiOptions) {}

  get configured(): boolean {
    return Boolean(this.options.apiKey);
  }

  /** Why Gemini cannot be asked now, or null when it can. A ledger that cannot be read counts as a cap reached. */
  unavailable(): string | null {
    if (!this.configured) return 'no GEMINI_API_KEY';
    if (this.rejected) return 'key rejected';
    const { ledger, monthlyCapUsd, runCapUsd } = this.options;
    try {
      const spent = ledger.spent('gemini');
      // Written so that a cap that is not a number closes Gemini instead of opening it.
      if (!(spent.month < monthlyCapUsd)) return `monthly cap of USD ${monthlyCapUsd} reached`;
      if (!(spent.run < runCapUsd)) return `cap of USD ${runCapUsd} per run reached`;
      return null;
    } catch (error) {
      return `spend unknown: ${(error as Error).message}`;
    }
  }

  /** Asks for the same structured answer; throws when Gemini gives none (blocked, cut off, not the asked shape). */
  async ask<T>(tier: ClaudeTier, request: GeminiRequest<T>): Promise<GeminiAnswer<T>> {
    const model = GEMINI_MODELS[tier];
    const system = typeof request.system === 'string' ? request.system : (request.system ?? []).map((block) => block.text).join('\n\n');
    const contents = [];
    for (const { role, content } of request.messages) {
      contents.push({ role: role === 'assistant' ? 'model' : 'user', parts: await toParts(content) });
    }
    const maxOutputTokens = request.max_tokens + THINKING_ROOM;
    const response = await this.send(model, maxOutputTokens, {
      ...(system ? { systemInstruction: { parts: [{ text: system }] } } : {}),
      contents,
      generationConfig: {
        maxOutputTokens,
        thinkingConfig: { thinkingLevel: model.thinkingLevel },
        // 280 tokens a picture, close to what Claude reads of these 384 px thumbnails; the default is 1120.
        mediaResolution: 'MEDIA_RESOLUTION_LOW',
        responseMimeType: 'application/json',
        responseJsonSchema: request.output_config.format.schema,
      },
    });
    const { promptTokenCount: input = 0, candidatesTokenCount = 0, thoughtsTokenCount = 0 } = response.usageMetadata ?? {};
    const output = candidatesTokenCount + thoughtsTokenCount;
    const usd = (input * model.input + output * model.output) / 1e6;
    // Before looking at the answer: a useless one is billed too.
    this.options.ledger.record('gemini', model.id, usd);
    return { answer: request.output_config.format.parse(answerText(response)), model: model.id, input, output, usd };
  }

  private async send(model: GeminiModel, maxOutputTokens: number, body: unknown): Promise<GeminiResponse> {
    const waits = this.options.retryMs ?? RETRY_MS;
    for (let attempt = 0; ; attempt++) {
      let failure: string;
      let answering = false;
      try {
        const response = await fetch(`${this.options.baseUrl || 'https://generativelanguage.googleapis.com'}/v1beta/models/${model.id}:generateContent`, {
          method: 'POST',
          headers: { 'content-type': 'application/json', 'x-goog-api-key': this.options.apiKey! },
          body: JSON.stringify(body),
          signal: AbortSignal.timeout(TIMEOUT_MS),
        });
        answering = response.ok;
        if (response.ok) return (await response.json()) as GeminiResponse;
        const text = await response.text();
        failure = `HTTP ${response.status} ${text.slice(0, 200)}`;
        // A wrong key is a 400 at Google, with its reason at the end of the body.
        if (response.status === 401 || response.status === 403 || text.includes('API_KEY_INVALID')) this.rejected = true;
        if (response.status !== 408 && response.status !== 429 && response.status < 500) attempt = waits.length;
      } catch (error) {
        failure = (error as Error).message;
        // Cut off halfway, or our own time limit: Google may bill an answer nobody saw. It is not asked twice, and counts as the longest answer it could be.
        if (answering || (error as Error).name === 'TimeoutError') {
          this.options.ledger.record('gemini', model.id, (maxOutputTokens * model.output) / 1e6);
          attempt = waits.length;
        }
      }
      if (attempt >= waits.length) throw new Error(`Gemini: ${failure}`);
      await new Promise((resolve) => setTimeout(resolve, waits[attempt] * (0.5 + Math.random())));
    }
  }
}

async function toParts(content: Anthropic.MessageParam['content']): Promise<Part[]> {
  if (typeof content === 'string') return [{ text: content }];
  return Promise.all(
    content.map(async (block): Promise<Part> => {
      if (block.type === 'text') return { text: block.text };
      if (block.type === 'image' && block.source.type === 'url') return { inlineData: await download(block.source.url) };
      if (block.type === 'image' && block.source.type === 'base64') return { inlineData: { mimeType: block.source.media_type, data: block.source.data } };
      throw new Error(`Gemini: no equivalent for a ${block.type} block`);
    }),
  );
}

/** Claude downloads the pictures itself; Gemini gets them inside the request. photos.ts knows this message and retries the others alone. */
async function download(url: string): Promise<{ mimeType: string; data: string }> {
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(DOWNLOAD_TIMEOUT_MS) });
    const mimeType = response.headers.get('content-type')?.split(';')[0].trim() ?? '';
    if (!response.ok || !mimeType.startsWith('image/')) throw new Error(`HTTP ${response.status} ${mimeType}`);
    return { mimeType, data: Buffer.from(await response.arrayBuffer()).toString('base64') };
  } catch (error) {
    throw new Error(`Unable to download the picture (${(error as Error).message})`);
  }
}

function answerText(response: GeminiResponse): string {
  const candidate = response.candidates?.[0];
  if (candidate?.finishReason !== 'STOP') throw new Error(`Gemini: no answer (${candidate?.finishReason ?? response.promptFeedback?.blockReason ?? 'empty response'})`);
  return (candidate.content?.parts ?? []).map((part) => (part.thought ? '' : (part.text ?? ''))).join('');
}
