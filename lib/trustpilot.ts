import { z } from 'zod';
import { SITE_HOST } from './site';

/** What the site shows of its own Trustpilot page. */
export interface SiteReviews {
  /** TrustScore, 1 to 5 with one decimal; null while there are no reviews. */
  score: number | null;
  /** Every review the page has, not only the ones listed here. */
  total: number;
  reviews: SiteReview[];
}

export interface SiteReview {
  id: string;
  author: string;
  rating: number;
  title: string;
  /** Empty when it only repeats the title. */
  text: string;
  publishedAt: string;
  language: string;
}

/** The latest ones, good and bad alike: choosing by stars would misrepresent the page. */
const SHOWN = 9;

export const TRUSTPILOT = {
  profile: `https://www.trustpilot.com/review/${SITE_HOST}`,
  write: `https://www.trustpilot.com/evaluate/${SITE_HOST}`,
  review: (id: string) => `https://www.trustpilot.com/reviews/${id}`,
} as const;

const Review = z.object({
  id: z.string().min(1),
  rating: z.number().int().min(1).max(5),
  title: z.string().nullish(),
  text: z.string().nullish(),
  language: z.string().nullish(),
  isPending: z.boolean().nullish(),
  dates: z.object({ publishedDate: z.iso.datetime({ offset: true }) }),
  consumer: z.object({ displayName: z.string().nullish() }).nullish(),
});

const Answer = z.object({
  data: z.object({
    pageProps: z.object({
      businessUnit: z.object({ numberOfReviews: z.number().int().min(0), trustScore: z.number().nullish() }),
      reviews: z.array(z.unknown()),
    }),
  }),
});

const clean = (value: string | null | undefined) => (value ?? '').replace(/\s+/g, ' ').trim();

/** Trustpilot fills a missing title with the start of the text, cut with "…". */
const repeats = (title: string, text: string) => text.startsWith(title.replace(/…$/, '').trimEnd());

/** Null when the answer is not a Trustpilot page. A review that cannot be read is left out, not the whole list. */
export function parseSiteReviews(body: unknown): SiteReviews | null {
  const answer = Answer.safeParse(body);
  if (!answer.success) return null;
  const { businessUnit, reviews } = answer.data.data.pageProps;
  const readable = reviews.flatMap((raw) => {
    const parsed = Review.safeParse(raw);
    if (!parsed.success || parsed.data.isPending) return [];
    const { id, rating, language, dates, consumer } = parsed.data;
    const title = clean(parsed.data.title);
    const text = clean(parsed.data.text);
    const repeated = repeats(title, text);
    return [
      {
        id,
        rating,
        author: clean(consumer?.displayName) || 'Anónimo',
        title: repeated ? text : title,
        text: repeated ? '' : text,
        publishedAt: dates.publishedDate,
        language: language || 'es',
      },
    ];
  });
  return {
    score: businessUnit.numberOfReviews > 0 && businessUnit.trustScore ? businessUnit.trustScore : null,
    // Trustpilot's own count can lag behind its list.
    total: Math.max(businessUnit.numberOfReviews, readable.length),
    reviews: readable.sort((a, b) => b.publishedAt.localeCompare(a.publishedAt)).slice(0, SHOWN),
  };
}
