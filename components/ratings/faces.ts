import { Frown, Laugh, Smile, type LucideIcon } from 'lucide-react';
import type { Rating } from '@/lib/ratings';

/** Each face with the color it takes once chosen; the word beside it says the same. */
export const FACES: Record<Rating, { icon: LucideIcon; chosen: string }> = {
  1: { icon: Frown, chosen: 'border-foreground bg-foreground text-background' },
  2: { icon: Smile, chosen: 'border-gilt bg-gilt text-foreground' },
  3: { icon: Laugh, chosen: 'border-ember bg-ember text-ember-foreground' },
};
