import Link from 'next/link';
import { absolute } from '@/lib/site';
import { JsonLd, breadcrumbs } from './JsonLd';

export function Breadcrumbs({ items }: { items: { name: string; href: string }[] }) {
  return (
    <>
      <nav className="crumbs" aria-label="Estás en">
        <ol>
          {items.map((item, index) => (
            <li key={item.href}>{index === items.length - 1 ? <span aria-current="page">{item.name}</span> : <Link href={item.href}>{item.name}</Link>}</li>
          ))}
        </ol>
      </nav>
      <JsonLd data={breadcrumbs(items.map((item) => ({ name: item.name, url: absolute(item.href) })))} />
    </>
  );
}
