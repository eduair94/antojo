/** What is said in a video and when, from the caption files yt-dlp saves. Pure, tested. */

export interface Cue {
  /** Second it starts. */
  at: number;
  text: string;
}

const clean = (text: string) =>
  text
    .replace(/<[^>]+>/g, '')
    .replace(/\[[^\]\n]{2,24}\]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/** WebVTT, as TikTok serves it. */
export function vttCues(vtt: string): Cue[] {
  return vtt.split(/\r?\n\r?\n/).flatMap((block) => {
    const match = /(?:(\d+):)?(\d{1,2}):(\d{2})[.,]\d+\s*-->[^\n]*\n([\s\S]+)/.exec(block);
    const text = match ? clean(match[4]) : '';
    return match && text ? [{ at: Number(match[1] ?? 0) * 3600 + Number(match[2]) * 60 + Number(match[3]), text }] : [];
  });
}

/** YouTube's `json3`. */
export function json3Cues(captions: { events?: { tStartMs?: number; segs?: { utf8?: string }[] }[] }): Cue[] {
  return (captions.events ?? []).flatMap(({ tStartMs = 0, segs = [] }) => {
    const text = clean(segs.map((seg) => seg.utf8 ?? '').join(''));
    return text ? [{ at: Math.floor(tStartMs / 1000), text }] : [];
  });
}

/** How often the transcript says the second. */
export const MARK_SECONDS = 20;

/** One paragraph with the second every 20 of them ("[40] ..."), so the reader can say where a place comes up. */
export function timedText(cues: readonly Cue[]): string {
  let next = 0;
  return cues
    .map(({ at, text }) => {
      if (at < next) return text;
      next = at + MARK_SECONDS;
      return `[${at}] ${text}`;
    })
    .join(' ');
}
