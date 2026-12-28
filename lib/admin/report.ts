/** What the catalog answers at /v1/admin/progress (trustpilot `classes/PedidosYa/api/AdminProgress.ts`), aggregates only. */
export interface PlaceTotals {
  /** Open places, shops included. */
  open: number;
  onApp: number;
  withPhone: number;
  /** With a priced menu of their own. */
  withMenu: number;
  /** With prices from anywhere: their own menu or the app's. */
  withPrices: number;
  /** Whose menu was looked for at least once. */
  researched: number;
}

export interface GroupCoverage {
  name: string;
  open: number;
  withMenu: number;
  withPrices: number;
  researched: number;
}

export interface WatchReport {
  at: string;
  open: { source: string; since: string; text: string; repairs: number }[];
  unread: string[];
  muted: string[];
}

export interface AdminProgress {
  generatedAt: string;
  totals: PlaceTotals & { closed: number };
  menus: { waiting: { total: number; instagram: number; website: number; none: number }; perDay: number; etaDays: number | null };
  scan: { at: string; cells: number; cellsDue: number; searchesDue: number } | null;
  daily: { day: string; added: number; researched: number; found: number }[];
  history: ({ day: string } & PlaceTotals)[];
  departments: GroupCoverage[];
  kinds: GroupCoverage[];
  watch: WatchReport | null;
}

/** The part of the catalog's /status.json the panel shows: the reading of the delivery app. */
export interface HarvestStatus {
  harvester: { state: 'running' | 'waiting' | 'paused'; pausedUntil: string | null; lastRunAt: string | null; pageViewsToday: number; dailyCap: number; pagesLast24h: number };
  catalog: { branches: number; branchesWithMenu: number; products: number; priceRecords: number; lastMenuObservedAt: string | null };
  daily: { day: string; pages: number; withMenu: number; products: number }[];
}

export interface AdminReport {
  progress: AdminProgress;
  /** Null when only this part could not be read. */
  harvest: HarvestStatus | null;
}
