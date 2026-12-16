import Link from 'next/link';
import { PageHeader } from '@/components/layout/page-header';
import { SearchBox } from '@/components/search/search-box';
import { Button } from '@/components/ui/button';

export default function NotFound() {
  return (
    <div className="mx-auto max-w-2xl py-10">
      <PageHeader title="Esta página no existe" lede="La página que buscás no existe o se movió. Buscá un plato o recorré la lista completa.">
        <SearchBox size="lg" className="mt-4" />
      </PageHeader>
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" asChild>
          <Link href="/platos">Ver todos los platos</Link>
        </Button>
        <Button variant="ghost" asChild>
          <Link href="/">Volver al inicio</Link>
        </Button>
      </div>
    </div>
  );
}
