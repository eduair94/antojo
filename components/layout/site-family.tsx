import { FAMILY } from '@/lib/site';
import { cn } from '@/lib/utils';

const ITEM = 'inline-flex min-h-11 items-center gap-1.5';

/**
 * "Uruguay a la vista": this site is one of four, and here are the other three. Same words, order and symbol
 * on all of them. Drawn twice, one shown: over the header from `md` up, where it scrolls away with the page,
 * and at the end of the footer on phones, where the first screen belongs to the food. Proper names only, so
 * it is not translated.
 */
export function SiteFamily({ place }: { place: 'top' | 'footer' }) {
  const top = place === 'top';
  return (
    <nav
      aria-label={FAMILY.name}
      translate="no"
      className={cn('text-sm', top ? 'hidden border-b border-border bg-secondary text-secondary-foreground md:block' : 'border-t border-primary-foreground/20 md:hidden')}
    >
      <ul className="mx-auto flex max-w-6xl flex-wrap gap-x-5 px-4 py-1 md:gap-x-6 md:py-0">
        <li className="max-md:w-full">
          <a href={FAMILY.page} className={cn(ITEM, 'font-bold underline-offset-4 hover:underline')}>
            {/* Half a sun over the horizon. */}
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true" className="size-4.5">
              <path d="M2 18h20M6 18a6 6 0 0 1 12 0M12 5v3M4 9l2 2M20 9l-2 2" />
            </svg>
            {FAMILY.name}
          </a>
        </li>
        {FAMILY.sites.map(({ name, href }) => (
          <li key={name}>
            {href ? (
              <a href={href} className={cn(ITEM, 'underline-offset-4 hover:underline')}>
                {name}
              </a>
            ) : (
              // The site you are on: a mark besides the colour.
              <span
                aria-current="true"
                className={cn(ITEM, 'relative font-bold after:absolute after:inset-x-0 after:bottom-0 after:h-0.75', top ? 'after:bg-ember' : 'after:bg-current')}
              >
                {name}
              </span>
            )}
          </li>
        ))}
      </ul>
    </nav>
  );
}
