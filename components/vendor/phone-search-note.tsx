import { PhoneOff } from 'lucide-react';
import { noPhoneSentence, type PhoneSearch } from '@/lib/phone-search';

/**
 * Says, where the phone would be, that Google Maps was searched for the
 * place's phone and has none: the visitor knows it was looked for and does
 * not go looking again. Links to the listing when there is one.
 */
export function PhoneSearchNote({ search }: { search: PhoneSearch | null }) {
  if (!search) return null;
  return (
    <p className="mt-4 flex items-start gap-2 rounded-xl border border-border bg-muted/40 px-3 py-2.5 text-sm text-muted-foreground">
      <PhoneOff className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <span>
        <strong className="font-medium text-foreground">Sin teléfono para pedir.</strong> {noPhoneSentence(search)}
        {search.mapsUrl ? (
          <>
            {' '}
            <a href={search.mapsUrl} rel="nofollow noopener" target="_blank" className="font-medium text-foreground underline underline-offset-2">
              Ver su ficha en Google Maps
              <span className="sr-only"> (se abre en otra pestaña)</span>
            </a>
          </>
        ) : null}
      </span>
    </p>
  );
}
