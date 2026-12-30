/**
 * What the /desarrolladores page and /llms.txt say about the catalog API, the
 * remote MCP server and the Agent Skill. Plain data, so the snippets are
 * tested (valid JSON, one URL everywhere) and both pages say the same.
 */
import { SITE } from '@/lib/site';

export const API_URL = 'https://menuapi.digitalshopuy.com';
export const MCP_URL = `${API_URL}/mcp`;
export const OPENAPI_URL = `${API_URL}/openapi.json`;
export const STATUS_URL = `${API_URL}/estado/`;
export const SKILL_ZIP = `${SITE.repo}/releases/download/skill/antojo-skill.zip`;
export const SKILL_SOURCE = `${SITE.repo}/tree/main/plugins/antojo/skills/antojo`;
export const KEY_REQUEST = `${SITE.repo}/issues/new?title=${encodeURIComponent('Clave para la API de Antojo')}`;
/** "owner/repo", what `npx skills add` and the Claude Code marketplace take. */
export const REPO_SLUG = SITE.repo.replace('https://github.com/', '');

export const LIMITS = { keyless: 30, keyed: 120 } as const;

/** The server's name in the official MCP Registry (`server.json`); directories key their listings on it. */
export const MCP_REGISTRY_NAME = 'com.cambio-uruguay.antojo/antojo';
/** Glama imports the registry and scores each server; its lists only accept sites that link back here. */
export const GLAMA_URL = `https://glama.ai/mcp/connectors/${MCP_REGISTRY_NAME}`;

export interface Snippet {
  id: string;
  /** Short name of the client or tool. */
  title: string;
  /** Where the snippet goes or what to click, in one line. */
  where: string;
  code: string;
  /** Language of the code, for the copy label: a command to run or a file to edit. */
  kind: 'shell' | 'json' | 'toml' | 'text';
}

const json = (value: unknown) => JSON.stringify(value, null, 2);

/** The server address on its own, first on the page. */
export const MCP_ADDRESS: Snippet = {
  id: 'mcp-url',
  title: 'Dirección del servidor',
  where: 'HTTP transmitible (Streamable HTTP), sin sesión y sin clave.',
  code: MCP_URL,
  kind: 'text',
};

export const MCP_CLIENTS: Snippet[] = [
  {
    id: 'claude-ai',
    title: 'Claude (web y escritorio)',
    where: 'Configuración → Conectores → Agregar conector personalizado. Pegá la URL; no pide autenticación.',
    code: MCP_URL,
    kind: 'text',
  },
  {
    id: 'chatgpt',
    title: 'ChatGPT',
    where: 'Configuración → Apps y conectores → Configuración avanzada → Modo desarrollador. Después "Crear", pegá la URL y elegí "Sin autenticación". Depende del plan.',
    code: MCP_URL,
    kind: 'text',
  },
  {
    id: 'claude-code',
    title: 'Claude Code',
    where: 'En la terminal:',
    code: `claude mcp add --transport http antojo ${MCP_URL}`,
    kind: 'shell',
  },
  {
    id: 'cursor',
    title: 'Cursor',
    where: 'En ~/.cursor/mcp.json (o .cursor/mcp.json del proyecto):',
    code: json({ mcpServers: { antojo: { url: MCP_URL } } }),
    kind: 'json',
  },
  {
    id: 'vscode',
    title: 'VS Code (Copilot)',
    where: 'En .vscode/mcp.json:',
    code: json({ servers: { antojo: { type: 'http', url: MCP_URL } } }),
    kind: 'json',
  },
  {
    id: 'gemini',
    title: 'Gemini CLI',
    where: 'En ~/.gemini/settings.json:',
    code: json({ mcpServers: { antojo: { httpUrl: MCP_URL } } }),
    kind: 'json',
  },
  {
    id: 'codex',
    title: 'Codex',
    where: 'En ~/.codex/config.toml:',
    code: `[mcp_servers.antojo]\nurl = "${MCP_URL}"`,
    kind: 'toml',
  },
];

