import { absolute } from '@/lib/site';
import { JsonLd } from './json-ld';

/** Most items named: the first screens of a list, not the thousands behind it. */
const LISTED = 50;

/** A page that is a list of other pages here (dishes, places, rankings), for search engines. Nothing when it is empty. */
export function ItemListLd({ name, path, items }: { name: string; path: string; items: { name: string; path: string }[] }) {
  if (items.length === 0) return null;
  return (
    <JsonLd
      data={{
        '@context': 'https://schema.org',
        '@type': 'ItemList',
        name,
        url: absolute(path),
        numberOfItems: items.length,
        itemListElement: items.slice(0, LISTED).map((item, index) => ({ '@type': 'ListItem', position: index + 1, name: item.name, url: absolute(item.path) })),
      }}
    />
  );
}
