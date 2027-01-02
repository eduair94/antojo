/**
 * /llms.txt and /llms-full.txt (https://llmstxt.org): what Antojo is, what it
 * covers, how to search it and where its numbers come from, written for AI
 * assistants that answer and cite. Pure: the counts arrive in an
 * `LlmsSnapshot` (lib/llms.ts builds it from a few aggregate catalog reads and
 * the dish index), so the text is tested without the catalog. A count the
 * catalog could not give is left out, never guessed.
 */
import { API_URL, GLAMA_URL, LIMITS, MCP_REGISTRY_NAME, MCP_TOOLS, MCP_URL, OPENAPI_URL, REPO_SLUG, SKILL_ZIP, STATUS_URL } from './developers';
import { ALL_CARD_DISCOUNTS } from './card-offers';
import { CARD_PLACES_PATH } from './card-places';
import { count, price } from './format';
import { DIET_PAGES } from './diet-pages';
import { DIETS } from './taxonomy/schema';
import { OPEN_PATH } from './open-kinds';
import { RARITIES, SORTS } from './search';
import { SITE, absolute } from './site';

export interface DishLine {
  name: string;
  /** Site path, "/plato/chivito-al-pan". */
  path: string;
  /** Places selling it in the last dish index. */
  vendors: number;
  median: number | null;
  summary?: string;
}

export interface CategoryIndex {
  slug: string;
  label: string;
  dishes: number;
  /** Most sold first; only llms-full.txt lists them. */
  top: DishLine[];
}

export interface LlmsSnapshot {
  /** When the text was generated (ISO). */
  generatedAt: string;
  /** Delivery menus with prices (/v1/stats); null when the catalog did not answer. */
  menus: { products: number; withMenu: number; branches: number; priceChanges: number; lastReadAt: string | null } | null;
  /** Places to eat from Google Maps (/v1/places/facets); null when the catalog did not answer. */
  places: { total: number; onApp: number; departments: number; kinds: { label: string; places: number }[]; shops: { label: string; places: number }[] } | null;
  /** Cities with a /ciudad page (menus with prices), most products first. */
  menuCities: { slug: string; name: string; withMenu: number; products: number }[];
  /** Cities with a /restaurantes/<slug> page, most places first. */
  placeCities: { slug: string; name: string; department: string | null; places: number }[];
  /** Montevideo barrios with a /barrio page, by name. */
  barrios: { slug: string; name: string }[];
  dishPages: number;
  drinkPages: number;
  categories: CategoryIndex[];
  cuisines: { slug: string; label: string; dishes: number }[];
  /** Hand-written dishes that lead the site, with their one-line summary. */
  curated: DishLine[];
  /** Uncommon and exotic dishes, most sold first. */
  exotic: DishLine[];
  /** Most sold drinks. */
  drinks: DishLine[];
}

export function byteLength(text: string): number {
  return new TextEncoder().encode(text).length;
}

/** llms-full.txt stays under this many bytes (assistants read it in one go). */
export const FULL_MAX_BYTES = 150_000;

const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'setiembre', 'octubre', 'noviembre', 'diciembre'];

/** "21 de diciembre de 2026", on Uruguay's clock. */
export function longDate(iso: string): string {
  const date = new Date(Date.parse(iso) - 3 * 3600_000);
  return `${date.getUTCDate()} de ${MONTHS[date.getUTCMonth()]} de ${date.getUTCFullYear()}`;
}

const link = (label: string, path: string) => `[${label}](${absolute(path)})`;

function dishLine(dish: DishLine, withSummary = false): string {
  if (dish.vendors === 0) return `- ${link(dish.name, dish.path)}: sin precio publicado.${withSummary && dish.summary ? ` ${dish.summary}` : ''}`;
  const numbers = [`${count(dish.vendors)} ${dish.vendors === 1 ? 'lugar' : 'lugares'}`, dish.median != null ? `mediana ${price(dish.median)}` : null].filter(Boolean).join(', ');
  const summary = withSummary && dish.summary ? ` ${dish.summary}` : '';
  return `- ${link(dish.name, dish.path)}: ${numbers}.${summary}`;
}

