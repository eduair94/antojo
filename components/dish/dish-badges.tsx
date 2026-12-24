import { Leaf, Sparkles, WheatOff } from 'lucide-react';
import Link from 'next/link';
import { Badge } from '@/components/ui/badge';
import { drinksPath } from '@/lib/dish-path';
import { CATEGORIES, CUISINES, DIETS, DRINK_TYPES, RARITY, type CategorySlug, type CuisineSlug, type DietSlug, type DrinkTypeSlug, type Rarity } from '@/lib/taxonomy/schema';
import { cn } from '@/lib/utils';

/** "Poco común" / "Exótico" tag; nothing for everyday dishes. */
export function RarityBadge({ rarity, className }: { rarity: Rarity; className?: string }) {
  if (rarity < 2) return null;
  return (
    <Badge className={cn(rarity === 3 ? 'bg-ember text-ember-foreground' : 'bg-gilt text-foreground', className)}>
      <Sparkles aria-hidden="true" />
      {RARITY[rarity]}
    </Badge>
  );
}

const DIET_ICON: Record<DietSlug, typeof Leaf> = { vegano: Leaf, vegetariano: Leaf, 'sin-tacc': WheatOff };

/** Category, cuisine, rarity and stated diets of a dish, each linking to its listing when `links` is on. */
export function DishBadges({
  category,
  cuisine,
  rarity,
  diets,
  drinkType = null,
  links = true,
}: {
  category: CategorySlug;
  cuisine: CuisineSlug;
  rarity: Rarity;
  diets: DietSlug[];
  /** A drink shows its kind (linked to the drinks list) instead of category and cuisine. */
  drinkType?: DrinkTypeSlug | null;
  links?: boolean;
}) {
  const tag = (href: string, label: string) =>
    links ? (
      // The link is 40 px tall around the small badge, so a thumb hits it; the row takes the extra height back.
      <Link href={href} className="group inline-flex h-10 items-center rounded-full outline-none">
        <Badge variant="outline" className="transition-colors group-hover:bg-muted group-focus-visible:border-ring group-focus-visible:ring-3 group-focus-visible:ring-ring/50">
          {label}
        </Badge>
      </Link>
    ) : (
      <Badge variant="outline">{label}</Badge>
    );
  return (
    <div>
      <div className={cn('flex flex-wrap items-center gap-1.5', links && '-my-2.5 gap-y-0')}>
        <RarityBadge rarity={rarity} />
        {drinkType ? (
          tag(drinksPath(drinkType), DRINK_TYPES[drinkType])
        ) : (
          <>
            {tag(`/categoria/${category}`, CATEGORIES[category])}
            {cuisine !== 'internacional' ? tag(`/cocina/${cuisine}`, `Cocina ${CUISINES[cuisine].toLowerCase()}`) : null}
          </>
        )}
        {diets.map((diet) => {
          const Icon = DIET_ICON[diet];
          return (
            <Badge key={diet} variant="secondary">
              <Icon aria-hidden="true" />
              {DIETS[diet]}
            </Badge>
          );
        })}
      </div>
    </div>
  );
}
