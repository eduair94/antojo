'use client';

import { useSearchParams } from 'next/navigation';
import { useEffect } from 'react';
import { manyOf } from '@/lib/search';
import { DIETS, type DietSlug } from '@/lib/taxonomy/schema';

/**
 * Tells a menu which diets its address asks for (`?dieta=vegetariano`), also when a link of the same page changes it.
 * A component of its own, inside <Suspense>: reading the address keeps out of the server's HTML whatever reads it,
 * and the menu must be in it.
 */
export function DietFromUrl({ onChange }: { onChange: (diets: DietSlug[]) => void }) {
  const asked = manyOf(useSearchParams().getAll('dieta'), DIETS).join(',');
  useEffect(() => onChange(manyOf(asked, DIETS)), [asked, onChange]);
  return null;
}

/** Puts the diets in the address, keeping the rest of it. No state of our own: with it Next would not hear of the change. */
export function writeDiets(diets: readonly DietSlug[]): void {
  const query = new URLSearchParams(window.location.search);
  query.delete('dieta');
  const others = query.toString();
  const all = [others, diets.length > 0 ? `dieta=${diets.join(',')}` : ''].filter(Boolean).join('&');
  window.history.replaceState(null, '', `${window.location.pathname}${all ? `?${all}` : ''}`);
}
