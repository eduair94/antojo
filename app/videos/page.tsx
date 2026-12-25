import type { Metadata } from 'next';
import { VideoExplorer } from '@/components/creators/video-explorer';
import { VideosNote } from '@/components/creators/video-opinion';
import { Breadcrumbs } from '@/components/layout/breadcrumbs';
import { ItemListLd } from '@/components/layout/item-list-ld';
import { PageHeader } from '@/components/layout/page-header';
import { businessesWithVideos } from '@/lib/creators/list';
import { count } from '@/lib/format';
import { pageMetadata } from '@/lib/seo';

export const revalidate = 1800;

export async function generateMetadata(): Promise<Metadata> {
  const { businesses } = await businessesWithVideos();
  return pageMetadata({
    title: 'Restaurantes con videos de influencers en Uruguay',
    description: `${count(businesses.length)} lugares para comer que probaron influencers uruguayos en TikTok, Instagram y YouTube: qué pidieron, qué les pareció y el video.`,
    path: '/videos',
  });
}

export default async function VideosPage() {
  const { businesses, zones } = await businessesWithVideos();
  return (
    <>
      <Breadcrumbs
        items={[
          { name: 'Inicio', href: '/' },
          { name: 'Videos', href: '/videos' },
        ]}
      />
      <ItemListLd name="Lugares para comer con videos de influencers" path="/videos" items={businesses.map(({ name, path }) => ({ name, path }))} />
      <PageHeader
        title="Dónde comieron los influencers"
        lede="Los lugares que probaron en TikTok, Instagram y YouTube, con lo que pidieron y lo que les pareció, les haya gustado o no."
      />
      <VideoExplorer businesses={businesses} zones={zones} />
      <VideosNote />
    </>
  );
}
