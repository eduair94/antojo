import Link from 'next/link';
import { SITE } from '@/lib/site';
import { CATEGORIES } from '@/lib/dishes';

export function SiteFooter() {
  return (
    <footer className="footer">
      <div className="footer__inner">
        <div className="footer__about">
          <p className="footer__name">{SITE.name}</p>
          <p>
            Precios tomados de las cartas que los restaurantes publican para delivery. Cada precio muestra cuándo lo vimos; puede haber cambiado desde entonces. Las imágenes de los
            platos son ilustrativas; las fotos de productos son las que publica cada local.
          </p>
          <p>{SITE.name} es un directorio independiente: no vende comida ni toma pedidos.</p>
        </div>
        <nav aria-label="Platos por categoría">
          <p className="footer__title">Platos</p>
          <ul>
            {CATEGORIES.map((category) => (
              <li key={category.slug}>
                <Link href={`/platos#${category.slug}`}>{category.name}</Link>
              </li>
            ))}
          </ul>
        </nav>
        <nav aria-label="Más">
          <p className="footer__title">Más</p>
          <ul>
            <li>
              <Link href="/barrios">Barrios y ciudades</Link>
            </li>
            <li>
              <Link href="/subas">Subas de precio</Link>
            </li>
            <li>
              <Link href="/negocios">Para negocios</Link>
            </li>
            <li>
              <a href={SITE.apiDocs}>API de datos</a>
            </li>
            <li>
              <a href={SITE.repo}>Código abierto</a>
            </li>
          </ul>
        </nav>
      </div>
    </footer>
  );
}
