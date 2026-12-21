import type { Metadata } from 'next';
import { CollapsibleRow } from '@/components/layout/collapsible-row';
import Link from 'next/link';
import { CodeSnippet } from '@/components/developers/code-snippet';
import { Breadcrumbs } from '@/components/layout/breadcrumbs';
import { PageHeader, SectionHeading } from '@/components/layout/page-header';
import { Button } from '@/components/ui/button';
import { overview } from '@/lib/catalog';
import { attempt } from '@/lib/data';
import {
  API_EXAMPLES,
  API_URL,
  GLAMA_URL,
  KEY_REQUEST,
  LIMITS,
  MCP_ADDRESS,
  MCP_CLIENTS,
  MCP_REGISTRY_NAME,
  MCP_TOOLS,
  OPENAPI_URL,
  SAMPLE_PROMPTS,
  SKILL_INSTALLS,
  SKILL_SOURCE,
  SKILL_ZIP,
  STATUS_URL,
} from '@/lib/developers';
import { count } from '@/lib/format';
import { SITE } from '@/lib/site';

export const revalidate = 1800;

export const metadata: Metadata = {
  title: 'Para desarrolladores: API, MCP y skill de precios de comida',
  description:
    'Precios de las cartas de restaurantes de Uruguay en JSON: API REST sin clave, servidor MCP para Claude, ChatGPT y Cursor, y una skill para agentes de IA. Datos de PedidosYa y Google Maps.',
  alternates: { canonical: '/desarrolladores' },
};

const JUMPS = [
  { href: '#mcp', label: 'Servidor MCP' },
  { href: '#skill', label: 'Skill para agentes' },
  { href: '#api', label: 'API REST' },
  { href: '#datos', label: 'Datos y condiciones' },
];

const link = 'text-primary underline underline-offset-4';