function intro(data: LlmsSnapshot): string {
  const parts = [`${SITE.name} (${SITE.url}) es un directorio de comida de Uruguay centrado en el plato.`];
  if (data.menus) {
    parts.push(
      `Reúne ${count(data.menus.products)} productos con precio de ${count(data.menus.withMenu)} cartas de delivery (de ${count(data.menus.branches)} locales listados)` +
        (data.places ? ` y ${count(data.places.total)} lugares para comer de Google Maps en ${count(data.places.departments)} departamentos.` : '.'),
    );
  } else if (data.places) {
    parts.push(`Lista ${count(data.places.total)} lugares para comer de Google Maps en ${count(data.places.departments)} departamentos.`);
  }
  parts.push(
    `Su índice tiene ${count(data.dishPages)} platos y ${count(data.drinkPages)} bebidas con página propia, en ${count(data.categories.length)} tipos de comida y ${count(data.cuisines.length)} cocinas.`,
  );
  if (data.menus?.lastReadAt) parts.push(`Última carta leída: ${longDate(data.menus.lastReadAt)}.`);
  parts.push(`Cifras de este archivo al ${longDate(data.generatedAt)}.`);
  return parts.join(' ');
}

function coverage(data: LlmsSnapshot): string {
  const lines = ['## Qué cubre', ''];
  const montevideo = data.menuCities.find((city) => city.slug === 'montevideo');
  if (montevideo) {
    lines.push(
      `- Montevideo tiene la mayoría de las cartas: ${count(montevideo.withMenu)} cartas y ${count(montevideo.products)} productos con precio, en ${count(data.barrios.length)} barrios con página propia.`,
    );
  }
  const others = data.menuCities.filter((city) => city.slug !== 'montevideo');
  if (others.length > 0) {
    const shown = others.slice(0, 8).map((city) => `${city.name} (${count(city.withMenu)} cartas)`);
    const rest = others.length > shown.length ? ` y ${count(others.length - shown.length)} ciudades más` : '';
    lines.push(`- Otras ciudades con cartas y precios: ${shown.join(', ')}${rest}. Se suman ciudades a medida que se leen sus cartas (avance: ${STATUS_URL}).`);
  }
  if (data.places) {
    const kinds = data.places.kinds.map((kind) => `${kind.label.toLowerCase()} ${count(kind.places)}`).join(', ');
    lines.push(
      `- Lugares para comer: ${count(data.places.total)} de Google Maps, con o sin delivery (${count(data.places.onApp)} también están en PedidosYa), en ${count(data.placeCities.length)} ciudades con página propia. Por tipo: ${kinds}.`,
    );
    if (data.places.shops.length > 0)
      lines.push(
        `- Dónde comprar bebidas: ${data.places.shops.map((kind) => `${kind.label.toLowerCase()} ${count(kind.places)}`).join(', ')}, en ${absolute('/restaurantes?tipo=licorerias')}.`,
      );
  }
  lines.push(
    `- Platos y bebidas: ${count(data.dishPages)} platos y ${count(data.drinkPages)} bebidas, cada uno con los lugares que lo venden ordenados por precio, su precio típico por ciudad y barrio y fotos de las cartas. También platos exóticos y poco comunes.`,
  );
  if (data.menus)
    lines.push(`- Cambios de precio: ${count(data.menus.priceChanges)} subas y bajas de precio, productos nuevos y productos quitados, registrados entre lecturas de las cartas.`);
  return lines.join('\n');
}

const code = (values: string[]) => values.map((value) => `\`${value}\``).join(', ');

