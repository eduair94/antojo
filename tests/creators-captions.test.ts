import { describe, expect, it } from 'vitest';
import { json3Cues, timedText, vttCues } from '../scripts/creators/captions';

describe('what is said in a video, and when', () => {
  it('reads the captions of TikTok', () => {
    const vtt = 'WEBVTT\n\n\n00:00:00.400 --> 00:00:02.160\nBueno, pedido superpopular.\n\n00:01:05.720 --> 00:01:06.800\nen Burger Vilas,\n';
    expect(vttCues(vtt)).toEqual([
      { at: 0, text: 'Bueno, pedido superpopular.' },
      { at: 65, text: 'en Burger Vilas,' },
    ]);
  });

  it('reads the captions of YouTube, without the sound notes', () => {
    expect(json3Cues({ events: [{ tStartMs: 1500, segs: [{ utf8: '[música]' }] }, {}, { tStartMs: 62_900, segs: [{ utf8: 'la mejor ' }, { utf8: 'pizza' }] }] })).toEqual([
      { at: 62, text: 'la mejor pizza' },
    ]);
  });

  it('marks the second now and then, not in every phrase', () => {
    const cues = [0, 5, 19, 21, 30, 95].map((at) => ({ at, text: `t${at}` }));
    expect(timedText(cues)).toBe('[0] t0 t5 t19 [21] t21 t30 [95] t95');
    expect(timedText([])).toBe('');
  });
});
