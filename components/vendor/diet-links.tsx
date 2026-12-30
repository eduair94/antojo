import Link from 'next/link';
import { CoeliacWarning, DietIcon } from '@/components/dish/diet-tags';
import { DIET_PAGES, dietParam } from '@/lib/diet-pages';
import { count } from '@/lib/format';
import type { MenuDiet } from '@/lib/menu';

/** What a place's menu states for each diet, in the place's header, with how many more are worth asking: each one opens the menu with only those lines. */
export function DietLinks({ diets, menuPath }: { diets: readonly MenuDiet[]; menuPath: string }) {
  const gluten = diets.find(({ warned }) => warned);
  const stated = diets.filter(({ count: lines }) => lines > 0);
  return (
    <>
      <span className="-my-2 flex flex-wrap gap-x-4">
        {stated.map(({ diet, count: lines, ask }) => (
          <Link
            key={diet}
            href={`${menuPath}${dietParam([diet])}#carta`}
            prefetch={false}
            className="inline-flex h-10 items-center gap-1.5 rounded-md font-medium underline underline-offset-4 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
          >
            <DietIcon diet={diet} className="size-4 shrink-0 text-primary" />
            {lines === 1 ? `1 opción ${DIET_PAGES[diet].one}` : `${count(lines)} opciones ${DIET_PAGES[diet].word}`}
            {ask ? <span className="font-normal text-muted-foreground">+ {count(ask)} para preguntar</span> : null}
          </Link>
        ))}
      </span>
      {gluten?.warned ? (
        <span className="mt-2 block">
          <CoeliacWarning warned={gluten.warned} options={gluten.count} />
        </span>
      ) : null}
    </>
  );
}
