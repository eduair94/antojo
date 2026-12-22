import { TrendingDown, TrendingUp } from 'lucide-react';
import Link from 'next/link';
import type { PriceChange } from '@/lib/catalog';
import { amount, cityName, percent, readingDates } from '@/lib/format';
import { cn } from '@/lib/utils';

/** A price change of a delivery-app line (with its branch) or of a restaurant's own menu (with its currency). */
type ListedChange = Pick<PriceChange, 'at' | 'previousObservedAt' | 'product' | 'price' | 'previousPrice' | 'changePct'> & {
  vendor?: PriceChange['vendor'];
  currency?: 'UYU' | 'USD';
};

/** "$380 en jul 2022 → $450 en dic 2026": both prices with the date of each reading. */
function readings(change: ListedChange): string {
  const dates = readingDates(change.previousObservedAt, change.at);
  return `${amount(change.previousPrice, change.currency)}${dates.before ? ` ${dates.before}` : ''} → ${amount(change.price, change.currency)} ${dates.after}`;
}

/** Price changes: product and place, the percentage, and both readings. */
export function ChangeList({ items, label, showVendor = true }: { items: ListedChange[]; label: string; showVendor?: boolean }) {
  return (
    <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card" aria-label={label}>
      {items.map((change) => {
        const up = (change.changePct ?? 0) > 0;
        const Icon = up ? TrendingUp : TrendingDown;
        const vendor = showVendor ? change.vendor : undefined;
        return (
          <li key={`${change.vendor?.id ?? ''}-${change.product.id}-${change.at}`} className="flex items-start justify-between gap-4 px-4 py-3">
            <div className="min-w-0">
              <p className="font-medium">
                {change.product.name}
                {vendor ? (
                  <>
                    <span className="text-muted-foreground"> · </span>
                    <Link href={`/local/${vendor.id}`} className="text-primary underline underline-offset-4 hover:decoration-2">
                      {vendor.name ?? 'Local'}
                    </Link>
                  </>
                ) : null}
              </p>
              <p className="tabular text-sm text-muted-foreground">
                {readings(change)}
                {vendor?.city ? ` · ${cityName(vendor.city)}` : ''}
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
