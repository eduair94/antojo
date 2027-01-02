import { ArrowLeft } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Breadcrumbs } from '@/components/layout/breadcrumbs';
import { JsonLd } from '@/components/layout/json-ld';
import { PageHeader } from '@/components/layout/page-header';
import { Button } from '@/components/ui/button';
import { WeeklyByline, WeeklySections } from '@/components/weekly/weekly-sections';
import { shortDate } from '@/lib/format';
import { describe, fitTitle, pageMetadata } from '@/lib/seo';
import { SITE, absolute } from '@/lib/site';
import { weeklyNote, weeklyNotes } from '@/lib/weekly';
import { WEEKLY_PATH, weeklyPath } from '@/lib/weekly/schema';

type Params = Promise<{ semana: string }>;

export const revalidate = 86400;
/** A note is a file of the release: any other address is not found. */
export const dynamicParams = false;

export const generateStaticParams = () => weeklyNotes().map(({ date }) => ({ semana: date }));

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const note = weeklyNote((await params).semana);
  if (!note) return {};
  return pageMetadata({
    title: fitTitle(note.title, `Novedades del ${shortDate(`${note.date}T12:00:00Z`)}`),
    description: describe(
      `Novedades para comer en Uruguay, ${shortDate(`${note.date}T12:00:00Z`)}.`,
      ...(note.intro.match(/[^.]+\.(?=\s|$)/g) ?? []).map((sentence) => sentence.trim()),
    ),
    path: weeklyPath(note.date),
  });
}

export default async function WeeklyNotePage({ params }: { params: Params }) {
  const note = weeklyNote((await params).semana);
  if (!note) notFound();
  const path = weeklyPath(note.date);
  return (
    <>
      <Breadcrumbs
        items={[
          { name: 'Inicio', href: '/' },
          { name: 'Novedades', href: WEEKLY_PATH },
          { name: shortDate(`${note.date}T12:00:00Z`), href: path },
        ]}
      />
      <JsonLd
        data={{
          '@context': 'https://schema.org',
          '@type': 'Article',
          headline: note.title,
          description: note.intro,
          datePublished: note.date,
          inLanguage: 'es-UY',
          mainEntityOfPage: absolute(path),
          author: { '@type': 'Organization', name: SITE.name, url: absolute('/acerca') },
          publisher: { '@type': 'Organization', name: SITE.name, url: absolute('/') },
          accountablePerson: { '@type': 'Person', name: SITE.owner, url: absolute('/acerca') },
        }}
      />
      <PageHeader title={note.title} lede={note.intro}>
        <WeeklyByline date={note.date} />
      </PageHeader>
      <WeeklySections note={note} />
      <p className="mb-6 max-w-3xl text-sm text-muted-foreground">
        Los precios y los locales son del {shortDate(`${note.from}T12:00:00Z`)} al {shortDate(`${note.date}T12:00:00Z`)}. Los videos son de las dos semanas anteriores a la nota.
        Todo puede haber cambiado: la página de cada local muestra el último precio que leímos y su fecha. Que un local se sume a PedidosYa no quiere decir que haya abierto esa
        semana.
      </p>
      <Button variant="outline" className="h-10" asChild>
        <Link href={WEEKLY_PATH}>
          <ArrowLeft /> Todas las novedades
        </Link>
      </Button>
    </>
  );
}
