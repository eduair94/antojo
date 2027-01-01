import { handleAsk, handleVote, ratingLimits, ratingStore } from '@/lib/ratings-server';

/** /api/calificaciones: PUT, a vote on a line of a place's menu; POST, the results of the lines a page shows (lib/ratings-server.ts). */
export const dynamic = 'force-dynamic';

// One set of counters for the life of the process.
const limits = ratingLimits();
const deps = () => ({ store: ratingStore(), now: Date.now, limits });

export const PUT = (request: Request) => handleVote(request, deps());
export const POST = (request: Request) => handleAsk(request, deps());
