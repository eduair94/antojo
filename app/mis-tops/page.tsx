import type { Metadata } from 'next';
import { Suspense } from 'react';
import { MyTops } from '@/components/my-tops/my-tops';
import { Skeleton } from '@/components/ui/skeleton';
import { OWN_TOPS_PATH } from '@/lib/own-tops';
import { pageMetadata } from '@/lib/seo';
import { allTops, topPath } from '@/lib/tops';

export const revalidate = 86400;

/** Each visitor's own tops, filled in the browser: nothing here for a search engine. */
export const metadata: Metadata = pageMetadata({
  title: 'Mis tops',
  description: 'Armá tu ranking de lugares y platos, marcá los que probaste y compartilo con un enlace.',
  path: OWN_TOPS_PATH,
  index: false,
  cardOf: '/tops',
});

export default function MyTopsPage() {
  const foods = allTops().map((top) => ({ slug: top.slug, name: top.name, href: topPath(top), total: top.list.entries.length }));
  return (
    // It reads ?top= in the browser, so the page itself stays static.
    <Suspense fallback={<Skeleton className="h-64 w-full rounded-2xl" />}>
      <MyTops foods={foods} />
    </Suspense>
  );
}
