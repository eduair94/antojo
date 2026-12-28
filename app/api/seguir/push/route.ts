import { after } from 'next/server';
import { followLimits, handlePush } from '@/lib/follow/api';
import { follows } from '@/lib/follow/server';

/** The browsers of an account that get push notices: PUT a subscription, DELETE { endpoint }. */
export const dynamic = 'force-dynamic';

const handler = (request: Request) => handlePush(request, { service: follows(), limits: followLimits, defer: after });

export { handler as DELETE, handler as PUT };