const SEARCH = `## Cómo buscar

- ${link('Buscar un plato', '/buscar?q=chivito')}: escribí un plato o una bebida y aparecen los lugares que lo venden con su precio. Parámetros de la URL: \`q\` (palabras), \`zona\` (barrio o ciudad, por ejemplo \`pocitos\` o \`salto\`), \`orden\` (${code(Object.keys(SORTS))}), \`min\` y \`max\` (precio en pesos), \`cat\` (tipo de comida), \`cocina\`, \`bebida\` (tipo de bebida), \`rareza\` (${Object.entries(
  RARITIES,
)
  .map(([value, label]) => `\`${value}\` ${label.toLowerCase()}`)
  .join(
    ', ',
  )}), \`dieta\` (${code(Object.keys(DIETS))}; varias con coma; lo marcado «Preguntar» no lo dice la carta: hay que confirmarlo con el local), \`oferta=1\`, \`directo=1\` (se puede pedir directo al local), \`tarjeta=1\` (lugares con descuento de algún banco), \`foto=1\`.
- Ejemplo: ${link('milanesa napolitana en Pocitos, de la más barata a la más cara', '/buscar?q=milanesa%20napolitana&zona=pocitos&orden=price_asc')}.
- ${link('Mapa', '/mapa')}: los lugares que venden un plato alrededor de un punto, con el precio más bajo en cada marcador; filtros de abierto ahora, precio, dieta, delivery o retiro.
- Cada plato tiene su página (\`/plato/<plato>\`) y una por ciudad o barrio (\`/plato/<plato>/<zona>\`), por ejemplo ${link('chivito al pan en Montevideo', '/plato/chivito-al-pan/montevideo')}.`;

