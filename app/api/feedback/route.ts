import { after } from 'next/server';
import { feedbackDepsFromEnv, feedbackLimits, handleFeedback } from '@/lib/feedback-server';

/**
 * POST /api/feedback: a suggestion or a bug report from "¿Algo para mejorar?"
 * (lib/feedback-server.ts). Answers { ok: true, id: "SUG-XXXXX" } or { ok: false, error }.
 */
export const dynamic = 'force-dynamic';

// One set of counters for the life of the process.
const limits = feedbackLimits();

export function POST(request: Request) {
  return handleFeedback(request, feedbackDepsFromEnv(process.env, after, limits));
}
