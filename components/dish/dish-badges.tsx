import { Leaf, Sparkles, WheatOff } from 'lucide-react';
import Link from 'next/link';
import { Badge } from '@/components/ui/badge';
import { CATEGORIES, CUISINES, DIETS, RARITY, type CategorySlug, type CuisineSlug, type DietSlug, type Rarity } from '@/lib/taxonomy/schema';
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
  links = true,
}: {
  category: CategorySlug;
  cuisine: CuisineSlug;
  rarity: Rarity;
  diets: DietSlug[];
  links?: boolean;
}) {
  const tag = (href: string, label: string) =>
    links ? (
      <Badge variant="outline" asChild>
        <Link href={href}>{label}</Link>
      </Badge>
    ) : (
      <Badge variant="outline">{label}</Badge>
    );
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <RarityBadge rarity={rarity} />
      {tag(`/categoria/${category}`, CATEGORIES[category])}
      {cuisine !== 'internacional' ? tag(`/cocina/${cuisine}`, `Cocina ${CUISINES[cuisine].toLowerCase()}`) : null}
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
  );
}
