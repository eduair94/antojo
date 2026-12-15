import Link from 'next/link';
import type { PriceChange } from '@/lib/catalog';
import { cityName, percent, price } from '@/lib/format';

const monthYear = new Intl.DateTimeFormat('es-UY', { month: 'short', year: 'numeric', timeZone: 'America/Montevideo' });

/** "$380 en jul. 2022 → $450 hoy": both prices with the date of each reading. */
function readings(change: PriceChange): string {
  const before = change.previousObservedAt ? ` en ${monthYear.format(new Date(change.previousObservedAt))}` : '';
  const after = monthYear.format(new Date(change.at));
  return `${price(change.previousPrice)}${before} → ${price(change.price)} en ${after}`;
}

/** Price changes on enamel: product and place, the percentage, and both readings. */
export function ChangeList({ items, label, showVendor = true }: { items: PriceChange[]; label: string; showVendor?: boolean }) {
  return (
    <ul className="enamel-list" aria-label={label}>
      {items.map((change) => (
        <li key={`${change.vendor.id}-${change.product.id}-${change.at}`}>
          <span>
            {change.product.name}
            {showVendor ? (
              <>
                {' · '}
                <Link href={`/local/${change.vendor.id}`}>{change.vendor.name ?? 'Local'}</Link>
              </>
            ) : null}
          </span>
          <span className={`figure tabular ${(change.changePct ?? 0) > 0 ? 'up' : 'down'}`}>{percent(change.changePct)}</span>
          <span className="meta tabular">
            {readings(change)}
            {showVendor && change.vendor.city ? ` · ${cityName(change.vendor.city)}` : ''}
          </span>
        </li>
      ))}
    </ul>
  );
}
