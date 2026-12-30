import { DietPage, dietMetadata, type DietParams } from '@/components/diet/diet-page';

export const revalidate = 1800;

/** The whole country is built with the site; each city's page on its first visit. */
export function generateStaticParams() {
  return [{ ciudad: [] }];
}

export const generateMetadata = ({ params }: DietParams) => dietMetadata('vegetariano', params);

export default function Page({ params }: DietParams) {
  return <DietPage diet="vegetariano" params={params} />;
}
