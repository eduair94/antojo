import { ArrowRight } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { Breadcrumbs } from '@/components/layout/breadcrumbs';
import { Notice, PageHeader, SectionHeading } from '@/components/layout/page-header';
import { Button } from '@/components/ui/button';
import { NewLines, NotePhotos, PriceColumns, VideoCards } from '@/components/weekly/weekly-sections';
import { creatorsData } from '@/lib/creators';
import { shortDate } from '@/lib/format';
import { keepLastGood } from '@/lib/keep-last-good';
import { placePath } from '@/lib/places';
import { pageMetadata } from '@/lib/seo';
import { weeklyNotes } from '@/lib/weekly';
import { newestLines, newestMoves } from '@/lib/weekly/news';
import { priceMoves, videoPicks } from '@/lib/weekly/pick';
import { WEEKLY_PATH, weeklyPath } from '@/lib/weekly/schema';

export const revalidate = 1800;

export const metadata: Metadata = pageMetadata({
  title: 'Novedades para comer en Uruguay',
  description: 'Platos nuevos en las cartas, precios que subieron o bajaron, ofertas, videos de influencers y la nota de la semana con lo que vale la pena mirar.',
  path: WEEKLY_PATH,
});

const VIDEO_DAYS = 30;

export default async function NewsPage() {
  const [changes, lines] = await Promise.all([newestMoves(), newestLines()]);
  keepLastGood(changes, lines);
  const moves = priceMoves(changes.ok ? changes.value : [], 5);
  const since = new Date(Date.now() - VIDEO_DAYS * 86_400_000).toISOString().slice(0, 10);
  const videos = videoPicks(creatorsData(), ({ id, branch, name }) => (branch ? `/local/${id}` : placePath({ id, name })), since);
  const [latest, ...earlier] = weeklyNotes();

  return (
    <>
      <Breadcrumbs
        items={[
          { name: 'Inicio', href: '/' },
          { name: 'Novedades', href: WEEKLY_PATH },
        ]}
      />
      <PageHeader
        title="Qué hay de nuevo para comer"
        lede="Lo que cambió en las cartas de Uruguay. Esta página se actualiza sola varias veces por día, y una vez por semana sale una nota."
      />

      {latest ? (
        <section aria-labelledby="semana" className="mb-10 grid items-center gap-6 rounded-2xl bg-primary p-6 text-primary-foreground sm:p-8 lg:gap-8 lg:has-[ul]:grid-cols-2">
          <div>
            <p className="text-sm text-primary-foreground/85">La nota de la semana, {shortDate(`${latest.date}T12:00:00Z`)}</p>
            <h2 id="semana" className="mt-1 text-2xl font-bold text-balance sm:text-3xl">
              {latest.title}
            </h2>
            <p className="mt-3 text-pretty text-primary-foreground/85">{latest.intro}</p>
            <Button variant="secondary" className="mt-4 h-10" asChild>
              <Link href={weeklyPath(latest.date)}>
                Leer la nota <ArrowRight />
              </Link>
            </Button>
          </div>
          <NotePhotos branches={latest.facts.branches} />
        </section>
      ) : null}

      <section aria-labelledby="platos-nuevos" className="mb-10">
        <SectionHeading id="platos-nuevos" title="Platos nuevos en las cartas" lede="Lo último que vimos por primera vez en una carta, uno por lugar." />
        {!lines.ok ? (
          <Notice report>{lines.error}</Notice>
        ) : lines.value.length > 0 ? (
          <NewLines lines={lines.value} />
        ) : (
          <Notice>Todavía no hay platos nuevos para mostrar.</Notice>
        )}
      </section>

      <section aria-labelledby="precios" className="mb-10">
        <SectionHeading
          id="precios"
          title="Precios que se movieron"
          lede="Las cartas que leímos hace poco, comparadas con la lectura anterior."
          action={
            <Button variant="outline" className="h-10" asChild>
              <Link href="/subas">
                Todas las subas y bajas <ArrowRight />
              </Link>
            </Button>
          }
        />
        {!changes.ok ? (
          <Notice report>{changes.error}</Notice>
        ) : moves.ups.length + moves.downs.length + moves.offers.length > 0 ? (
          <PriceColumns {...moves} />
        ) : (
          <Notice>Todavía no hay cambios de precio para mostrar.</Notice>
        )}
      </section>

      {videos.length > 0 ? (
        <section aria-labelledby="videos" className="mb-10">
          <SectionHeading
            id="videos"
            title="Videos recientes de influencers"
            lede="Una IA resume cada video con nuestras palabras y puede equivocarse. La opinión es de quien lo publicó."
            action={
              <Button variant="outline" className="h-10" asChild>
                <Link href="/videos">
                  Todos los videos <ArrowRight />
                </Link>
              </Button>
            }
          />
          <VideoCards videos={videos} />
        </section>
      ) : null}

      {earlier.length > 0 ? (
        <section aria-labelledby="anteriores" className="mb-4">
          <SectionHeading id="anteriores" title="Notas anteriores" />
          <ul className="divide-y divide-border rounded-xl border border-border bg-card">
            {earlier.map((note) => (
              <li key={note.date}>
                <Link href={weeklyPath(note.date)} className="flex min-h-12 flex-wrap items-center justify-between gap-x-4 px-4 py-2 hover:bg-muted">
                  <span className="font-medium">{note.title}</span>
                  <span className="text-sm text-muted-foreground">{shortDate(`${note.date}T12:00:00Z`)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </>
  );
}
