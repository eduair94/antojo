import { TOP_TIER_ORDER, TOP_TIERS, type TopEntry, type TopTier } from '@/lib/tops/schema';
import { TriedTick } from '@/components/my-tops/tried-button';
import { triedEntryId } from '@/lib/tried';
import { EntryMark } from './entry-mark';
import { TileReach } from './top-reach';
import { TierBadge } from './tier-badge';

/** The tier list at a glance: a row per tier with its places, each leading to its card further down. */
export function TierBoard({
  entries,
  label,
  names,
  top,
}: {
  entries: readonly TopEntry[];
  label: string;
  names?: Record<TopTier, string>;
  /** Slug of the ranking. */ top: string;
}) {
  const rows = TOP_TIER_ORDER.map((tier) => ({ tier, places: entries.filter((entry) => entry.tier === tier) })).filter(({ places }) => places.length > 0);
  return (
    <ul aria-label={label} className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card">
      {rows.map(({ tier, places }) => (
        <li key={tier} className="flex">
          <div className="flex w-11 shrink-0 sm:w-24">
            <TierBadge tier={tier} name={names?.[tier]} className="w-full text-3xl sm:text-5xl" />
          </div>
          <div className="min-w-0 flex-1 p-2.5 sm:p-4">
            <p className="mb-2 text-sm font-semibold" aria-hidden="true">
              {names?.[tier] ?? TOP_TIERS[tier].name}
            </p>
            <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
              {places.map((entry) => (
                <li key={entry.slug}>
                  <a
                    href={`#${entry.slug}`}
                    className="flex h-full min-h-11 items-center gap-2 rounded-xl border border-border bg-background p-1.5 text-sm leading-tight font-medium transition-colors has-data-[reach=likely]:border-primary/60 hover:border-primary/40 hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
                  >
                    <EntryMark entry={entry} size="tiny" />
                    <span className="min-w-0 break-words">
                      {entry.name}
                      <TileReach points={entry.points} />
                    </span>
                    <TriedTick id={triedEntryId(top, entry.slug)} />
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </li>
      ))}
    </ul>
  );
}
