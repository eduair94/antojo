import Link from 'next/link';
import { RarityBadge } from '@/components/dish/dish-badges';
import { ChipList } from '@/components/layout/chip-list';
import { SectionHeading, Stat } from '@/components/layout/page-header';
import { amount, count, price } from '@/lib/format';
import type { MenuLine } from '@/lib/menu';
import { menuKinds, menuNumbers, priceStanding, signatureDishes, type PriceStanding } from '@/lib/place-profile';
import { dishOfSeller } from '@/lib/taxonomy';
import { cn } from '@/lib/utils';

/** Columns that a few cards fill to the end of the row; any other number goes in three. */
const COLUMNS: Record<number, string> = { 1: '', 2: 'sm:grid-cols-2', 4: 'sm:grid-cols-2' };

/** "16 platos cuestan menos, 2 más o menos lo mismo y 5 más": only the parts that have dishes, the verb in the first. */
function standingText({ compared, below, same, above }: PriceStanding): string {
  const parts = [
    { dishes: below, than: 'menos' },
    { dishes: same, than: 'más o menos lo mismo' },
    { dishes: above, than: 'más' },
  ]
    .filter(({ dishes }) => dishes > 0)
    .map(({ dishes, than }, index) => `${count(dishes)} ${index > 0 ? '' : dishes === 1 ? 'plato cuesta ' : 'platos cuestan '}${than}`);
  const list = new Intl.ListFormat('es', { type: 'conjunction' }).format(parts);
  return `Comparada con el precio típico en Uruguay: ${list}. Contamos los ${count(compared)} que venden al menos 10 lugares.`;
}

const rarityText = (places: number) => (places <= 1 ? 'No lo vimos en ningún otro lugar' : `Lo venden ${count(places)} lugares en Uruguay`);

/**
 * What a menu says about its place, on the pages of a branch and of a place:
 * what it costs, what it mostly sells and how its prices stand, then the
 * dishes few others in the country sell, each linked to its page. Nothing
 * when the menu is too short to say it. `menuHref`: where its whole menu is,
 * on this page or on the branch's; the numbers lead there. `sellers`: the ids
 * of who sells them (lib/taxonomy/line-labels.ts).
 */
export function MenuProfile({ lines, name, menuHref, sellers }: { lines: MenuLine[]; name: string; menuHref: string; sellers: readonly string[] }) {
  const dishOf = dishOfSeller(sellers);
  const toMenu = { href: menuHref, label: 'Ver la carta' };
  const numbers = menuNumbers(lines);
  const kinds = menuKinds(lines, dishOf);
  const standing = priceStanding(lines, dishOf);
  const signature = signatureDishes(lines, dishOf);
  return (
    <>
      {numbers ? (
        <section aria-labelledby="resumen" className="mb-10">
          <SectionHeading id="resumen" title="La carta en resumen" lede={standing ? standingText(standing) : undefined} />
          <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-3">
            <Stat label="Productos" value={count(numbers.items)} link={toMenu} />
            <Stat label="Precio típico" value={price(numbers.median)} accent link={toMenu} />
            <Stat label="Más barato" value={price(numbers.min)} link={toMenu} />
            <Stat label="Más caro" value={price(numbers.max)} link={toMenu} />
          </dl>
          {kinds.length > 1 ? (
            <ChipList
              className="mt-4"
              label={`Lo que más hay en la carta de ${name}`}
              items={kinds.map((kind) => ({ href: kind.href, label: kind.label, meta: count(kind.items) }))}
            />
          ) : null}
        </section>
      ) : null}

      {signature.length > 0 ? (
        <section aria-labelledby="particular" className="mb-10">
          <SectionHeading
            id="particular"
            title="Lo que casi no se encuentra en otro lado"
            lede="Platos y bebidas de esta carta que pocos lugares venden en Uruguay. Tocá uno para ver dónde más hay."
          />
          <ul className={cn('grid gap-3', COLUMNS[signature.length] ?? 'sm:grid-cols-2 lg:grid-cols-3')}>
            {signature.map((dish) => (
              <li key={dish.href}>
                <Link
                  href={dish.href}
                  className="flex h-full flex-col items-start gap-1.5 rounded-xl border border-border bg-card p-4 transition-colors hover:border-primary/40 hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
                >
                  <RarityBadge rarity={dish.rarity} />
                  <span className="leading-snug font-bold break-words">{dish.name}</span>
                  <span className="text-sm text-muted-foreground">{rarityText(dish.places)}</span>
                  {dish.price != null ? <span className="tabular mt-auto pt-1 font-bold">{amount(dish.price, dish.currency)}</span> : null}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </>
  );
}
