/**
 * A home address typed where a dish goes ("Canelones 1312" in a dish page's
 * box, 2026-12-30): a street and a door number. Analytics must not get it, and
 * the page answers with the way to set an address. It looks for a word, then a
 * number of 3 to 5 digits, also after "Nº", "#" or a comma, that is not an
 * amount ("agua 600 ml", "hasta 500", "combo 1200"). What follows the number
 * may say more of the place ("entre 18 de Julio y San José", "u 301"). One plain expression: lib/tracking-url.ts also writes it into
 * the page's inline script.
 */
export const STREET_AND_NUMBER =
  /^(?!.*\b(?:combo|promo|menu)\b)(?!.*\b(?:(?:menos de|hasta|desde|precio)\s+\$?\s*\d|entre\s+\$?\s*\d+\s+y\s+\$?\s*\d))(?=.*[a-zà-ÿ]{3}[^\d]*[\s,.#º°-]\d{3,5}(?!\d|\s*(?:ml|cc|cl|gr?s?|gramos?|kgs?|l|lts?|litros?|cal|calorias|cm|un?(?!\s*\d)|unidades|pesos|piezas)\b))/i;

export function looksLikeAddress(text: string | null | undefined): boolean {
  return STREET_AND_NUMBER.test(text ?? '');
}
