import { askClaude } from '../taxonomy/claude';

/**
 * The rankings ask Claude through the owner's subscription only (the CLI
 * gateway, CLAUDE_CLI_API_KEY), never with paid credits (owner, 2026-12-23).
 * When it does not answer the step says so, and the next run asks for the rest.
 */
export const ask = <T>(request: Parameters<typeof askClaude<T>>[0], tier: 'haiku' | 'sonnet' = 'haiku') => askClaude<T>(request, tier, 'subscription');

/** Requests in flight: it is one subscription, shared with other projects. */
export const IN_FLIGHT = 4;
