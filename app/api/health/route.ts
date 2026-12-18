// Liveness for the deploy gate and the CI's public check (deploy/box13): answers
// without touching the catalog, with the commit this build came from.
export const dynamic = 'force-dynamic';

export function GET() {
  return Response.json({ ok: true, commit: process.env.ANTOJO_COMMIT || null }, { headers: { 'Cache-Control': 'no-store' } });
}
