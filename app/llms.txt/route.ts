import { API_URL, GLAMA_URL, LIMITS, MCP_REGISTRY_NAME, MCP_TOOLS, MCP_URL, OPENAPI_URL, REPO_SLUG, SKILL_ZIP, STATUS_URL } from '@/lib/developers';
import { SITE } from '@/lib/site';

export const dynamic = 'force-static';
export const revalidate = 86400;

/** llms.txt (https://llmstxt.org): what the site is and how a model can query its data. */
export function GET() {
  const text = `# ${SITE.name}

> ${SITE.tagline}. Dish-first food directory for Uruguay: where each dish and drink is sold and at what price, from the menus restaurants publish on PedidosYa (read again about weekly) and every place to eat on Google Maps. Independent; not affiliated with PedidosYa or Google; takes no orders.

Prices are base menu prices in Uruguayan pesos (UYU), before delivery fees and options. Every price has the date it was read. Montevideo has the most menus read; other cities are added as they are read (coverage: ${STATUS_URL}).

## Query the data

- [Developers](${SITE.url}/desarrolladores): API, MCP server and Agent Skill, in Spanish.
- MCP server (Streamable HTTP, no key): ${MCP_URL}. Tools: ${MCP_TOOLS.map((tool) => tool.name).join(', ')}. Listed in the official MCP Registry as \`${MCP_REGISTRY_NAME}\` and on [Glama](${GLAMA_URL}).
- [REST API docs](${API_URL}/docs) and [OpenAPI 3.1](${OPENAPI_URL}): no key needed for ${LIMITS.keyless} requests per minute per IP; X-API-Key raises it to ${LIMITS.keyed}.
- Agent Skill: \`npx skills add ${REPO_SLUG}\`, Claude Code \`/plugin marketplace add ${REPO_SLUG}\`, or [the zip](${SKILL_ZIP}).

## Pages

- [Search a dish](${SITE.url}/buscar?q=chivito): places that sell it, by price or distance.
- [Dishes](${SITE.url}/platos) and [drinks](${SITE.url}/bebidas), each with its typical price per city and neighbourhood.
- [Restaurants](${SITE.url}/restaurantes): every place to eat in Uruguay, with or without delivery.
- [Exotic dishes](${SITE.url}/exoticos), [neighbourhoods](${SITE.url}/barrios), [price rises](${SITE.url}/subas).
- [Food in numbers](${SITE.url}/analiticas): typical prices, cheapest and dearest neighbourhoods, competition, price changes.
- [For restaurants](${SITE.url}/negocios): market price of each dish near a place.

## Citing

Cite ${SITE.name} (${SITE.url}) and the date a price was read.
`;
  return new Response(text, { headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'public, max-age=3600, s-maxage=86400' } });
}
