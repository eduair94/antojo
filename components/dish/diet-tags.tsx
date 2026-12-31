import { Leaf, MessageCircleQuestion, TriangleAlert, WheatOff } from 'lucide-react';
import type { ReactNode } from 'react';
import { askWords } from '@/lib/diet-pages';
import { cn } from '@/lib/utils';
import { isApto } from '@/lib/diet-fit';
import type { MenuDiet } from '@/lib/menu';
import type { LineDiets } from '@/lib/taxonomy/diets';
import { DIETS, type DietSlug } from '@/lib/taxonomy/schema';

/** What the menu warns, in its own terms. */
export const COELIAC_WARNINGS = { 'no-apto': 'No apto celíacos', trazas: 'Puede tener trazas' } as const;

/** What is known of the kitchen behind a line that itself warns of nothing. */
const KITCHEN = { warns: 'Su carta avisa de gluten o trazas', unread: 'Preguntar si es apto celíacos', clean: null } as const;

const Warning = ({ children }: { children: ReactNode }) => (
  <span className="flex items-start gap-1.5 text-sm font-semibold text-ember">
    <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
    <span>{children}</span>
  </span>
);

/** Beside a count of gluten-free options: how many of them the menu itself says are not for people with coeliac disease. */
function CoeliacWarning({ warned, options }: { warned: number; options: number }) {
  const all = warned === options;
  return (
    <Warning>
      Su carta avisa que {all ? 'no' : `${warned} no`} {warned === 1 ? 'es apta' : 'son aptas'} para celíacos o puede haber trazas
    </Warning>
  );
}

/** On the card of a place with gluten-free options and a menu that warns, on any of its lines. */
export const KitchenWarning = () => <Warning>{KITCHEN.warns}</Warning>;

/** Beside the gluten-free options of a place's menu, whatever it warns: how many of them, or that it does elsewhere. */
export function MenuWarning({ diet }: { diet: MenuDiet }) {
  return diet.warned ? <CoeliacWarning warned={diet.warned} options={diet.count} /> : diet.kitchen === 'warns' ? <KitchenWarning /> : null;
}

export function DietIcon({ diet, className }: { diet: DietSlug; className?: string }) {
  const Icon = diet === 'sin-tacc' ? WheatOff : Leaf;
  return <Icon className={className} aria-hidden="true" />;
}

/**
 * "Preguntar: sin gluten": nobody says the dish is of that diet, its usual
 * recipe suggests it. The one mark of a guess, so it never reads as a stated
 * diet. A span: cards put it inside a button.
 */
export function AskChip({ diets, className }: { diets: readonly DietSlug[]; className?: string }) {
  return (
    <span
      className={cn(
        'inline-flex max-w-full items-center gap-1 rounded-full border border-dashed border-ember/60 bg-gilt/15 px-2 py-0.5 text-xs font-semibold text-foreground',
        className,
      )}
    >
      <MessageCircleQuestion className="size-3.5 shrink-0 text-ember" aria-hidden="true" />
      <span className="min-w-0">Preguntar: {askWords(diets)}</span>
    </span>
  );
}

/**
 * The diets a menu line states, and beside "Sin gluten" what the same line
 * tells people with coeliac disease: some gluten-free lines say they are not
 * for them, and some come from a kitchen whose menu warns elsewhere
 * (`kitchen`), which is said of a line in doubt too. Spans only: cards put them inside a button. A vegan line does
 * not repeat that it is vegetarian. The ones it may be of go last (`ask`; lists
 * leave there only those the visitor filtered by, withDoubts in lib/diet-fit.ts).
 */
export function DietTags({ line }: { line: LineDiets }) {
  const diets = (line.diets ?? []).filter((diet) => diet !== 'vegetariano' || !line.diets?.includes('vegano'));
  const isGlutenFree = diets.includes('sin-tacc');
  const kitchen = line.kitchen && (isGlutenFree || (line.kitchen === 'warns' && line.ask?.includes('sin-tacc'))) ? KITCHEN[line.kitchen] : null;
  const warning = line.coeliac && line.coeliac !== 'apto' ? COELIAC_WARNINGS[line.coeliac] : kitchen;
  return (
    <>
      {diets.map((diet) => (
        <span key={diet} className="inline-flex shrink-0 items-center gap-1 font-medium text-foreground">
          <DietIcon diet={diet} className="size-3.5 shrink-0" />
          {DIETS[diet]}
        </span>
      ))}
      {warning ? (
        <span className="inline-flex max-w-full items-center gap-1 font-semibold text-ember">
          <TriangleAlert className="size-3.5 shrink-0" aria-hidden="true" />
          {warning}
        </span>
      ) : isApto(line) ? (
        <span className="inline-flex shrink-0 items-center gap-1 text-foreground">Dice apto celíacos</span>
      ) : null}
      {line.ask?.length ? <AskChip diets={line.ask} /> : null}
    </>
  );
}
