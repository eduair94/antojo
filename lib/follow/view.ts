import type { FollowKind } from './subject';

/** What /api/seguir answers: the account's book as the page shows it. Shared by the server and the browser. */
export interface FollowView {
  id: string;
  kind: FollowKind;
  name: string;
  href: string;
  /** ms since the epoch. */
  since: number;
  gone: boolean;
  /** Newest first. */
  news: { at: number; text: string }[];
}

export interface FollowBookView {
  /** Where the emails go; null when the account has no verified address. */
  email: string | null;
  mail: boolean;
  paused: boolean;
  /** Browsers that get push notices. */
  devices: number;
  /** The server's public key for push notices. */
  pushKey: string;
  follows: FollowView[];
}
