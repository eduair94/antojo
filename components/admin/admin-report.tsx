import { CircleAlert, CircleCheck, CircleHelp } from 'lucide-react';
import type { ReactNode } from 'react';
import { BarList } from '@/components/insights/bar-list';
import { ChartFigure, DataTable } from '@/components/insights/chart-parts';
import { DayBars } from '@/components/insights/day-bars';
import { Notice, SectionHeading, Stat } from '@/components/layout/page-header';
import type { AdminReport, GroupCoverage } from '@/lib/admin/report';
import { ago, dayLabel, departmentRows, gained, health, kindRows, share, sourceRows, type Level } from '@/lib/admin/view';
import { count } from '@/lib/format';
import { cn } from '@/lib/utils';

const LEVELS: Record<Level, { icon: typeof CircleCheck; className: string; word: string }> = {
  ok: { icon: CircleCheck, className: 'text-chart-2', word: 'Bien' },
  problem: { icon: CircleAlert, className: 'text-destructive', word: 'Problema' },
  unknown: { icon: CircleHelp, className: 'text-muted-foreground', word: 'Sin datos' },
};

function LevelIcon({ level, className }: { level: Level; className?: string }) {
  const { icon: Icon, className: color, word } = LEVELS[level];
  return <Icon role="img" aria-label={word} className={cn('size-5 shrink-0', color, className)} />;
}

const LINKS = [
  { label: 'Visitas (Google Analytics)', href: 'https://analytics.google.com/analytics/web/#/p570901392/reports/intelligenthome' },
  { label: 'Grabaciones (Clarity)', href: 'https://clarity.microsoft.com/projects/view/zus8dq3vz3/dashboard' },
  { label: 'Google (Search Console)', href: 'https://search.google.com/search-console?resource_id=sc-domain%3Aantojate.uy' },
];

/** A stat with a small line of context under it. */
function Figure({ label, value, children, accent }: { label: string; value: string; children?: ReactNode; accent?: boolean }) {
  return (
    <Stat
      label={label}
      accent={accent}
      value={
        <>
          {value}
          {children ? <span className="mt-0.5 block text-xs font-normal text-muted-foreground">{children}</span> : null}
        </>
      }
    />
  );
}

function Coverage({ caption, groups }: { caption: string; groups: GroupCoverage[] }) {
  return (
    <ChartFigure label={caption} note="La barra es la parte de los locales abiertos que tiene precios, de su propia carta o de PedidosYa.">
      <h3 className="mb-4 font-bold">{caption}</h3>
      <BarList
        track
        max={1}
        label={caption}
        rows={groups.map(({ name, open, withPrices }) => ({
          key: name,
          label: name,
          detail: `${count(withPrices)} de ${count(open)} con precios`,
          value: open ? withPrices / open : 0,
          display: share(withPrices, open),
        }))}
      />
      <DataTable
        caption={caption}
        headers={['', 'Abiertos', 'Con precios', 'Carta propia', 'Carta buscada']}
        rows={groups.map(({ name, open, withPrices, withMenu, researched }) => [name, count(open), count(withPrices), count(withMenu), count(researched)])}
      />
    </ChartFigure>
  );
}

function DayFigure({ title, unit, days, note }: { title: string; unit: string; days: { day: string; value: number }[]; note: string }) {
  return (
    <ChartFigure label={title} note={note}>
      <h3 className="mb-2 font-bold">{title}</h3>
      <DayBars days={days} label={`${title}, últimos ${days.length} días`} />
      <DataTable caption={title} headers={['Día', unit]} rows={days.map(({ day, value }) => [dayLabel(day), count(value)]).reverse()} />
    </ChartFigure>
  );
}

