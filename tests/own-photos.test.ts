import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

import { ownPhotos } from '@/lib/menu-photos';

describe('ownPhotos', () => {
  it('credits each photo with its post and says when it was taken', () => {
    const [photo] = ownPhotos({
      url: 'https://www.instagram.com/tsubo.uy/',
      bio: null,
      logo: null,
      checkedAt: '2026-12-22T00:00:00Z',
      photos: [
        {
          url: 'https://api.test/media/a.webp',
          shows: 'food',
          alt: 'Pan con sal',
          width: 960,
          height: 720,
          postUrl: 'https://www.instagram.com/p/x/',
          takenAt: '2026-10-30T12:00:00Z',
        },
      ],
    });
    expect(photo).toMatchObject({ src: 'https://api.test/media/a.webp', title: 'Pan con sal', source: { href: 'https://www.instagram.com/p/x/' } });
    expect(photo.detail).toMatch(/oct 2026/);
  });

  it('is empty for a place without an account', () => {
    expect(ownPhotos(null)).toEqual([]);
    expect(ownPhotos(undefined)).toEqual([]);
  });
});
