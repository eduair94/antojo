/**
 * How hard `next build` may lean on the catalog. The catalog is one four-thread machine that also
 * serves visitors, and Next starts a worker per core of the box that builds (11 on box13), each with
 * its own request limit: up to 176 requests at once. On 2026-12-24 every burst of timed-out pages
 * (24, 77, 51, 5 and 4 errors) fell inside a deploy's build, and the catalog was idle otherwise.
 *
 * More requests than the catalog has threads only makes each one slower, so a build keeps one per
 * thread open in total. Fewer workers also means fewer repeated reads: each one loads the
 * restaurants' own menus for itself.
 */
export const BUILD_WORKERS = 2;
export const BUILD_REQUESTS_PER_WORKER = 2;