/** Everything /admin shows once the numbers are in. */
export function AdminReportView({ report: { progress, harvest }, now }: { report: AdminReport; now: number }) {
  const { totals, menus, scan, daily, watch } = progress;
  const state = health(watch, now);
  const sources = sourceRows(watch, now);
  const newPlaces = gained(progress, 'open');
  const newMenus = gained(progress, 'withMenu');
  const signed = (value: number) => (value > 0 ? `+${count(value)}` : count(value));
  const since = (change: { value: number; days: number }) => `${signed(change.value)} en ${change.days === 1 ? '1 día' : `${change.days} días`}`;
  const series = (key: 'added' | 'researched' | 'found') => daily.map((row) => ({ day: row.day, value: row[key] }));

  return (
    <div className="space-y-12">
      <section aria-labelledby="estado" className={cn('rounded-2xl border bg-card p-4 sm:p-5', state.level === 'problem' ? 'border-destructive/50' : 'border-border')}>
        <div className="flex items-start gap-3">
          <LevelIcon level={state.level} className="mt-1 size-6" />
          <div>
            <h2 id="estado" className="text-xl font-bold">
              {state.title}
            </h2>
            <p className="text-sm text-muted-foreground">
              {watch ? `Último control: ${ago(watch.at, now)}. Los problemas también llegan por WhatsApp.` : 'Va a aparecer acá cuando corra la próxima vez.'}
            </p>
          </div>
        </div>
        {sources.length ? (
          <ul className="mt-4 grid gap-x-6 gap-y-3 border-t border-border pt-4 sm:grid-cols-2 lg:grid-cols-3">
            {sources.map(({ source, name, level, text }) => (
              <li key={source} className={cn('flex min-w-0 gap-2', level === 'problem' && 'sm:col-span-2 lg:col-span-3')}>
                <LevelIcon level={level} />
                <div className="min-w-0">
                  <p className="font-medium">{name}</p>
                  {level === 'ok' ? null : <p className="text-sm break-words text-muted-foreground">{text}</p>}
                </div>
              </li>
            ))}
          </ul>
        ) : null}
      </section>

      <section aria-labelledby="cobertura">
        <SectionHeading id="cobertura" title="Cuánto tenemos" />
        <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Figure label="Locales abiertos" value={count(totals.open)}>
            {newPlaces ? since(newPlaces) : `${count(totals.closed)} cerrados aparte`}
          </Figure>
          <Figure label="Con precios" value={count(totals.withPrices)} accent>
            {share(totals.withPrices, totals.open)} de los abiertos
          </Figure>
          <Figure label="Con carta propia" value={count(totals.withMenu)}>
            {newMenus ? since(newMenus) : share(totals.withMenu, totals.open)}
          </Figure>
          <Figure label="Con teléfono" value={count(totals.withPhone)}>
            {share(totals.withPhone, totals.open)} de los abiertos
          </Figure>
        </dl>
      </section>

      <section aria-labelledby="avance">
        <SectionHeading id="avance" title="Lo que falta" />
        <div className="grid gap-4 lg:grid-cols-2">
          <ChartFigure label="Cartas sin buscar" note="Los que tienen Instagram o web van primero, porque son los que más cartas dan.">
            <h3 className="font-bold">Cartas sin buscar: {count(menus.waiting.total)}</h3>
            <p className="mb-4 text-sm text-muted-foreground">
              {menus.etaDays === null
                ? 'En los últimos tres días no se miró ningún local.'
                : `Se miran unos ${count(menus.perDay)} locales por día: faltan unos ${count(menus.etaDays)} días a este ritmo.`}
            </p>
            <BarList
              label="Locales sin buscar, por pista"
              rows={[
                { key: 'instagram', label: 'Con Instagram', value: menus.waiting.instagram, display: count(menus.waiting.instagram) },
                { key: 'website', label: 'Sólo con web', value: menus.waiting.website, display: count(menus.waiting.website) },
                { key: 'none', label: 'Sin web ni Instagram conocidos', value: menus.waiting.none, display: count(menus.waiting.none) },
              ]}
            />
          </ChartFigure>
          <ChartFigure label="Avance de las otras lecturas" note="Zonas: partes del mapa que se buscan en Google Maps. PedidosYa: páginas leídas hoy contra el tope diario.">
            <h3 className="mb-4 font-bold">Otras lecturas</h3>
            {scan || harvest ? (
              <BarList
                track
                max={1}
                label="Avance"
                rows={[
                  ...(scan
                    ? [
                        {
                          key: 'scan',
                          label: 'Zonas del mapa',
                          detail: `Faltan ${count(scan.cellsDue)} de ${count(scan.cells)} · ${ago(scan.at, now)}`,
                          value: scan.cells ? 1 - scan.cellsDue / scan.cells : 0,
                          display: share(scan.cells - scan.cellsDue, scan.cells),
                        },
                      ]
                    : []),
                  ...(harvest
                    ? [
                        {
                          key: 'harvest',
                          label: 'PedidosYa hoy',
                          detail: `${count(harvest.harvester.pageViewsToday)} de ${count(harvest.harvester.dailyCap)} páginas`,
                          value: harvest.harvester.pageViewsToday / harvest.harvester.dailyCap,
                          display: share(harvest.harvester.pageViewsToday, harvest.harvester.dailyCap),
                        },
                      ]
                    : []),
                ]}
              />
            ) : (
              <Notice>Todavía sin datos.</Notice>
            )}
            {harvest ? (
              <p className="mt-4 text-sm text-muted-foreground">
                En PedidosYa: {count(harvest.catalog.branchesWithMenu)} locales con menú, {count(harvest.catalog.products)} productos y {count(harvest.catalog.priceRecords)}{' '}
                registros de precio guardados.
              </p>
            ) : (
              <p className="mt-4 text-sm text-muted-foreground">No se pudo leer el estado de PedidosYa.</p>
            )}
          </ChartFigure>
        </div>
      </section>

      <section aria-labelledby="ritmo">
        <SectionHeading id="ritmo" title="Día por día" />
        <div className="grid gap-4 lg:grid-cols-2">
          <DayFigure title="Locales nuevos" unit="Locales" days={series('added')} note="Día en que cada local entró a la base." />
          <DayFigure title="Cartas encontradas" unit="Cartas" days={series('found')} note="Locales cuya última búsqueda encontró carta, por día de esa búsqueda." />
          <DayFigure title="Locales con carta buscada" unit="Locales" days={series('researched')} note="Cada local cuenta sólo en el día en que se lo miró por última vez." />
          {harvest ? (
            <DayFigure
              title="Páginas de PedidosYa leídas"
              unit="Páginas"
              days={harvest.daily.map(({ day, pages }) => ({ day, value: pages }))}
              note="Tope diario puesto por nosotros para no molestar al sitio."
            />
          ) : null}
        </div>
      </section>

      <section aria-labelledby="donde">
        <SectionHeading id="donde" title="Dónde falta" />
        <div className="grid items-start gap-4 lg:grid-cols-2">
          <Coverage caption="Por departamento" groups={departmentRows(progress.departments)} />
          <Coverage caption="Por tipo de local" groups={kindRows(progress.kinds)} />
        </div>
      </section>

      <section aria-labelledby="visitas">
        <SectionHeading id="visitas" title="Visitas" lede="Por ahora se ven en cada herramienta." />
        <ul className="flex flex-wrap gap-x-6">
          {LINKS.map(({ label, href }) => (
            <li key={href}>
              <a href={href} target="_blank" rel="noreferrer" className="inline-flex min-h-10 items-center font-medium text-primary underline underline-offset-4">
                {label}
              </a>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
