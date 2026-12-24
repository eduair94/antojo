import Link from 'next/link';
import { Fragment } from 'react';
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from '@/components/ui/breadcrumb';
import { absolute } from '@/lib/site';
import { JsonLd, breadcrumbs } from './json-ld';

/** Visible trail plus its BreadcrumbList structured data. The last item is the current page. */
export function Breadcrumbs({ items }: { items: { name: string; href: string }[] }) {
  return (
    <>
      <Breadcrumb className="mb-4">
        {/* 40 px links for touch; the negative margin keeps the trail as compact as its text. */}
        <BreadcrumbList className="-my-2.5 gap-y-0">
          {items.map((item, index) => (
            <Fragment key={item.href}>
              {index > 0 ? <BreadcrumbSeparator /> : null}
              <BreadcrumbItem>
                {index === items.length - 1 ? (
                  <BreadcrumbPage className="max-w-[16rem] truncate">{item.name}</BreadcrumbPage>
                ) : (
                  <BreadcrumbLink asChild>
                    <Link href={item.href} className="inline-flex h-10 items-center">
                      {item.name}
                    </Link>
                  </BreadcrumbLink>
                )}
              </BreadcrumbItem>
            </Fragment>
          ))}
        </BreadcrumbList>
      </Breadcrumb>
      <JsonLd data={breadcrumbs(items.map((item) => ({ name: item.name, url: absolute(item.href) })))} />
    </>
  );
}
