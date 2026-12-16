import { TrendingDown, TrendingUp } from 'lucide-react';
import Link from 'next/link';
import type { PriceChange } from '@/lib/catalog';
import { cityName, percent, price } from '@/lib/format';
import { cn } from '@/lib/utils';

const monthYear = new Intl.DateTimeFormat('es-UY', { month: 'short', year: 'numeric', timeZone: 'America/Montevideo' });

/** "$380 en jul. 2022 → $450 en dic. 2026": both prices with the date of each reading. */
function readings(change: PriceChange): string {
  const before = change.previousObservedAt ? ` en ${monthYear.format(new Date(change.previousObservedAt))}` : '';
  const after = monthYear.format(new Date(change.at));
  return `${price(change.previousPrice)}${before} → ${price(change.price)} en ${after}`;
}

/** Price changes: product and place, the percentage, and both readings. */
export function ChangeList({ items, label, showVendor = true }: { items: PriceChange[]; label: string; showVendor?: boolean }) {
  return (
    <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card" aria-label={label}>
      {items.map((change) => {
        const up = (change.changePct ?? 0) > 0;
        const Icon = up ? TrendingUp : TrendingDown;
        return (
          <li key={`${change.vendor.id}-${change.product.id}-${change.at}`} className="flex items-start justify-between gap-4 px-4 py-3">
            <div className="min-w-0">
              <p className="font-medium">
                {change.product.name}
                {showVendor ? (
                  <>
                    <span className="text-muted-foreground"> · </span>
                    <Link href={`/local/${change.vendor.id}`} className="text-primary underline underline-offset-4 hover:decoration-2">
                      {change.vendor.name ?? 'Local'}
                    </Link>
                  </>
                ) : null}
              </p>
              <p className="tabular text-sm text-muted-foreground">
                {readings(change)}
                {showVendor && change.vendor.city ? ` · ${cityName(change.vendor.city)}` : ''}
              </p>
            </div>
            <span className={cn('tabular inline-flex shrink-0 items-center gap-1 text-lg font-bold', up ? 'text-ember' : 'text-primary')}>
              <Icon className="size-4" aria-hidden="true" />
              {percent(change.changePct)}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
