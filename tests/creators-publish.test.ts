import { describe, expect, it } from 'vitest';
import { playerUrl, videoUrl } from '../lib/creators/player';
import { videosOf } from '../lib/creators/select';
import { isPaid, publish, type Found } from '../scripts/creators/publish';

const found = ({ video, opinion, link }: { video?: Partial<Found['video']>; opinion?: Partial<Found['opinion']>; link?: Partial<Found['link']> } = {}): Found => ({
  video: { id: 'v1', platform: 'tiktok', creator: '@ana.come', at: '2026-05-01', caption: 'Probamos', spoken: '[0] Llegamos [20] riquísimo', ...video },
  opinion: { name: 'Lo de Ana', account: null, where: null, product: 'chivito', verdict: 'bueno', said: 'destaca la carne jugosa', second: 12, ad: null, own: false, ...opinion },
  link: { placeIds: ['p1'], vendorIds: [], ...link },
});
const none = new Set<string>();

describe('what the site shows of the videos', () => {
  it('keeps good and bad opinions, not videos without one nor the owner praising the place', () => {
    const data = publish(
      [
        found({ opinion: { verdict: 'malo' } }),
        found({ video: { id: 'v2', creator: '@b' }, opinion: { verdict: 'muestra' } }),
        found({ video: { id: 'v3', creator: '@c' }, opinion: { own: true } }),
        found({ video: { id: 'v4', creator: '@d' }, link: { placeIds: [] } }),
      ],
      none,
      '2026-12-23',
    );
    expect(data.opinions).toHaveLength(1);
    expect(data.opinions[0]).toMatchObject({ verdict: 'malo', said: 'Destaca la carne jugosa', second: 12, chain: false });
    expect(data.videos.map(({ id }) => id)).toEqual(['v1']);
  });

  it('says it is paid only when the video does', () => {
    const video = (caption: string, spoken = '') => ({ caption, spoken });
    expect(isPaid(video('Tremendo lugar #publi'))).toBe(true);
    expect(isPaid(video('Invitados por @lodeana a probar la carta'))).toBe(true);
    expect(isPaid(video('Está todo publicado en su cuenta, adentro #madre'))).toBe(false);
    // The words Claude quotes count when they are in the video, across the marks of time too.
    expect(isPaid(video('Probamos', '[0] Hoy nos invitó [20] Lo de Ana a comer'), 'nos invitó Lo de Ana')).toBe(true);
    expect(isPaid(video('Fuimos a la inauguración'), 'es una colaboración paga')).toBe(false);
    expect(publish([found({ video: { caption: 'Gracias por la invitación' }, opinion: { ad: 'gracias por la invitación' } })], none, '').videos[0].ad).toBe(true);
    expect(publish([found({ opinion: { ad: 'publicidad' } })], none, '').videos[0].ad).toBe(false);
  });

  it('opens the video at a second only when its transcript has the marks for it', () => {
    const second = (spoken: string, at: number) => publish([found({ video: { spoken }, opinion: { second: at } })], none, '').opinions[0].second;
    expect(second('[0] Llegamos [20] riquísimo', 25)).toBe(25);
    expect(second('Llegamos y estaba riquísimo', 844)).toBe(0);
    expect(second('[0] Llegamos [20] riquísimo', 844)).toBe(0);
  });

  it('counts once a visit posted on two platforms, and twice when they came back', () => {
    const twice = [found({ video: { id: 'ig', platform: 'instagram', spoken: '' } }), found(), found({ video: { id: 'old', at: '2025-05-01' } })];
    expect(publish(twice, none, '').videos.map(({ id }) => id)).toEqual(['v1', 'old']);
  });

  it('leaves out places closed for good, big chains and suspicions', () => {
    expect(publish([found()], new Set(['p1']), '').opinions).toEqual([]);
    expect(publish([found({ link: { placeIds: Array.from({ length: 13 }, (_, i) => `p${i}`) } })], none, '').opinions).toEqual([]);
    expect(publish([found({ opinion: { said: 'dice que el lugar es sucio' } })], none, '').opinions).toEqual([]);
  });

  it('finds the videos of a place or of a branch: this one before the chain, unpaid before paid', () => {
    const data = publish(
      [
        found({ video: { id: 'paid', creator: '@x', at: '2026-09-01', caption: '#ad' } }),
        found(),
        found({ video: { id: 'chain', creator: '@y', at: '2026-10-01' }, link: { placeIds: ['p1', 'p2'], vendorIds: ['9'] } }),
      ],
      none,
      '',
    );
    expect(videosOf(data, { placeId: 'p1' }).map(({ id }) => id)).toEqual(['v1', 'paid', 'chain']);
    expect(videosOf(data, { vendorIds: ['9'] }).map(({ id, chain }) => [id, chain])).toEqual([['chain', true]]);
    expect(videosOf(data, {})).toEqual([]);
  });
});

describe('addresses of a video', () => {
  it('opens each platform, YouTube at the right second', () => {
    expect(videoUrl({ id: '7', platform: 'tiktok', creator: '@ana' }, 9)).toBe('https://www.tiktok.com/@ana/video/7');
    expect(videoUrl({ id: 'Dh', platform: 'instagram', creator: '@ana' })).toBe('https://www.instagram.com/reel/Dh/');
    expect(videoUrl({ id: 'yt', platform: 'youtube', creator: 'Ana' }, 75)).toBe('https://www.youtube.com/watch?v=yt&t=75s');
    expect(playerUrl({ id: 'yt', platform: 'youtube', creator: 'Ana' }, 75)).toContain('youtube-nocookie.com/embed/yt?autoplay=1&rel=0&playsinline=1&start=75');
  });
});
