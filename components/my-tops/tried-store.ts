'use client';

import { createSavedStore, useSaved } from '@/components/saved/saved-store';
import { parseTriedBook, type Tried, type TriedBook } from '@/lib/tried';

/** What the visitor marked as tried (components/saved keeps it here and in the account). */
export const triedStore = createSavedStore<Tried>({ key: 'antojo:probados', collection: 'antojo_tried', parse: parseTriedBook });

export const useTried = (): TriedBook => useSaved(triedStore);
