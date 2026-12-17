'use client';

import { useRouter } from 'next/navigation';
import type { ComponentProps, FormEvent } from 'react';
import { track } from '@/lib/analytics';

/** Fields that apply on their own when changed: picking a pill, a switch or an option is the decision. Typed numbers wait for Enter. */
function appliesOnChange(target: EventTarget): boolean {
  return target instanceof HTMLSelectElement || (target instanceof HTMLInputElement && (target.type === 'radio' || target.type === 'checkbox'));
}

/**
 * GET filter form. Without JavaScript it is a plain form; with it, submitting
 * navigates in place to a clean URL (empty fields left out) and reports which
 * filters were applied (names only, never values such as coordinates).
 * `autoApply` submits on every pill, switch or select change (the sidebar);
 * the phone sheet waits for its button instead.
 */
export function TrackedFilterForm({ autoApply = false, ...props }: ComponentProps<'form'> & { autoApply?: boolean }) {
  const router = useRouter();
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const query = new URLSearchParams();
    for (const [name, value] of data.entries()) if (typeof value === 'string' && value.trim() !== '' && !query.has(name)) query.set(name, value.trim());
    const used = [...query.keys()].filter((name) => name !== 'q' && name !== 'lat' && name !== 'lng');
    track({ name: 'filter_apply', params: { filters: used.sort().join(',') || 'none' } });
    const action = event.currentTarget.getAttribute('action') ?? window.location.pathname;
    router.push(query.size ? `${action}?${query.toString()}` : action, { scroll: false });
  };
  return <form {...props} onSubmit={submit} onChange={autoApply ? (event) => appliesOnChange(event.target) && event.currentTarget.requestSubmit() : undefined} />;
}