const HUBS = `## Páginas principales

- ${link('Todos los platos', '/platos')}: agrupados por tipo de comida, con cuántos lugares los venden y la mediana del precio.
- ${link('Bebidas', '/bebidas')}: gaseosas, jugos, café, cervezas, vinos y tragos, con su precio de mercado.
- ${link('Tops de comida según la gente', '/tops')}: una tier list por comida (hamburguesas, pizzas, chivitos, empanadas y más) armada contando opiniones públicas de Internet, con la carta de cada lugar y las fuentes. También los mejores lugares y platos sin gluten, vegetarianos y veganos, según lo que dicen las cartas.
- ${link('Videos de influencers', '/videos')}: los lugares que probaron influencers en TikTok, Instagram y YouTube, con lo que pidieron, lo que les pareció y el video; filtros por barrio o ciudad, tipo de lugar, influencer y opinión.
- ${link('Dónde comer sin gluten', DIET_PAGES['sin-tacc'].path)}, ${link('vegetariano', DIET_PAGES.vegetariano.path)} y ${link('vegano', DIET_PAGES.vegano.path)}: los lugares cuya carta lo dice, con ejemplos y precios, y uno por ciudad (\`/sin-gluten/<ciudad>\`). Que diga "sin gluten" no significa apto para celíacos: un lugar cuya carta avisa de trazas figura con ese aviso, \`?apto=1\` deja solo los que escriben que es apto para celíacos y no avisan de nada, y siempre hay que confirmarlo con el local.
- ${link('Exóticos y poco comunes', '/exoticos')}: platos y bebidas que casi nadie vende en Uruguay, también los que no están en PedidosYa y salen de la carta propia de un local.
- Por tipo de comida (\`/categoria/<tipo>\`), por ejemplo ${link('milanesas', '/categoria/milanesas')}, ${link('pizzas', '/categoria/pizzas')} o ${link('sushi', '/categoria/sushi')}.
- Por cocina del mundo (\`/cocina/<cocina>\`), por ejemplo ${link('uruguaya', '/cocina/uruguaya')}, ${link('peruana', '/cocina/peruana')} o ${link('japonesa', '/cocina/japonesa')}. Los restaurantes de una cocina en una ciudad: \`/cocina/<cocina>/<ciudad>\`, por ejemplo ${link('comida china en Montevideo', '/cocina/china/montevideo')}.
- ${link('Barrios y ciudades', '/barrios')}: qué cuesta cada plato en un barrio de Montevideo (\`/barrio/<barrio>\`) o en una ciudad (\`/ciudad/<ciudad>\`).
- ${link('Restaurantes', '/restaurantes')}: todos los lugares para comer de Uruguay, con o sin delivery, por ciudad (\`/restaurantes/<ciudad>\`) y tipo (\`/restaurantes/<ciudad>/<tipo>\`), por ejemplo ${link('parrillas en Montevideo', '/restaurantes/montevideo/parrillas')}. Cada lugar (\`/restaurante/<nombre>-<id>\`) tiene dirección, teléfono, horario, puntaje de Google y cómo pedir; cada local de delivery (\`/local/<id>\`) tiene su carta con precios y fotos.
- ${link('Abierto ahora', OPEN_PATH)}: los lugares mejor puntuados de Montevideo que están abiertos en este momento, por tipo, y hasta qué hora, según su horario en Google Maps.
- ${link('Descuentos con tarjeta', CARD_PLACES_PATH)}: los lugares para comer donde un banco uruguayo descuenta al pagar con su tarjeta, por día, ciudad y tipo, en lista o en el mapa, con cuánto sale cada plato con la tarjeta. Los descuentos son de Cambio Uruguay y suelen valer al pagar en el local.
- ${link('Cadenas', '/cadenas')}: Grido, McDonald's, Mostaza, La Pasiva y otras (\`/cadena/<nombre>\`): el precio de cada producto, cuánto cambia de un local a otro y todos sus locales.
- ${link('Novedades', '/novedades')}: platos nuevos en las cartas, precios que se movieron y videos recientes, con una nota por semana (\`/novedades/<fecha>\`) escrita con IA a partir de esos datos.
- ${link('Subas de precio', '/subas')}: qué platos subieron o bajaron, con el precio anterior, el nuevo y las fechas.
- ${link('Avisos', '/avisos')}: con una cuenta gratis (Google o un enlace al correo) se puede seguir un local, un plato, una bebida o una búsqueda con el botón «Seguir» de su página. Antojo avisa por correo o con una notificación, una vez por día como máximo, cuando cambia un precio, un local suma platos o aparece otro lugar que lo vende.
- ${link('La comida en números', '/analiticas')}: precio típico de los platos de todos los días, barrios más baratos y más caros, competencia por barrio y subas.
- ${link('Para negocios', '/negocios')}: precio de mercado de cada plato cerca de un local.
- ${link('Quiénes somos', '/acerca')}: quién hace Antojo, de dónde salen los datos y cómo se corrigen. También ${link('Contacto', '/contacto')} y ${link('Términos de uso', '/terminos')}.`;

const SOURCES = `## De dónde salen los datos

- Precios: las cartas que los restaurantes publican en PedidosYa, leídas de nuevo más o menos una vez por semana, y las cartas que algunos publican en su propia web o Instagram (por lo general el precio en el local). Cada precio muestra la fecha en que se leyó. Son precios base en pesos uruguayos, antes del envío y de los agregados.
- Lugares para comer: Google Maps (nombre, tipo, dirección, teléfono, horario y puntaje). No se copian reseñas ni fotos de Google.
- Contactos para pedir directo: OpenStreetMap (ODbL) y Google Maps, asociados a cada local por nombre y distancia.
- Descuentos con tarjeta: [Cambio Uruguay](${ALL_CARD_DISCOUNTS}), asociados a cada lugar por nombre y distancia. Suelen valer al pagar en el local. Los precios de Antojo no los incluyen, salvo para quien elige sus tarjetas en la página: cada precio con tarjeta lo dice.
- Platos: un modelo de IA (Claude Haiku) clasifica cada nombre de producto en un plato, un tipo de comida, una cocina y una rareza; las descripciones escritas así lo dicen en la página. Las ilustraciones de los platos destacados son hechas con IA y lo indican; las fotos de las cartas son de cada restaurante.
- Frescura: las páginas se actualizan varias veces por día con lo último leído. Las cifras por plato del índice (lugares y mediana) son de la última vez que se armó el índice; la página de cada plato lista los precios leídos, local por local.
- Delivery: ninguna fuente publica las zonas de envío, así que una búsqueda con dirección muestra los lugares a 3 km y el local confirma al pedir.
- Antojo es independiente: no está afiliado a PedidosYa ni a Google y no toma pedidos.`;

