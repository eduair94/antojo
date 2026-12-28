import { followLimits, handleUnsubscribe } from '@/lib/follow/api';
import { follows } from '@/lib/follow/server';

/** The unsubscribe link of every email: GET asks, POST does it (also from the mail program itself, RFC 8058). */
export const dynamic = 'force-dynamic';

const handler = (request: Request) => handleUnsubscribe(request, { service: follows(), limits: followLimits });

export { handler as GET, handler as POST };
