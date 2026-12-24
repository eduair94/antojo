import { TOP_TIERS, type TopTier } from '@/lib/tops/schema';
import { cn } from '@/lib/utils';

/** One colour per tier, the same on the board and on the cards. */
const COLORS: Record<TopTier, string> = {
  S: 'bg-ember text-ember-foreground',
  A: 'bg-gilt text-foreground',
  B: 'bg-primary text-primary-foreground',
  C: 'bg-muted text-foreground',
};

/** The letter of a tier on its colour; the name is read out, the letter alone says little. */
export function TierBadge({ tier, name = TOP_TIERS[tier].name, className }: { tier: TopTier; name?: string; className?: string }) {
  return (
    <span className={cn('inline-flex shrink-0 items-center justify-center font-extrabold', COLORS[tier], className)}>
      <span aria-hidden="true">{tier}</span>
      <span className="sr-only">{name}</span>
    </span>
  );
}
