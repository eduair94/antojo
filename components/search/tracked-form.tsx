'use client';

import type { ComponentProps, FormEvent } from 'react';
import { useNavigation } from '@/components/layout/navigation-progress';
import { track } from '@/lib/analytics';
import { isPageChange } from '@/lib/navigation';
import { readableQuery } from '@/lib/search';
import { overlayOpen, releaseOverlay } from '@/lib/use-overlay-back';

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
 * `carry` is the id of a text box outside this form whose words go along as they
 * are now, so what was typed there and not sent yet is not lost.
 */
export function TrackedFilterForm({ autoApply = false, carry, ...props }: ComponentProps<'form'> & { autoApply?: boolean; carry?: string }) {
  const { navigate } = useNavigation();
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const carried = carry ? document.getElementById(carry) : null;
    if (carried instanceof HTMLInputElement) data.set(carried.name, carried.value);
    const query = formQuery(data);
    const used = [...query.keys()].filter((name) => name !== 'q' && name !== 'lat' && name !== 'lng');
    track({ name: 'filter_apply', params: { filters: used.sort().join(',') || 'none' } });
    const action = event.currentTarget.getAttribute('action') ?? window.location.pathname;
    const href = query.size ? `${action}?${readableQuery(query)}` : action;
    // From the phone sheet (it closes on submit): nothing changed, nothing to load; else the results take the place
    // of the sheet's own history entry, so Back finds the list as it was before the filters.
    const inSheet = overlayOpen();
    if (inSheet && !isPageChange(window.location.href, href)) return;
    if (inSheet) releaseOverlay();
    navigate(href, { scroll: false, replace: inSheet });
  };
  return <form {...props} onSubmit={submit} onChange={autoApply ? (event) => appliesOnChange(event.target) && event.currentTarget.requestSubmit() : undefined} />;
}
