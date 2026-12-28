import type { Metadata } from 'next';
import { AdminPanel } from '@/components/admin/admin-panel';
import { PageHeader } from '@/components/layout/page-header';
import { ADMIN_PATH } from '@/lib/admin/path';
import { pageMetadata } from '@/lib/seo';

export const revalidate = 1800;

/** The owner's panel. This page holds no number: the browser asks for them with the session (app/api/admin/progreso). */
export const metadata: Metadata = pageMetadata({
  title: 'Panel',
  description: 'Panel de administración de Antojo.',
  path: ADMIN_PATH,
  index: false,
  cardOf: '/platos',
});

export default function AdminPage() {
  return (
    <>
      <PageHeader title="Panel" lede="Cuánto de Uruguay tenemos y cómo andan las fuentes." className="mb-5" />
      <AdminPanel />
    </>
  );
}
