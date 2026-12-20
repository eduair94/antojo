import type { FeedbackKind, FeedbackSource } from '@/lib/feedback';

/** Asks the page's FeedbackHost (root layout) to open the form. */
export const FEEDBACK_OPEN_EVENT = 'antojo:feedback-open';

export interface FeedbackOpenDetail {
  kind: FeedbackKind;
  source: FeedbackSource;
}

export function openFeedback(detail: FeedbackOpenDetail): void {
  window.dispatchEvent(new CustomEvent<FeedbackOpenDetail>(FEEDBACK_OPEN_EVENT, { detail }));
}

/** The dialog is a chunk of its own: fetched on hover or focus of an entry, or on the first open. */
export const loadFeedbackDialog = () => import('./feedback-dialog');

export function preloadFeedback(): void {
  void loadFeedbackDialog();
}
