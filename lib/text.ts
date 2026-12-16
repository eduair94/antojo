/** Lower-case, accent-free, single-spaced: for comparing what people type. */
export function normalize(value: string): string {
  return value.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
}

/** URL slug: "Pad thaï de pollo" → "pad-thai-de-pollo". */
export function slugify(value: string): string {
  return normalize(value)
    .replace(/ñ/g, 'n')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

/**
 * Key for a product name: normalized, without quantities and packaging noise
 * ("Empanada de carne x 6 (unidad)" → "empanada de carne"), so variants of the
 * same item share one classification.
 */
export function productKey(name: string): string {
  return normalize(name)
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\b\d+\s*\/\s*\d+\b/g, ' ')
    .replace(/\b\d+([.,]\d+)?\s*(u|un|unid|unidades?|uds?|gr?s?|grs|kg|kilos?|ml|cc|lts?|l|cm|porc(ion(es)?)?|pzas?|piezas?)\b\.?/g, ' ')
    .replace(/\bx\s*\d+\b|\b\d+\s*x\b/g, ' ')
    .replace(/^\s*\d+\s+/, '')
    .replace(/[^a-z0-9ñ ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}
