'use client';

import type { ComponentProps, FormEvent } from 'react';
import { useNavigation } from '@/components/layout/navigation-progress';
import { track } from '@/lib/analytics';
import { readableQuery } from '@/lib/search';

/**
 * Fields that apply on their own when changed: picking a pill, a switch or an option is the decision. Typed numbers wait for Enter.
 * Boxes of a multiple choice (`data-apply="on-close"`) wait until their list closes, so several can be ticked at once.
 */
function appliesOnChange(target: EventTarget): boolean {
  if (target instanceof Element && target.closest('[data-apply="on-close"]')) return false;
  return target instanceof HTMLSelectElement || (target instanceof HTMLInputElement && (target.type === 'radio' || target.type === 'checkbox'));
}

/** The form's fields as a clean query: empty ones left out, several values of one name (ticked boxes) joined with commas. */
export function formQuery(data: FormData): URLSearchParams {
  const values = new Map<string, string[]>();
  for (const [name, value] of data.entries()) {
    const text = typeof value === 'string' ? value.trim() : '';
    if (!text) continue;
    const list = values.get(name) ?? [];
    if (!list.includes(text)) list.push(text);
    values.set(name, list);
  }
  return new URLSearchParams([...values].map(([name, list]) => [name, list.join(',')]));
}

/**
 * GET filter form. Without JavaScript it is a plain form; with it, submitting
 * navigates in place to a clean URL (empty fields left out) and reports which
 * filters were applied (names only, never values such as coordinates).
 * `autoApply` submits on every pill, switch or select change (the sidebar);
 * the phone sheet waits for its button instead.
 */
export function TrackedFilterForm({ autoApply = false, ...props }: ComponentProps<'form'> & { autoApply?: boolean }) {
  const { navigate } = useNavigation();
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const query = formQuery(new FormData(event.currentTarget));
    const used = [...query.keys()].filter((name) => name !== 'q' && name !== 'lat' && name !== 'lng');
    track({ name: 'filter_apply', params: { filters: used.sort().join(',') || 'none' } });
    const action = event.currentTarget.getAttribute('action') ?? window.location.pathname;
    navigate(query.size ? `${action}?${readableQuery(query)}` : action, { scroll: false });
  };
  return <form {...props} onSubmit={submit} onChange={autoApply ? (event) => appliesOnChange(event.target) && event.currentTarget.requestSubmit() : undefined} />;
}
