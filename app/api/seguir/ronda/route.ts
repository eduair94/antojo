import { follows, handleRound } from '@/lib/follow/server';

/** One step of the daily job, asked by the clock of this same process (lib/follow/clock.ts); 404 for anybody else. */
export const dynamic = 'force-dynamic';

export const POST = (request: Request) => handleRound(request, follows());
