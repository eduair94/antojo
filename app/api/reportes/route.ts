import { closeReports, handleReport, listReports, reportDepsFromEnv, reportLimits } from '@/lib/reports-server';

/**
 * /api/reportes: POST, a visitor's report on a product or a dish; GET and
 * PATCH, for the review with its token (lib/reports-server.ts).
 */
export const dynamic = 'force-dynamic';

// One set of counters for the life of the process.
const limits = reportLimits();
const deps = () => reportDepsFromEnv(process.env, limits);

export const POST = (request: Request) => handleReport(request, deps());
export const GET = (request: Request) => listReports(request, deps());
export const PATCH = (request: Request) => closeReports(request, deps());
