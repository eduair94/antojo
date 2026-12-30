import { Leaf, TriangleAlert, WheatOff } from 'lucide-react';
import type { LineDiets } from '@/lib/taxonomy/diets';
import { DIETS, type DietSlug } from '@/lib/taxonomy/schema';

/** What the menu warns, in its own terms. */
export const COELIAC_WARNINGS = { 'no-apto': 'No apto celíacos', trazas: 'Puede tener trazas' } as const;

/** Beside a count of gluten-free options: how many of them the menu itself says are not for people with coeliac disease. */
export function CoeliacWarning({ warned, options }: { warned: number; options: number }) {
  const all = warned === options;
  return (
    <span className="flex items-start gap-1.5 text-sm font-semibold text-ember">
      <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <span>
        Su carta avisa que {all ? 'no' : `${warned} no`} {warned === 1 ? 'es apta' : 'son aptas'} para celíacos o puede haber trazas
      </span>
    </span>
  );
}

export function DietIcon({ diet, className }: { diet: DietSlug; className?: string }) {
  const Icon = diet === 'sin-tacc' ? WheatOff : Leaf;
  return <Icon className={className} aria-hidden="true" />;
}

/**
 * The diets a menu line states, and beside "Sin gluten" what the same line
 * tells people with coeliac disease: some gluten-free lines say they are not
 * for them. Spans only: cards put them inside a button. A vegan line does not
 * repeat that it is vegetarian.
 */
export function DietTags({ line }: { line: LineDiets }) {
  const diets = (line.diets ?? []).filter((diet) => diet !== 'vegetariano' || !line.diets?.includes('vegano'));
  return (
    <>
      {diets.map((diet) => (
        <span key={diet} className="inline-flex shrink-0 items-center gap-1 font-medium text-foreground">
          <DietIcon diet={diet} className="size-3.5 shrink-0" />
          {DIETS[diet]}
        </span>
      ))}
      {line.coeliac && line.coeliac !== 'apto' ? (
        <span className="inline-flex shrink-0 items-center gap-1 font-semibold text-ember">
          <TriangleAlert className="size-3.5 shrink-0" aria-hidden="true" />
          {COELIAC_WARNINGS[line.coeliac]}
        </span>
      ) : line.coeliac === 'apto' ? (
        <span className="inline-flex shrink-0 items-center gap-1 text-foreground">Dice apto celíacos</span>
      ) : null}
    </>
  );
}
