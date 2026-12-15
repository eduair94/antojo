import { SearchIcon, PinIcon } from './icons';
import { LocateButton } from './LocateButton';
import { zoneOptions } from '@/lib/location';

interface Props {
  query?: string;
  zone?: string;
  /** Extra filters kept when the form is submitted again from the results page. */
  hidden?: Record<string, string | undefined>;
  autoFocus?: boolean;
}

/**
 * Plain GET form: it works without JavaScript; the locate button only
 * fills two hidden fields when the browser can share a position.
 */
export async function SearchForm({ query, zone, hidden = {}, autoFocus = false }: Props) {
  const groups = await zoneOptions();
  return (
    <form className="search" action="/buscar" method="get" role="search">
      <label className="search__field search__field--dish">
        <span className="visually-hidden">Plato</span>
        <SearchIcon size={22} />
        <input
          type="search"
          name="q"
          defaultValue={query}
          placeholder="milanesa napolitana"
          autoComplete="off"
          enterKeyHint="search"
          required
          minLength={2}
          maxLength={80}
          autoFocus={autoFocus}
        />
      </label>
      <label className="search__field search__field--place">
        <span className="visually-hidden">Dónde</span>
        <PinIcon size={20} />
        <select name="zona" defaultValue={zone ?? 'montevideo'}>
          {groups.map((group) => (
            <optgroup key={group.label} label={group.label}>
              {group.options.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
        <LocateButton />
      </label>
      {Object.entries(hidden).map(([name, value]) => (value ? <input key={name} type="hidden" name={name} value={value} /> : null))}
      <button type="submit" className="button-ember search__submit">
        Buscar
      </button>
    </form>
  );
}
