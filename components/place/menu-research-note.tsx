import { Check, Minus } from 'lucide-react';
import { TrackLink } from '@/components/analytics/track-link';
import type { MenuResearch } from '@/lib/catalog';
import { researchLines } from '@/lib/menu-research';

/**
 * Where we looked for a place's menu: each source tried and what it gave,
 * linked so the visitor can check it. Nothing when it was never looked for.
 */
export function MenuResearchNote({ research, placeId, className }: { research: MenuResearch | null | undefined; placeId: string; className?: string }) {
  const lines = researchLines(research);
  if (!lines.length) return null;
  return (
    <ul className={className ?? 'space-y-2 text-sm'} aria-label="Dónde buscamos la carta">
      {lines.map((line) => (
        <li key={line.url} className="flex items-start gap-2">
          {line.found ? (
            <Check className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
          ) : (
            <Minus className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          )}
          <span className="min-w-0 break-words">
            <TrackLink
              href={line.url}
              rel="nofollow noopener"
              target="_blank"
              className="underline underline-offset-2"
              event={{ name: 'outbound_place', params: { place_id: placeId, target: 'menu' } }}
            >
              {line.label}
              <span className="sr-only"> (se abre en otra pestaña)</span>
            </TrackLink>
            : {line.outcome}
          </span>
        </li>
      ))}
    </ul>
  );
}
