import Image from 'next/image';
import Link from 'next/link';
import { count } from '@/lib/format';
import { topPath, type Top } from '@/lib/tops';

/** One ranking on /tops and on the home page: its first three and how much people said. */
export function TopIndexCard({ top, priority = false, heading: Heading = 'h2' }: { top: Top; priority?: boolean; heading?: 'h2' | 'h3' }) {
  const { entries, opinions } = top.list;
  return (
    <div className="group/top relative flex h-full flex-col overflow-hidden rounded-2xl border border-border bg-card transition-[box-shadow,translate] duration-200 focus-within:ring-3 focus-within:ring-ring/50 hover:-translate-y-0.5 hover:shadow-md active:translate-y-0">
      {top.dish ? (
        <Image
          src={`/platos/${top.dish}.webp`}
          alt=""
          width={640}
          height={360}
          sizes="(min-width: 1024px) 380px, (min-width: 640px) 50vw, 100vw"
          priority={priority}
          className="aspect-[2/1] w-full bg-secondary object-contain p-3 transition-transform duration-300 group-hover/top:scale-105"
        />
      ) : null}
      <div className="flex flex-1 flex-col gap-3 p-4">
        <Heading className="text-xl leading-snug font-bold">
          <Link href={topPath(top)} className="after:absolute after:inset-0 focus-visible:outline-none">
            {top.title}
          </Link>
        </Heading>
        <ol className="space-y-1">
          {entries.slice(0, 3).map((entry, position) => (
            <li key={entry.slug} className="flex gap-2">
              <span className="tabular w-4 font-bold text-ember">{position + 1}</span>
              <span className="min-w-0 truncate">{entry.name}</span>
            </li>
          ))}
        </ol>
        <p className="tabular mt-auto text-sm text-muted-foreground">
          {count(entries.length)} {top.carta?.ranks ? 'platos' : entries.some(({ kind }) => kind === 'marca') ? 'en la lista' : 'lugares'} ·{' '}
          {top.list.carta
            ? top.carta?.ranks
              ? `en ${count(top.list.carta.places)} cartas`
              : `entre ${count(top.list.carta.places)} que lo venden`
            : `${count(opinions)} opiniones`}
        </p>
      </div>
    </div>
  );
}
