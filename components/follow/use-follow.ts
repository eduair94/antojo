'use client';

import { useState } from 'react';
import { askSignIn } from '@/components/auth/ask-sign-in';
import { track, type FollowSource } from '@/lib/analytics';
import type { FollowKind } from '@/lib/follow/subject';
import { follow, unfollow, useFollowedId, type Answer } from './follow-store';
import { tellFollow } from './follow-notice-bus';

export const followKind = (id: string) => id.slice(0, id.indexOf(':')) as FollowKind;

/**
 * Following one thing, from any button: a tap follows it (asking to sign in
 * first when there is no account) and another one stops. What happened is told
 * by the notice at the bottom of the page.
 */
export function useFollow(id: string, source: FollowSource): { following: boolean; busy: boolean; toggle: () => void } {
  const saved = useFollowedId(id);
  const [busy, setBusy] = useState(false);
  const run = async (action: 'add' | 'remove', work: () => Promise<Answer>) => {
    setBusy(true);
    const answer = await work();
    setBusy(false);
    if (answer.ok) track({ name: 'follow', params: { kind: followKind(id), action, source } });
    tellFollow(answer.ok ? { type: action === 'add' ? 'followed' : 'left', id } : { type: 'error', text: answer.error });
  };
  const toggle = () => {
    if (busy) return;
    if (saved) void run('remove', () => unfollow(saved));
    else void askSignIn({ reason: 'follow', onDone: () => void run('add', () => follow(id)) });
  };
  return { following: saved !== undefined, busy, toggle };
}
