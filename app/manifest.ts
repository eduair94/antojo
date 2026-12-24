import type { MetadataRoute } from 'next';
import { SITE } from '@/lib/site';

/** Name, colors and icons for "Agregar a la pantalla de inicio". */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: `${SITE.name}: ${SITE.tagline}`,
    short_name: SITE.name,
    description: SITE.description,
    lang: 'es-UY',
    start_url: '/',
    display: 'standalone',
    background_color: '#fbf6ec',
    theme_color: '#fbf6ec',
    categories: ['food', 'lifestyle'],
    icons: [
      { src: '/icon.png', sizes: '512x512', type: 'image/png' },
      { src: '/apple-icon.png', sizes: '180x180', type: 'image/png' },
    ],
    shortcuts: [
      { name: 'Buscar un plato', url: '/buscar' },
      { name: 'Mapa', url: '/mapa' },
      { name: 'Tops', url: '/tops' },
    ],
  };
}
