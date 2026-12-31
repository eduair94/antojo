export type Result<T> = { ok: true; value: T } | { ok: false; error: string };

/** A catalog read whose failure the page tells instead of breaking. */
export async function attempt<T>(work: () => Promise<T>): Promise<Result<T>> {
  try {
    return { ok: true, value: await work() };
  } catch (error) {
    console.error('[catalog]', error instanceof Error ? error.message : JSON.stringify(error));
    return { ok: false, error: 'No pudimos leer los precios en este momento. Probá de nuevo en un rato.' };
  }
}