function faq(data: LlmsSnapshot): string {
  const leaders = data.menuCities
    .filter((city) => city.slug !== 'montevideo')
    .slice(0, 4)
    .map((city) => city.name);
  const names = ['Montevideo', ...leaders];
  const where = names.length > 1 ? `${names.slice(0, -1).join(', ')} y ${names.at(-1)}` : names[0];
  return `## Preguntas frecuentes

- ¿Antojo vende comida o toma pedidos? No. Muestra dónde se vende cada plato y a qué precio; el pedido se hace en la app de delivery o directo al local.
- ¿Los precios incluyen el envío? No. Son el precio de la carta, sin envío ni agregados.
- ¿Qué tan actualizados están? Cada carta se lee de nuevo más o menos una vez por semana y cada precio dice cuándo se leyó. Un precio viejo puede haber cambiado en el local.
- ¿Cubre todo Uruguay? Los lugares para comer, sí (Google Maps). Las cartas con precio están sobre todo en ${where}; se suman ciudades a medida que se leen.
- ¿Cómo encuentro lo más barato cerca? Buscá el plato, elegí tu barrio o tu dirección y ordená por precio o por distancia.
- ¿Cuesta algo? No. El sitio es gratis, se sostiene con anuncios y su código es abierto (MIT).
- ¿Puedo usar los datos en otro programa? Sí: API REST y servidor MCP sin clave (ver abajo). Citá la fuente y la fecha del precio.
- Un dato está mal, ¿cómo lo corrijo? Con el formulario "¿Algo para mejorar?" del pie de cada página. Los teléfonos y webs de los locales se corrigen en OpenStreetMap.`;
}

function developers(): string {
  return `## Datos para programas y asistentes

- ${link('Desarrolladores', '/desarrolladores')}: API, servidor MCP y Agent Skill, en español.
- Servidor MCP (HTTP transmitible, sin clave): ${MCP_URL}. Herramientas: ${MCP_TOOLS.map((tool) => tool.name).join(', ')}. Está en el registro oficial de MCP como \`${MCP_REGISTRY_NAME}\` y en [Glama](${GLAMA_URL}).
- [API REST](${API_URL}/docs) y [OpenAPI 3.1](${OPENAPI_URL}): sin clave hasta ${LIMITS.keyless} pedidos por minuto por IP; con X-API-Key, ${LIMITS.keyed}. Sin clave, el historial de precios es el de los últimos 30 días.
- Agent Skill: \`npx skills add ${REPO_SLUG}\`, en Claude Code \`/plugin marketplace add ${REPO_SLUG}\`, o [el zip](${SKILL_ZIP}).`;
}

const CONTACT = `## Contacto

- ${link('Enviar una sugerencia', '/#sugerencia')} o ${link('reportar un error', '/#reportar-error')}: el formulario "¿Algo para mejorar?" de cada página.
- [Issues en GitHub](${SITE.repo}/issues): el código del sitio es abierto.

## Cómo citar

Citá ${SITE.name} (${SITE.url}) y la fecha en que se leyó el precio, por ejemplo: "según ${SITE.name}, con precios leídos el <fecha>".`;

function header(data: LlmsSnapshot): string {
  return `# ${SITE.name}

> ${SITE.tagline}. Buscás un plato o una bebida y ves qué lugares lo venden, a qué precio y cuánto cuesta en cada ciudad y barrio, con las cartas de delivery y todos los lugares para comer de Google Maps. Gratis, independiente y de código abierto; no toma pedidos.

${intro(data)}`;
}

