'use client';

import { useCallback, useEffect, useSyncExternalStore } from 'react';
import { MAX_ASKED, parseOwnRatings, setOwnRating, type OwnRatings, type Rating, type RatingSummary } from '@/lib/ratings';

/**
 * The faces of every line on the page: this browser's own (localStorage) and
 * everybody's (asked to /api/calificaciones, all the lines of a page together).
 * Without storage they still work for the visit.
 */

const OWN_KEY = 'antojo:calificaciones';
const VOTER_KEY = 'antojo:votante';
/** Lines that come into the page together travel in one request. */
const GATHER_MS = 60;

const NONE: OwnRatings = {};
const listeners = new Set<() => void>();
let own: OwnRatings | null = null;
/** Whether what is in `own` is also in localStorage. */
let stored = true;
let ownVoter: string | null = null;
const results = new Map<string, RatingSummary>();
const asked = new Set<string>();
const problems = new Map<string, string>();
/** Lines with a vote on its way, with the last face the server has. */
const sending = new Map<string, Rating | null>();
let waiting: string[] = [];

const notify = () => {
  for (const listener of listeners) listener();
};

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

/** False in private mode or with the storage full: it is remembered for this visit. */
function write(key: string, value: string): boolean {
  try {
    localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

function ownRatings(): OwnRatings {
  if (own) return own;
  try {
    own = parseOwnRatings(JSON.parse(read(OWN_KEY) ?? 'null'));
  } catch {
    own = NONE;
  }
  return own;
}

function setOwn(line: string, rating: Rating | null): void {
  // Read again, because another tab may have rated since; but what was never stored is only here.
  if (stored) own = null;
  own = setOwnRating(ownRatings(), line, rating);
  stored = write(OWN_KEY, JSON.stringify(own));
}

/** A random number, so a vote can be changed. It says nothing of who gave it. */
function voter(): string {
  ownVoter ??= read(VOTER_KEY);
  if (!ownVoter) {
    ownVoter = crypto.randomUUID();
    write(VOTER_KEY, ownVoter);
  }
  return ownVoter;
}

async function request(method: 'PUT' | 'POST', body: unknown, keepalive = false): Promise<Record<string, unknown>> {
  const response = await fetch('/api/calificaciones', { method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), keepalive });
  const answer = (await response.json().catch(() => null)) as Record<string, unknown> | null;
  if (!response.ok || !answer) throw new Error(typeof answer?.error === 'string' ? answer.error : '');
  return answer;
}

const PROBLEM = 'No pudimos guardar tu calificación. Probá de nuevo.';

/** Sends the line's face, also when the page closes right after the tap (`keepalive`), and again while it changed meanwhile: the last tap wins, here and on the server. */
async function send(line: string): Promise<void> {
  let wanted = ownRatings()[line] ?? null;
  try {
    for (;;) {
      const { result } = (await request('PUT', { line, voter: voter(), rating: wanted }, true)) as { result: RatingSummary | null };
      sending.set(line, wanted);
      if (result) results.set(line, result);
      else results.delete(line);
      const now = ownRatings()[line] ?? null;
      if (now === wanted) break;
      wanted = now;
    }
  } catch (error) {
    // Back to what the server has: a face that stays lit says it was counted.
    setOwn(line, sending.get(line) ?? null);
    problems.set(line, (error instanceof Error && error.message && !(error instanceof TypeError) && error.message) || PROBLEM);
  } finally {
    sending.delete(line);
    notify();
  }
}

export function rate(line: string, rating: Rating | null): void {
  const before = ownRatings()[line] ?? null;
  setOwn(line, rating);
  problems.delete(line);
  if (!sending.has(line)) {
    sending.set(line, before);
    void send(line);
  }
  notify();
}

async function askWaiting(): Promise<void> {
  const lines = waiting;
  waiting = [];
  for (let from = 0; from < lines.length; from += MAX_ASKED) {
    try {
      const answer = await request('POST', { lines: lines.slice(from, from + MAX_ASKED) });
      // A line being rated right now gets its result from its own vote.
      for (const [line, result] of Object.entries(answer.results as Record<string, RatingSummary>)) if (!sending.has(line)) results.set(line, result);
      notify();
    } catch {
      // The results are an extra: without them the page says nothing.
      return;
    }
  }
}

function ask(line: string): void {
  if (asked.has(line)) return;
  asked.add(line);
  if (waiting.push(line) === 1) setTimeout(() => void askWaiting(), GATHER_MS);
}

function onStorage(event: StorageEvent): void {
  if (event.key !== OWN_KEY) return;
  own = null;
  notify();
}

function subscribe(listener: () => void): () => void {
  if (!listeners.size) window.addEventListener('storage', onStorage);
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (!listeners.size) window.removeEventListener('storage', onStorage);
  };
}

/** This browser's face for a line; null on the server and on the first client render. */
export function useOwnRating(line: string): Rating | null {
  return useSyncExternalStore(
    subscribe,
    useCallback(() => ownRatings()[line] ?? null, [line]),
    () => null,
  );
}

/** What people said of a line, once enough did. Asks for it the first time. */
export function useRatingResult(line: string): RatingSummary | null {
  useEffect(() => ask(line), [line]);
  return useSyncExternalStore(
    subscribe,
    useCallback(() => results.get(line) ?? null, [line]),
    () => null,
  );
}

/** Why the last tap on a line was not saved; null when it was. */
export function useRatingProblem(line: string): string | null {
  return useSyncExternalStore(
    subscribe,
    useCallback(() => problems.get(line) ?? null, [line]),
    () => null,
  );
}
