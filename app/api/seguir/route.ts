import { after } from 'next/server';
import { followLimits, handleFollows } from '@/lib/follow/api';
import { follows } from '@/lib/follow/server';

/** What an account follows (lib/follow/api.ts): GET it, POST { id, instead? }, PATCH { mail?, paused? }, DELETE { id } or { all: true }. */
export const dynamic = 'force-dynamic';

const handler = (request: Request) => handleFollows(request, { service: follows(), limits: followLimits, defer: after });

export { handler as DELETE, handler as GET, handler as PATCH, handler as POST };