/** /llms.txt: the summary, the routes and the rules, with links to every hub. */
export function llmsText(data: LlmsSnapshot): string {
  return (
    [
      header(data),
      coverage(data),
      SEARCH,
      HUBS,
      SOURCES,
      faq(data),
      developers(),
      CONTACT,
      `## Optional\n\n- ${link('llms-full.txt', '/llms-full.txt')}: lo mismo y además los índices completos de tipos de comida, cocinas, ciudades y barrios, los platos más vendidos de cada tipo con su precio, y los platos destacados con su descripción.`,
    ].join('\n\n') + '\n'
  );
}

function fullIndexes(data: LlmsSnapshot): string[] {
  const sections: string[] = [];
  sections.push(
    ['## Tipos de comida', '', ...data.categories.map((category) => `- ${link(category.label, `/categoria/${category.slug}`)}: ${count(category.dishes)} platos.`)].join('\n'),
  );
  sections.push(['## Cocinas', '', ...data.cuisines.map((cuisine) => `- ${link(cuisine.label, `/cocina/${cuisine.slug}`)}: ${count(cuisine.dishes)} platos.`)].join('\n'));
  if (data.menuCities.length > 0) {
    sections.push(
      [
        '## Ciudades con cartas y precios',
        '',
        ...data.menuCities.map((city) => `- ${link(city.name, `/ciudad/${city.slug}`)}: ${count(city.withMenu)} cartas, ${count(city.products)} productos.`),
      ].join('\n'),
    );
  }
  if (data.barrios.length > 0) {
    sections.push(['## Barrios de Montevideo', '', ...data.barrios.map((barrio) => `- ${link(barrio.name, `/barrio/${barrio.slug}`)}`)].join('\n'));
  }
  if (data.placeCities.length > 0) {
    sections.push(
      [
        '## Restaurantes por ciudad',
        '',
        ...data.placeCities.map(
          (city) =>
            `- ${link(city.name, `/restaurantes/${city.slug}`)}${city.department && city.department !== city.name ? ` (${city.department})` : ''}: ${count(city.places)} lugares.`,
        ),
      ].join('\n'),
    );
  }
  return sections;
}

function fullDishes(data: LlmsSnapshot): string[] {
  const note =
    'Cifras del último índice de platos: lugares que lo venden y mediana del precio en pesos uruguayos. La página de cada plato lista los precios leídos, local por local.';
  const sections = [['## Platos destacados', '', note, '', ...data.curated.map((dish) => dishLine(dish, true))].join('\n')];
  if (data.exotic.length > 0) sections.push(['## Exóticos y poco comunes', '', ...data.exotic.map((dish) => dishLine(dish, true))].join('\n'));
  if (data.drinks.length > 0) sections.push(['## Bebidas más vendidas', '', ...data.drinks.map((dish) => dishLine(dish))].join('\n'));
  // Last, so the size bound trims these first: the category pages list them all.
  let first = true;
  for (const category of data.categories) {
    if (category.top.length === 0) continue;
    const more = category.dishes > category.top.length ? `\n\nLos ${count(category.dishes)} platos: ${absolute(`/categoria/${category.slug}`)}` : '';
    const heading = first ? '## Los más vendidos de cada tipo de comida\n\n' : '';
    first = false;
    sections.push(`${heading}### ${category.label}\n\n${category.top.map((dish) => dishLine(dish)).join('\n')}${more}`);
  }
  return sections;
}

/** /llms-full.txt: everything in /llms.txt plus the full indexes, bounded by FULL_MAX_BYTES. */
export function llmsFullText(data: LlmsSnapshot): string {
  const head = [header(data), coverage(data), SEARCH, HUBS, SOURCES, faq(data), developers(), CONTACT, ...fullIndexes(data)];
  const text = (parts: string[]) => parts.join('\n\n') + '\n';
  // Dish sections are the bulk: drop from the end until the file fits.
  const dishes = fullDishes(data);
  while (dishes.length > 0 && byteLength(text([...head, ...dishes])) > FULL_MAX_BYTES) dishes.pop();
  return text([...head, ...dishes]);
}
