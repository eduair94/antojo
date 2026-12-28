import { handleAdminReport } from '@/lib/admin/api';
import { adminApi } from '@/lib/admin/server';

/** The numbers of /admin (lib/admin/api.ts), only for the owner's account. */
export const dynamic = 'force-dynamic';

export const GET = (request: Request) => handleAdminReport(request, adminApi());
