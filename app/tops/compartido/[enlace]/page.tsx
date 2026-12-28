import type { Metadata } from 'next';
import { headers } from 'next/headers';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { Breadcrumbs } from '@/components/layout/breadcrumbs';
import { PageHeader } from '@/components/layout/page-header';
import { MakeTop } from '@/components/my-tops/make-top';
import { ReportTop } from '@/components/my-tops/report-top';
import { ShareLink } from '@/components/my-tops/share-link';
import { EntryMark } from '@/components/tops/entry-mark';
import { shortDate } from '@/lib/format';
import { sharedPath, signedBy } from '@/lib/own-tops';
import { clientIp } from '@/lib/rate-limit';
import { describe, fitTitle, pageMetadata } from '@/lib/seo';
import { readSharedTop } from '@/lib/shared-tops';
import { absolute } from '@/lib/site';
import { asPick } from '@/lib/tried';

/** Per request: its author can change it or take it back, and a minute later it must show (lib/shared-tops.ts keeps the reads few). */
export const dynamic = 'force-dynamic';

type Params = Promise<{ enlace: string }>;

const load = cache(async (address: string) => readSharedTop(address, clientIp(await headers())));

/**
 * Never indexed: these are lists by strangers, most of them short, and a page a
 * search engine shows is what spam is written for. A link sent by hand works the same.
 */
export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const top = await load((await params).enlace);
  if (!top) return {};
  const names = top.entries.slice(0, 3).map(({ name }) => name);
  const path = sharedPath(top.address);
  return pageMetadata({
    title: fitTitle(top.title),
    description: describe(`${signedBy(top.author)}: ${names.join(', ')}${top.entries.length > names.length ? ' y más' : ''}.`),
    path,
    index: false,
    // A new version is a new card: networks keep the ones they know.
    cardOf: `${path}/${top.updatedAt}`,
  });
}

/** A top somebody made and shared. Everything in it was written by a visitor: it is shown as text, and links only lead inside this site. */
export default async function SharedTopPage({ params }: { params: Params }) {
  const top = await load((await params).enlace);
  if (!top) notFound();
  const path = sharedPath(top.address);
  return (
    <div className="mx-auto max-w-3xl">
      <Breadcrumbs
        items={[
          { name: 'Inicio', href: '/' },
          { name: 'Tops', href: '/tops' },
          { name: top.title, href: path },
        ]}
      />
      <PageHeader title={<span className="break-words">{top.title}</span>} className="mb-6">
        <p className="text-muted-foreground">
          {signedBy(top.author)}
          {top.updatedAt > 0 ? `, del ${shortDate(new Date(top.updatedAt).toISOString())}` : ''}
        </p>
        {top.intro ? <p className="max-w-2xl text-lg text-pretty break-words">{top.intro}</p> : null}
        <ShareLink url={absolute(path)} title={top.title} from="page" variant="outline" />
      </PageHeader>

      <ol className="mb-8 space-y-3">
        {top.entries.map((entry, index) => (
          <li key={`${index}-${entry.name}`} className="flex items-start gap-3 rounded-2xl border border-border bg-card p-4">
            <span className="tabular w-7 shrink-0 pt-2.5 text-center text-xl font-bold text-muted-foreground">
              <span className="sr-only">Puesto </span>
              {index + 1}
            </span>
            <EntryMark entry={{ name: entry.name, logo: entry.image ?? null }} />
            <div className="min-w-0 flex-1">
              <h2 className="text-lg leading-snug font-bold break-words">
                {entry.href ? (
                  <Link
                    href={entry.href}
                    prefetch={false}
                    className="underline-offset-4 hover:underline focus-visible:rounded focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
                  >
                    {entry.name}
                  </Link>
                ) : (
                  entry.name
                )}
              </h2>
              {entry.detail ? <p className="text-sm break-words text-muted-foreground">{entry.detail}</p> : null}
              {entry.note ? <p className="mt-1.5 text-pretty break-words">{entry.note}</p> : null}
            </div>
          </li>
        ))}
      </ol>

      <section aria-labelledby="el-tuyo" className="mb-8 rounded-2xl border border-border bg-muted/40 p-5">
        <h2 id="el-tuyo" className="text-xl font-bold">
          ¿Vos cómo los ordenarías?
        </h2>
        <p className="mt-1 mb-4 text-muted-foreground">Partí de este top, cambiale el orden, sacá y agregá lugares.</p>
        <div className="flex flex-wrap items-center gap-2">
          <MakeTop from="shared" title={top.title} entries={top.entries.map(asPick)}>
            Hacer mi versión
          </MakeTop>
          <Link href="/tops" className="inline-flex min-h-10 items-center px-2 text-sm font-medium text-primary underline underline-offset-4 hover:decoration-2">
            Ver los tops de Antojo
          </Link>
        </div>
      </section>

      <p className="flex flex-wrap items-center gap-x-3 text-sm text-muted-foreground">
        Lo armó una persona que usa el sitio, no Antojo.
        <ReportTop />
      </p>
    </div>
  );
}
