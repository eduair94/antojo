import type { Metadata } from 'next';
import { SignInLanding } from '@/components/auth/sign-in-landing';
import { PageHeader } from '@/components/layout/page-header';
import { pageMetadata } from '@/lib/seo';
import { hideLinkScript } from '@/lib/sign-in';

export const revalidate = 1800;

/** Where the link of the email lands. Nothing here for a search engine. */
export const metadata: Metadata = pageMetadata({
  title: 'Ingresar',
  description: 'Entrá con Google o con un enlace a tu correo para tener tus favoritos, direcciones y tops en todos tus dispositivos.',
  path: '/ingresar',
  index: false,
  cardOf: '/',
});

export default function SignInPage() {
  return (
    <>
      {/* Before anything reads the address: the code in it signs in whoever holds it. */}
      <script dangerouslySetInnerHTML={{ __html: hideLinkScript() }} />
      <PageHeader title="Ingresar" className="mb-4" />
      <SignInLanding />
    </>
  );
}