export default async function DevelopersPage() {
  const totals = await attempt(() => overview());

  return (
    <>
      <Breadcrumbs
        items={[
          { name: 'Inicio', href: '/' },
          { name: 'Para desarrolladores', href: '/desarrolladores' },
        ]}
      />
      <PageHeader
        title="Los precios de la comida en Uruguay, para tu código y tu asistente de IA"
        lede={`Lo mismo que ves en ${SITE.name}: cartas, precios, locales y cambios de precio, sin abrir la web. Conectalo a Claude, ChatGPT o Cursor como servidor MCP, instalá la skill en tu agente o llamá a la API. Sin registrarte y sin clave.${
          totals.ok ? ` Hoy: ${count(totals.value.products)} productos con precio de ${count(totals.value.vendorsWithMenu)} cartas.` : ''
        }`}
      >
        <CollapsibleRow as="nav" label="En esta página" className="pt-1">
          {JUMPS.map((jump) => (
            <a
              key={jump.href}
              href={jump.href}
              className="inline-flex h-10 shrink-0 items-center rounded-full border border-border bg-card px-4 text-sm font-medium hover:bg-muted"
            >
              {jump.label}
            </a>
          ))}
        </CollapsibleRow>
      </PageHeader>

      <section aria-labelledby="mcp" className="mb-14 scroll-mt-24">
        <SectionHeading
          id="mcp"
          title="Servidor MCP"
          lede="Tu asistente consulta las cartas por su cuenta y te contesta con precios, locales y fechas. Agregá esta dirección como conector; no pide clave."
        />
        <div className="mb-6 rounded-xl ring-2 ring-primary/30">
          <CodeSnippet snippet={MCP_ADDRESS} />
        </div>
        <ul className="grid gap-3 md:grid-cols-2">
          {MCP_CLIENTS.map((snippet) => (
            <li key={snippet.id} className="min-w-0">
              <CodeSnippet snippet={snippet} />
            </li>
          ))}
        </ul>
        <p className="mt-4 text-sm text-muted-foreground">
          Figura en el Registro oficial de MCP como <code className="font-mono break-all">{MCP_REGISTRY_NAME}</code> y en{' '}
          <a href={GLAMA_URL} className={link}>
            Glama
          </a>
          , que revisa sus herramientas y si responde.
        </p>

        <div className="mt-8 grid gap-6 lg:grid-cols-[3fr_2fr]">
          <div>
            <h3 className="mb-3 text-lg font-bold">Herramientas</h3>
            <dl className="divide-y divide-border rounded-xl border border-border bg-card">
              {MCP_TOOLS.map((tool) => (
                <div key={tool.name} className="grid gap-1 px-4 py-3 sm:grid-cols-[13rem_1fr] sm:gap-4">
                  <dt className="font-mono text-sm font-semibold break-all">{tool.name}</dt>
                  <dd className="text-sm text-muted-foreground">{tool.does}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-2 text-sm text-muted-foreground">Todas son de solo lectura.</p>
          </div>
          <div>
            <h3 className="mb-3 text-lg font-bold">Probá con preguntas como</h3>
            <ul className="space-y-2">
              {SAMPLE_PROMPTS.map((prompt) => (
                <li key={prompt} className="rounded-xl border border-border bg-card px-4 py-3 text-foreground">
                  “{prompt}”
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      <section aria-labelledby="skill" className="mb-14 scroll-mt-24">
        <SectionHeading
          id="skill"
          title="Skill para agentes de IA"
          lede="Una skill le enseña a tu agente qué comando usar para cada pregunta y cómo leer los precios sin equivocarse. Trae un programa en Python sin dependencias que llama a la API."
        />
        <ul className="grid gap-3 md:grid-cols-3">
          {SKILL_INSTALLS.map((snippet) => (
            <li key={snippet.id} className="min-w-0">
              <CodeSnippet snippet={snippet} />
            </li>
          ))}
        </ul>
        <div className="mt-4 flex flex-wrap gap-3">
          <Button asChild>
            <a href={SKILL_ZIP}>Bajar antojo-skill.zip</a>
          </Button>
          <Button variant="outline" asChild>
            <a href={SKILL_SOURCE}>Ver la skill en GitHub</a>
          </Button>
        </div>
      </section>

      <section aria-labelledby="api" className="mb-14 scroll-mt-24">
        <SectionHeading
          id="api"
          title="API REST"
          lede={`JSON por HTTPS en ${API_URL}. Búsqueda de productos, estadísticas de precio, locales, cartas, cambios de precio y lugares de Google Maps.`}
        />
        <div className="mb-6 grid gap-3 sm:grid-cols-2">
          <div className="rounded-xl border border-border bg-card p-4">
            <p className="text-sm font-medium tracking-wide text-muted-foreground uppercase">Sin clave</p>
            <p className="tabular mt-1 text-2xl font-bold">{LIMITS.keyless} consultas por minuto</p>
            <p className="text-sm text-muted-foreground">Por dirección IP. Alcanza para probar, para un asistente y para proyectos chicos.</p>
          </div>
          <div className="rounded-xl border border-border bg-card p-4">
            <p className="text-sm font-medium tracking-wide text-muted-foreground uppercase">Con clave</p>
            <p className="tabular mt-1 text-2xl font-bold">{LIMITS.keyed} consultas por minuto</p>
            <p className="text-sm text-muted-foreground">
              En el encabezado <code className="font-mono">X-API-Key</code>.{' '}
              <a href={KEY_REQUEST} className={link}>
                Pedí una clave
              </a>{' '}
              contando qué vas a hacer.
            </p>
          </div>
        </div>
        <ul className="grid gap-3 lg:grid-cols-3">
          {API_EXAMPLES.map((snippet) => (
            <li key={snippet.id} className="min-w-0">
              <CodeSnippet snippet={snippet} />
            </li>
          ))}
        </ul>
        <p className="mt-4 text-muted-foreground">
          Cada respuesta trae los encabezados <code className="font-mono">RateLimit-*</code>; si te pasás, la API contesta 429 con <code className="font-mono">Retry-After</code>.
          Los errores son JSON con un código (<code className="font-mono">BAD_QUERY</code>, <code className="font-mono">NOT_FOUND</code>…).
        </p>
        <div className="mt-4 flex flex-wrap gap-3">
          <Button asChild>
            <a href={SITE.apiDocs}>Documentación interactiva</a>
          </Button>
          <Button variant="outline" asChild>
            <a href={OPENAPI_URL}>OpenAPI 3.1 (JSON)</a>
          </Button>
        </div>
      </section>

      <section aria-labelledby="datos" className="mb-4 scroll-mt-24">
        <SectionHeading id="datos" title="Datos y condiciones" />
        <div className="grid gap-4 md:grid-cols-2">
          <div className="space-y-3 rounded-xl border border-border bg-card p-5 text-muted-foreground">
            <h3 className="font-bold text-foreground">Qué hay</h3>
            <p>
              Las cartas que los locales publican en PedidosYa, leídas de nuevo más o menos cada semana, y todos los lugares para comer que muestra Google Maps en Uruguay, estén o
              no en una app de delivery. Montevideo va primero; el resto de las ciudades se suma a medida que se leen sus cartas.{' '}
              <a href={STATUS_URL} className={link}>
                Ver el avance por ciudad
              </a>
              .
            </p>
            <p>
              Los precios son los de la carta, en pesos uruguayos, sin envío ni agregados. Cada uno dice cuándo lo vimos (<code className="font-mono">observedAt</code>). Las
              distancias son en línea recta y no confirman que el local llegue a esa dirección.
            </p>
          </div>
          <div className="space-y-3 rounded-xl border border-border bg-card p-5 text-muted-foreground">
            <h3 className="font-bold text-foreground">Uso</h3>
            <p>
              Si mostrás estos datos, citá a{' '}
              <Link href="/" className={link}>
                {SITE.name}
              </Link>{' '}
              como fuente y la fecha de cada precio.
            </p>
            <p>
              {SITE.name} es independiente: no tiene relación con PedidosYa, Google ni los restaurantes, y no toma pedidos. El código del sitio y de la skill es{' '}
              <a href={SITE.repo} className={link}>
                abierto
              </a>
              . También hay una versión para modelos en{' '}
              <a href="/llms.txt" className={link}>
                /llms.txt
              </a>{' '}
              (con los índices completos en{' '}
              <a href="/llms-full.txt" className={link}>
                /llms-full.txt
              </a>
              ).
            </p>
          </div>
        </div>
      </section>
    </>
  );
}
