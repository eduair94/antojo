import type { Thread, ThreadComment } from './common';

/** A YouTube video as yt-dlp saves it, turned into a conversation like any other (pure, tested). */

/** The fields used of yt-dlp's `<id>.info.json`. */
export interface VideoInfo {
  id: string;
  title: string;
  channel?: string | null;
  uploader?: string | null;
  description?: string | null;
  /** Language spoken in the video ("es", "pt"). */
  language?: string | null;
  /** YYYYMMDD. */
  upload_date?: string | null;
  like_count?: number | null;
  comment_count?: number | null;
  comments?: { id: string; parent: string; text: string; author?: string | null; like_count?: number | null; timestamp?: number | null }[] | null;
}

/** YouTube's `json3` captions. */
export interface Captions {
  events?: { segs?: { utf8?: string }[] }[];
}

/** What is said in the video, in one paragraph and without "[música]". */
export function captionText(captions: Captions): string {
  return (captions.events ?? [])
    .flatMap((event) => (event.segs ?? []).map((seg) => seg.utf8 ?? ''))
    .join('')
    .replace(/\[[^\]\n]{2,24}\]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** The track in the video's own language: a dubbed video also brings translations of it. */
export function ownTrack(tracks: readonly string[], language: string | null | undefined): string | undefined {
  const own = (language ?? 'es').split('-')[0];
  const rank = (track: string) => {
    const same = track.split('-')[0] === own;
    return (same ? 0 : 4) + (track.endsWith('-orig') ? 1 : same ? 0 : 2);
  };
  return [...tracks].sort((a, b) => rank(a) - rank(b) || a.length - b.length)[0];
}

const day = (compact: string | null | undefined) => (compact ?? '').replace(/^(\d{4})(\d{2})(\d{2})$/, '$1-$2-$3');

export function videoThread(info: VideoInfo, spoken: string): Thread {
  const channel = info.channel || info.uploader || 'YouTube';
  const comments: ThreadComment[] = (info.comments ?? []).flatMap(({ id, parent, text, author, like_count, timestamp }) =>
    text.trim()
      ? [
          {
            id,
            parent: parent === 'root' ? null : parent,
            author: author ?? '',
            score: like_count ?? 0,
            at: timestamp ? new Date(timestamp * 1000).toISOString().slice(0, 10) : '',
            text: text.trim(),
          },
        ]
      : [],
  );
  const description = (info.description ?? '').trim().slice(0, 2000);
  return {
    id: `youtube:${info.id}`,
    source: 'youtube',
    channel,
    url: `https://www.youtube.com/watch?v=${info.id}`,
    title: info.title,
    text: spoken ? `Descripción: ${description}\n\nLo que dice (subtítulos automáticos: los nombres pueden estar mal oídos): ${spoken}` : description,
    author: channel,
    score: info.like_count ?? 0,
    at: day(info.upload_date),
    total: info.comment_count ?? comments.length,
    comments,
  };
}