export const SKILL_INSTALLS: Snippet[] = [
  {
    id: 'claude-code-plugin',
    title: 'Claude Code',
    where: 'Instala la skill y el servidor MCP juntos:',
    code: `/plugin marketplace add ${REPO_SLUG}\n/plugin install antojo@antojo`,
    kind: 'text',
  },
  {
    id: 'npx-skills',
    title: 'Codex, Cursor, Gemini CLI, Copilot y otros',
    where: 'Con el instalador de skills (necesita Node):',
    code: `npx skills add ${REPO_SLUG}`,
    kind: 'shell',
  },
  {
    id: 'zip',
    title: 'Claude web y escritorio',
    where: 'Bajá el zip y subilo en Configuración → Capacidades → Skills. Permití el dominio menuapi.digitalshopuy.com en las salidas a internet.',
    code: SKILL_ZIP,
    kind: 'text',
  },
];

export const MCP_TOOLS: Array<{ name: string; does: string }> = [
  { name: 'search_products', does: 'Busca un plato o bebida en todas las cartas, con precio, local y foto. Por ciudad, barrio o cerca de un punto.' },
  { name: 'price_stats', does: 'Precio mínimo, mediana y máximo de un plato, en total o por ciudad o por local.' },
  { name: 'search_vendors', does: 'Busca locales de PedidosYa por nombre, ciudad o distancia.' },
  { name: 'get_vendor', does: 'Dirección, horario, puntaje y resumen de la carta de un local.' },
  { name: 'get_vendor_menu', does: 'La carta de un local con sus precios.' },
  { name: 'price_changes', does: 'Subas y bajas de precio, productos nuevos y quitados. Sin clave, las de los últimos 30 días.' },
  { name: 'search_places', does: 'Todos los lugares para comer de Google Maps, estén o no en PedidosYa.' },
  { name: 'search_place_products', does: 'Platos de las cartas que los restaurantes publican en su propia web.' },
  { name: 'search_place_dishes', does: 'Platos que un local nombra en su web o su Instagram sin decir el precio.' },
  { name: 'list_cities', does: 'Ciudades con locales y productos.' },
  { name: 'list_zones', does: 'Barrios y localidades para buscar cerca.' },
  { name: 'dataset_stats', does: 'Cuántos datos hay y de cuándo es la última carta leída.' },
];

export const API_EXAMPLES: Snippet[] = [
  {
    id: 'stats',
    title: 'Precio típico de un plato, por ciudad',
    where: 'Sin clave:',
    code: `curl "${API_URL}/v1/products/stats?q=chivito%20al%20pan&match=name&group_by=city"`,
    kind: 'shell',
  },
  {
    id: 'cheapest',
    title: 'Los más baratos cerca de un barrio',
    where: 'Un resultado por local:',
    code: `curl "${API_URL}/v1/products?q=milanesa%20napolitana&match=name&zone=pocitos&sort=price_asc&per_vendor=1"`,
    kind: 'shell',
  },
  {
    id: 'changes',
    title: 'Las subas de precio más grandes',
    where: 'Con clave, el límite sube:',
    code: `curl -H "X-API-Key: $ANTOJO_API_KEY" "${API_URL}/v1/price-changes?city=montevideo&kind=price&sort=increase"`,
    kind: 'shell',
  },
];

/** Questions that work well with the MCP server or the skill. */
export const SAMPLE_PROMPTS = [
  '¿Dónde está el chivito al pan más barato de Montevideo?',
  '¿Cuánto cuesta una milanesa napolitana en Pocitos y en Cordón?',
  'Tengo una pizzería en el Centro: ¿mi muzzarella a $390 está cara?',
  '¿Qué locales subieron más los precios este mes?',
  'Parrillas en Salto que no están en PedidosYa, con teléfono.',
  '¿Dónde venden ramen cerca de Tres Cruces?',
] as const;
