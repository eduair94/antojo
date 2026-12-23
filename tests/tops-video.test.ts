import { describe, expect, it } from 'vitest';
import { captionText, ownTrack, videoThread } from '../scripts/tops/video';

describe('a video as a conversation', () => {
  it('reads what is said, without the sound notes', () => {
    expect(captionText({ events: [{ segs: [{ utf8: 'Vamos a probar' }, { utf8: '\n' }] }, {}, { segs: [{ utf8: '[música] la mejor' }] }] })).toBe('Vamos a probar la mejor');
  });

  it('takes the language spoken, not a dub or a translation', () => {
    expect(ownTrack(['de-DE-orig', 'en-orig', 'es-US-orig', 'es'], 'en')).toBe('en-orig');
    expect(ownTrack(['es', 'pt-orig'], 'pt-BR')).toBe('pt-orig');
    expect(ownTrack(['es-orig', 'es'], null)).toBe('es');
    expect(ownTrack([], 'es')).toBeUndefined();
  });

  it('keeps who answers whom', () => {
    const thread = videoThread(
      {
        id: 'abc',
        title: 'La mejor pizza de Montevideo',
        channel: 'Canal',
        upload_date: '20260911',
        comments: [
          { id: 'a', parent: 'root', text: 'La mejor es otra', author: '@uno', like_count: 4, timestamp: 1789000000 },
          { id: 'a.b', parent: 'a', text: 'Tal cual', author: '@dos' },
          { id: 'c', parent: 'root', text: ' ' },
        ],
      },
      'Hoy probamos pizza',
    );
    expect(thread).toMatchObject({ id: 'youtube:abc', source: 'youtube', author: 'Canal', at: '2026-09-11', url: 'https://www.youtube.com/watch?v=abc' });
    expect(thread.text).toContain('Hoy probamos pizza');
    expect(thread.comments.map(({ id, parent, score }) => [id, parent, score])).toEqual([
      ['a', null, 4],
      ['a.b', 'a', 0],
    ]);
  });
});
