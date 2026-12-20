// What the pages compute from the backend's answers: series per day, totals, labels and tones.

import type {
  AlertKind,
  AvailabilityHour,
  Caller,
  DayCount,
  EndpointRequests,
  MetricCount,
  Feature,
  GtfsImport,
  PrimApi,
  QuotaDay,
  QuotaForecast,
  SecurityEventKind,
  Severity,
  SiteCheck,
  Telemetry,
  TransportMode,
} from "./api/types";
import { addDays, number, parisDate, percent, time } from "./format";

export const FEATURES: { feature: Feature; label: string }[] = [
  { feature: "DEPARTURES", label: "Départs" },
  { feature: "VEHICLES", label: "Véhicules" },
  { feature: "JOURNEYS", label: "Itinéraires" },
  { feature: "WALKING_PATHS", label: "Trajets à pied (Vélib)" },
  { feature: "PLACES", label: "Lieux (Navitia)" },
  { feature: "TRAFFIC", label: "Info trafic" },
];

export const API_LABELS: Record<PrimApi, string> = {
  STOP_MONITORING: "Prochains passages (stop-monitoring)",
  ESTIMATED_TIMETABLE: "Véhicules (estimated-timetable)",
  NAVITIA: "Calculateur (Navitia)",
  DISRUPTIONS_BULK: "Info trafic (disruptions_bulk)",
};

export const MODE_LABELS: Record<TransportMode, string> = {
  METRO: "Métro",
  RER: "RER",
  TRANSILIEN: "Transilien",
  TER: "TER",
  TRAM: "Tram",
  BUS: "Bus",
  NOCTILIEN: "Noctilien",
};

export const MODES: TransportMode[] = ["METRO", "RER", "TRANSILIEN", "TER", "TRAM", "BUS", "NOCTILIEN"];

export const FAVORITE_KINDS: { group: string; label: string }[] = [
  { group: "STOP", label: "Arrêts" },
  { group: "LINE", label: "Lignes" },
  { group: "PLACE", label: "Lieux" },
  { group: "HOME", label: "Domicile" },
  { group: "WORK", label: "Travail" },
];

export const LAST_SIGN_INS: { group: string; label: string }[] = [
  { group: "today", label: "Aujourd'hui" },
  { group: "7d", label: "7 derniers jours" },
  { group: "30d", label: "30 derniers jours" },
  { group: "90d", label: "90 derniers jours" },
  { group: "older", label: "Plus ancienne" },
  { group: "never", label: "Jamais" },
];

export const FAVORITES_PER_ACCOUNT: { group: string; label: string }[] = [
  { group: "0", label: "Aucun" },
  { group: "1", label: "1" },
  { group: "2-4", label: "2 à 4" },
  { group: "5-9", label: "5 à 9" },
  { group: "10+", label: "10 et plus" },
];

export const SEVERITY_LABELS: Record<Severity, string> = {
  BLOCKING: "Interrompu",
  DISRUPTED: "Perturbé",
  INFO: "Information",
};

/** The [count] last Paris days, oldest first, ending [today] */
export function dayRange(count: number, today: string = parisDate()): string[] {
  return Array.from({ length: count }, (_, index) => addDays(today, index - count + 1));
}

/** Counts of [days], 0 for the days without one */
export function fillDays(counts: DayCount[], days: string[]): number[] {
  const byDay = new Map(counts.map((entry) => [entry.day, entry.count]));
  return days.map((day) => byDay.get(day) ?? 0);
}

/** Running total, starting from [start] */
export function cumulative(values: number[], start = 0): number[] {
  let total = start;
  return values.map((value) => (total += value));
}

export const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);

/** Calls per day of each feature (guests' calls only with [guests]) */
export function callsPerFeature(quotaDays: QuotaDay[], days: string[], guests = false): Map<Feature, number[]> {
  const index = new Map(days.map((day, position) => [day, position]));
  const series = new Map<Feature, number[]>(FEATURES.map(({ feature }) => [feature, days.map(() => 0)]));
  for (const entry of quotaDays) {
    const position = index.get(entry.day);
    const values = series.get(entry.feature);
    if (position !== undefined && values) {
      values[position] += guests ? entry.guestCalls : entry.calls;
    }
  }
  return series;
}

/** Calls per day of each PRIM API */
export function callsPerApi(quotaDays: QuotaDay[], days: string[]): Map<PrimApi, number[]> {
  const index = new Map(days.map((day, position) => [day, position]));
  const series = new Map<PrimApi, number[]>();
  for (const entry of quotaDays) {
    const position = index.get(entry.day);
    if (position === undefined) continue;
    const values = series.get(entry.api) ?? days.map(() => 0);
    values[position] += entry.calls;
    series.set(entry.api, values);
  }
  return series;
}

/** "agency=12, calendar=345" → [["agency", 12], ["calendar", 345]] */
export function parseRowCounts(rowCounts: string | null): [string, number][] {
  if (!rowCounts) return [];
  return rowCounts
    .split(",")
    .map((part) => part.trim().split("="))
    .filter((pair): pair is [string, string] => pair.length === 2 && pair[0] !== "")
    .map(([table, count]) => [table, Number(count)]);
}

/** Seconds an import took, null while running */
export function importSeconds(gtfsImport: GtfsImport): number | null {
  if (!gtfsImport.finishedAt) return null;
  return (Date.parse(gtfsImport.finishedAt) - Date.parse(gtfsImport.startedAt)) / 1000;
}

/** "https://app.guillaumedamiens.com/" → "app.guillaumedamiens.com", the path kept when there is one */
export function siteName(url: string): string {
  try {
    const parsed = new URL(url);
    return parsed.host + (parsed.pathname === "/" ? "" : parsed.pathname);
  } catch {
    return url;
  }
}

export type Tone = "ok" | "warn" | "bad";

/** warn from 75 %, bad from 90 % */
export function usageTone(ratio: number): Tone {
  return ratio >= 0.9 ? "bad" : ratio >= 0.75 ? "warn" : "ok";
}

/** Days before a certificate expires; certbot renews 30 days before */
export function certificateTone(expiry: string, now = Date.now()): Tone {
  const days = (Date.parse(expiry) - now) / 86_400_000;
  return days < 7 ? "bad" : days < 21 ? "warn" : "ok";
}

export function siteTone(site: SiteCheck): Tone {
  if (site.status === null || site.status >= 500) return "bad";
  if (site.status >= 400) return "warn";
  if (site.certificateExpiry) return certificateTone(site.certificateExpiry);
  return "ok";
}

/** The GTFS import refuses to start under this much free disk (application.gtfs.min-free-disk-gb) */
export const GTFS_MIN_FREE_DISK = 6 * 1024 ** 3;

/** A metric per day (a day may come twice: its closed count and late members, added up) */
export function metricPerDay(metrics: MetricCount[], metric: string, days: string[]): number[] {
  return days.map((day) => sum(metrics.filter((entry) => entry.metric === metric && entry.day === day).map((entry) => entry.count)));
}

/** The values after a prefix ("platform:android" → "android") with their count on [day], biggest first */
export function metricGroups(metrics: MetricCount[], prefix: string, day: string): { name: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const entry of metrics) {
    if (entry.day === day && entry.metric.startsWith(prefix)) {
      const name = entry.metric.slice(prefix.length);
      counts.set(name, (counts.get(name) ?? 0) + entry.count);
    }
  }
  return [...counts].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}

/** The sites seen in the visits, the main one first */
export function sites(hosts: string[]): string[] {
  return [...new Set(hosts)].sort((a, b) => a.length - b.length || a.localeCompare(b));
}

export const CALLER_LABELS: Record<Caller, string> = {
  ACCOUNT: "Comptes",
  GUEST: "Invités",
  ANONYMOUS: "Sans jeton",
};

export const PLATFORM_LABELS: Record<string, string> = {
  android: "Android",
  ios: "iOS",
  web: "Web",
  linux: "Linux",
  macos: "macOS",
  windows: "Windows",
};

/** A day of the hours (UTC instants) in Paris, as an ISO date */
export function parisDayOf(instant: string): string {
  return parisDate(Date.parse(instant));
}

/** What the backend counts of refused credentials and access, with what it means */
export const SECURITY_EVENTS: { kind: SecurityEventKind; label: string; description: string }[] = [
  {
    kind: "REFRESH_TOKEN_REUSED",
    label: "Session réutilisée",
    description: "Un jeton de session déjà échangé revient : probablement volé. Toutes les sessions du compte ont été fermées.",
  },
  {
    kind: "JWT_REFUSED",
    label: "Jeton d'accès falsifié",
    description: "Signature fausse ou jeton illisible (un jeton expiré n'est pas compté).",
  },
  {
    kind: "ACCESS_DENIED",
    label: "Accès refusé",
    description: "Un compte ou un invité a demandé ce qui ne lui est pas ouvert (l'administration surtout).",
  },
  {
    kind: "GOOGLE_TOKEN_REFUSED",
    label: "Connexion Google refusée",
    description: "Jeton Google invalide, expiré ou fait pour une autre application.",
  },
  {
    kind: "REFRESH_TOKEN_REFUSED",
    label: "Session refusée",
    description: "Jeton de session inconnu, expiré ou révoqué (après une déconnexion, c'est normal).",
  },
  { kind: "API_TOKEN_REFUSED", label: "Jeton d'API refusé", description: "Jeton personnel inconnu, expiré ou révoqué." },
  { kind: "AUTH_RATE_LIMITED", label: "Connexions limitées", description: "Trop d'essais de connexion d'une même adresse en une minute." },
];

/** Refusals of a day above which they are worth a look */
export const SECURITY_EVENT_THRESHOLD = 20;

/** Tone of a kind of event given today's count */
export function securityTone(kind: SecurityEventKind, today: number): Tone {
  if (today === 0) return "ok";
  if (kind === "REFRESH_TOKEN_REUSED") return "bad";
  if (kind === "AUTH_RATE_LIMITED" || today >= SECURITY_EVENT_THRESHOLD) return "warn";
  return "ok";
}

/** Names of the admin actions journaled by the server */
export const ACTION_LABELS: Record<string, string> = {
  "gtfs-import": "Importer le GTFS",
  traffic: "Recharger l'info trafic",
  elevators: "Recharger l'état des ascenseurs",
  "rail-traces": "Recharger les tracés du réseau ferré",
  "search-index": "Reconstruire l'index de recherche",
  "prim-circuits": "Rétablir les appels à PRIM",
  "sessions-cleanup": "Purger les sessions",
  "logs-clear": "Effacer le journal du serveur",
  "alerts-test": "Notification de test",
  "alert-mute": "Alerte mise en sourdine",
  "alert-unmute": "Sourdine levée",
  "daily-summary": "Résumé du matin envoyé",
};

/** An action of the journal: a setting's key after "setting:" or "setting-reset:" */
export function actionLabel(action: string): string {
  if (action.startsWith("setting:")) return `Réglage ${SETTING_LABELS[action.slice(8)]?.label ?? action.slice(8)} modifié`;
  if (action.startsWith("setting-reset:"))
    return `Réglage ${SETTING_LABELS[action.slice(14)]?.label ?? action.slice(14)} rendu à la configuration`;
  return ACTION_LABELS[action] ?? action;
}

/** A quota's day at the pace of the last hour, in words; warn when it runs out before midnight */
export function forecastText(forecast: QuotaForecast): { text: string; tone?: "warn" } {
  if (forecast.perHour === null || forecast.projected === null) return { text: "Rythme mesuré après une demi-heure de service" };
  if (forecast.exhaustedAt) {
    return {
      text: `Au rythme de la dernière heure (${number(forecast.perHour)} par heure), épuisé vers ${time(forecast.exhaustedAt)}`,
      tone: "warn",
    };
  }
  return {
    text: `Au rythme de la dernière heure (${number(forecast.perHour)} par heure), environ ${number(forecast.projected)} d'ici minuit (${percent(
      forecast.limit > 0 ? forecast.projected / forecast.limit : 0,
    )})`,
  };
}

/** The page that tells more about an alert of the server */
export const ALERT_PAGES: Record<AlertKind, string> = {
  gtfs: "/data",
  prim: "/prim",
  quota: "/prim",
  site: "/server",
  certificate: "/server",
  machine: "/server",
  security: "/admin#security",
  task: "/server#tasks",
  logs: "/server#logs",
  app: "/users#app-errors",
};

/** The server's background tasks (TaskJournal), what they do and how often */
export const TASKS: Record<string, { label: string; schedule: string }> = {
  "gtfs-watch": { label: "Surveillance du GTFS", schedule: "toutes les 15 min" },
  "rail-traces": { label: "Tracés du réseau ferré (IDFM)", schedule: "3 min après le démarrage, puis toutes les 6 h" },
  "vehicles-network": { label: "Véhicules de tout le réseau", schedule: "chaque minute quand une ligne est suivie" },
  traffic: { label: "Info trafic", schedule: "au plus toutes les 3 min, quand on la demande" },
  elevators: { label: "Ascenseurs", schedule: "au plus chaque heure, quand on les demande" },
  "pages-log": { label: "Journal des pages vues", schedule: "toutes les 5 min" },
  "quota-save": { label: "Enregistrement des quotas", schedule: "toutes les 30 s" },
  "usage-close-days": { label: "Clôture des statistiques", schedule: "chaque nuit à 0 h 10" },
  "sessions-cleanup": { label: "Purge des sessions", schedule: "chaque nuit à 4 h" },
  "sites-check": { label: "Vérification des sites", schedule: "chaque minute" },
  alerts: { label: "Alertes", schedule: "chaque minute" },
  "daily-summary": { label: "Résumé du matin", schedule: "chaque jour à 8 h" },
};

/** The settings an admin changes without a deployment (website-back's Settings) */
export const SETTING_LABELS: Record<string, { label: string; unit?: string }> = {
  "apps.min-versions": { label: "versions minimales" },
  "apps.disabled-features": { label: "fonctions coupées" },
  "apps.notice": { label: "message des apps" },
  "quota.guest-share": { label: "part des invités dans les quotas PRIM" },
  "budget.guest-journeys-per-day": { label: "itinéraires par appareil invité et par jour" },
  "budget.guest-journeys-per-ip-per-day": { label: "itinéraires des invités par adresse et par jour" },
  "budget.user-journeys-per-day": { label: "itinéraires par compte et par jour" },
  "budget.user-journeys-per-hour": { label: "itinéraires par compte et par heure" },
  "budget.guest-tokens-per-ip-per-hour": { label: "appareils invités par adresse et par heure" },
  "rate-limit.auth-per-minute": { label: "connexions par adresse et par minute" },
  "rate-limit.user-per-minute": { label: "requêtes par compte et par minute" },
  "rate-limit.anonymous-per-minute": { label: "requêtes par invité ou adresse et par minute" },
};

/** Orders "X.Y.Z" versions (anything else, "dev", after them, by name) */
export function compareVersions(a: string, b: string): number {
  const parse = (version: string) => (/^\d+\.\d+\.\d+$/.test(version) ? version.split(".").map(Number) : null);
  const [left, right] = [parse(a), parse(b)];
  if (!left || !right) return left ? -1 : right ? 1 : a.localeCompare(b);
  for (let index = 0; index < 3; index++) {
    if (left[index] !== right[index]) return left[index] - right[index];
  }
  return 0;
}

/** Versions drawn apart in the adoption chart; the others together */
export const VERSIONS_DRAWN = 4;

/**
 * Each version's share of the devices per day ("version:" members), the versions most used on the last day with devices
 * first, the others as "Autres"
 */
export function versionShares(metrics: MetricCount[], days: string[]): { label: string; values: number[] }[] {
  const perDay = days.map((day) => metricGroups(metrics, "version:", day));
  const last = [...perDay].reverse().find((groups) => groups.length > 0) ?? [];
  const drawn = last.slice(0, VERSIONS_DRAWN).map((entry) => entry.name);
  const share = (groups: { name: string; count: number }[], pick: (name: string) => boolean) => {
    const total = sum(groups.map((entry) => entry.count));
    return total > 0 ? sum(groups.filter((entry) => pick(entry.name)).map((entry) => entry.count)) / total : 0;
  };
  const series = drawn.map((version) => ({
    label: version === "dev" ? "développement" : version,
    values: perDay.map((groups) => share(groups, (name) => name === version)),
  }));
  const others = perDay.map((groups) => share(groups, (name) => !drawn.includes(name)));
  return others.some((value) => value > 0) ? [...series, { label: "Autres", values: others }] : series;
}

/** A version of a platform on [day] ("release:android/0.14.0"), with the devices on an older version of that platform */
export interface Release {
  platform: string;
  version: string;
  count: number;
  /** Devices of the platform on an older X.Y.Z version */
  older: number;
  /** Devices of the platform that day */
  total: number;
}

export function releasesOf(metrics: MetricCount[], day: string): Release[] {
  const releases = metricGroups(metrics, "release:", day).flatMap(({ name, count }) => {
    const slash = name.indexOf("/");
    return slash > 0 ? [{ platform: name.slice(0, slash), version: name.slice(slash + 1), count }] : [];
  });
  return releases
    .map((release) => {
      const same = releases.filter((other) => other.platform === release.platform);
      return {
        ...release,
        older: sum(same.filter((other) => compareVersions(other.version, release.version) < 0).map((other) => other.count)),
        total: sum(same.map((other) => other.count)),
      };
    })
    .sort((a, b) => a.platform.localeCompare(b.platform) || compareVersions(b.version, a.version));
}

/** A setting's value in words, for its history; null is the configuration's */
export function settingValueText(key: string, value: unknown): string {
  if (value === null || value === undefined) return "configuration";
  if (key === "quota.guest-share" && typeof value === "number") return percent(value);
  if (typeof value === "number") return number(value);
  if (Array.isArray(value)) return value.length === 0 ? "aucune" : value.join(", ");
  if (typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>).filter(([, text]) => typeof text === "string" && text.trim() !== "");
    if (entries.length === 0) return "aucun";
    return entries.map(([name, text]) => (key === "apps.notice" ? `${name} : « ${String(text)} »` : `${name} ${String(text)}`)).join(", ");
  }
  return String(value);
}

export interface AvailabilitySummary {
  checks: number;
  failures: number;
  /** Share of checks answered, null without any */
  ratio: number | null;
  averageMillis: number | null;
  maxMillis: number;
}

/** The hours of [target] added up: all of them, or those within the last [withinMs] */
export function availabilityOf(hours: AvailabilityHour[], target: string, withinMs?: number, now = Date.now()): AvailabilitySummary {
  const since = withinMs === undefined ? -Infinity : now - withinMs;
  // An hour counts while it ends after [since]
  const rows = hours.filter((hour) => hour.target === target && Date.parse(hour.hour) + 3_600_000 > since);
  const checks = sum(rows.map((row) => row.checks));
  const failures = sum(rows.map((row) => row.failures));
  return {
    checks,
    failures,
    ratio: checks > 0 ? (checks - failures) / checks : null,
    averageMillis: checks > 0 ? Math.round(sum(rows.map((row) => row.totalMillis)) / checks) : null,
    maxMillis: Math.max(0, ...rows.map((row) => row.maxMillis)),
  };
}

/** Checks failed per Paris day of [days]: minutes without an answer for a target checked every minute */
export function failuresPerDay(hours: AvailabilityHour[], target: string, days: string[]): number[] {
  return days.map((day) =>
    sum(hours.filter((hour) => hour.target === target && parisDayOf(hour.hour) === day).map((hour) => hour.failures)),
  );
}

/** 99.9 % and more: ok; from 99 %: warn; below: bad */
export function availabilityTone(ratio: number | null): Tone {
  if (ratio === null) return "ok";
  return ratio >= 0.999 ? "ok" : ratio >= 0.99 ? "warn" : "bad";
}

export interface AppError {
  version: string;
  kind: string;
  where: string;
  count: number;
  lastDay: string;
}

/** The versions of the errors, the latest first ("unknown" left out) */
export function errorVersions(errors: AppError[]): string[] {
  return [...new Set(errors.map((error) => error.version).filter((version) => version !== "unknown"))].sort((a, b) =>
    compareVersions(b, a),
  );
}

/**
 * The errors of the latest X.Y.Z version not seen with an earlier one over the period ("<version>:<type>@<place>"): what the
 * update brought. None with a single version (nothing to compare with).
 */
export function newErrors(errors: AppError[]): Set<string> {
  const versions = errorVersions(errors).filter((version) => /^\d+\.\d+\.\d+$/.test(version));
  if (versions.length < 2) return new Set();
  const [latest] = versions;
  const before = new Set(errors.filter((error) => error.version !== latest).map((error) => `${error.kind}@${error.where}`));
  return new Set(
    errors
      .filter((error) => error.version === latest && !before.has(`${error.kind}@${error.where}`))
      .map((error) => `${error.version}:${error.kind}@${error.where}`),
  );
}

/** The apps' errors of the telemetry ("error:<version>:<type>@<place>"), the most frequent first */
export function appErrors(metrics: Telemetry["metrics"]): AppError[] {
  const errors = new Map<string, AppError>();
  for (const { day, metric, count } of metrics) {
    const match = /^error:([^:]+):([^@]+)@(.*)$/.exec(metric);
    if (!match) continue;
    const [, version, kind, where] = match;
    const known = errors.get(metric);
    errors.set(metric, {
      version,
      kind,
      where,
      count: (known?.count ?? 0) + count,
      lastDay: known && known.lastDay > day ? known.lastDay : day,
    });
  }
  return [...errors.values()].sort((a, b) => b.count - a.count || b.lastDay.localeCompare(a.lastDay));
}

/** A telemetry metric per day ("feature:go") */
export function telemetryPerDay(metrics: Telemetry["metrics"], metric: string, days: string[]): number[] {
  return days.map((day) => sum(metrics.filter((entry) => entry.metric === metric && entry.day === day).map((entry) => entry.count)));
}

/** The names after [prefix] in the metrics ("feature:go" → "go"), the most counted first */
export function telemetryNames(metrics: Telemetry["metrics"], prefix: string): { name: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const { metric, count } of metrics) {
    if (metric.startsWith(prefix)) counts.set(metric.slice(prefix.length), (counts.get(metric.slice(prefix.length)) ?? 0) + count);
  }
  return [...counts].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}

/** Errors and warnings the server logged in the last 24 hours */
export function logsOfTheDay(perHour: { hour: string; warnings: number; errors: number }[], now = Date.now()) {
  const recent = perHour.filter((hour) => Date.parse(hour.hour) + 3_600_000 > now - 86_400_000);
  return { errors: sum(recent.map((hour) => hour.errors)), warnings: sum(recent.map((hour) => hour.warnings)) };
}

/** The last 48 hours (ISO, on the hour), oldest first, with the counts logged in each */
export function logsPerHour(perHour: { hour: string; warnings: number; errors: number }[], now = Date.now()) {
  const current = Math.floor(now / 3_600_000) * 3_600_000;
  return Array.from({ length: 48 }, (_, index) => {
    const at = current - (47 - index) * 3_600_000;
    const counted = perHour.find((entry) => Date.parse(entry.hour) === at);
    return { hour: new Date(at).toISOString(), warnings: counted?.warnings ?? 0, errors: counted?.errors ?? 0 };
  });
}

/** A target's response times over the last 48 hours: mean and longest per hour, null for an hour without call */
export function responseTimesPerHour(hours: AvailabilityHour[], target: string, now = Date.now()) {
  const current = Math.floor(now / 3_600_000) * 3_600_000;
  return Array.from({ length: 48 }, (_, index) => {
    const at = current - (47 - index) * 3_600_000;
    const counted = hours.find((entry) => entry.target === target && Date.parse(entry.hour) === at);
    return {
      hour: new Date(at).toISOString(),
      average: counted && counted.checks > 0 ? Math.round(counted.totalMillis / counted.checks) : null,
      max: counted && counted.checks > 0 ? counted.maxMillis : null,
    };
  });
}

/** Requests a route needs over a period for its mean time to count */
export const SLOW_MIN_REQUESTS = 20;

export interface SlowRoute {
  endpoint: string;
  requests: number;
  averageMillis: number;
  maxMillis: number;
  /** Over the period before, null with too few requests then */
  previousMillis: number | null;
  /** Half again as slow as before, and 50 ms more at least */
  slower: boolean;
}

/**
 * The slowest routes of a period by mean time, against the period before it ([both]: the two periods together, the backend
 * giving totals)
 */
export function slowestRoutes(current: EndpointRequests[], both: EndpointRequests[] | null, top = 10): SlowRoute[] {
  return current
    .filter((endpoint) => endpoint.requests >= SLOW_MIN_REQUESTS)
    .map((endpoint) => {
      const averageMillis = Math.round(endpoint.totalMillis / endpoint.requests);
      const together = both?.find((entry) => entry.endpoint === endpoint.endpoint);
      const before = together ? together.requests - endpoint.requests : 0;
      const previousMillis =
        together && before >= SLOW_MIN_REQUESTS ? Math.round((together.totalMillis - endpoint.totalMillis) / before) : null;
      return {
        endpoint: endpoint.endpoint,
        requests: endpoint.requests,
        averageMillis,
        maxMillis: endpoint.maxMillis,
        previousMillis,
        slower: previousMillis !== null && averageMillis >= previousMillis * 1.5 && averageMillis - previousMillis >= 50,
      };
    })
    .sort((a, b) => b.averageMillis - a.averageMillis)
    .slice(0, top);
}

export const TIMING_BUCKETS: { bucket: string; label: string }[] = [
  { bucket: "le100", label: "≤ 0,1 s" },
  { bucket: "le250", label: "0,1 à 0,25 s" },
  { bucket: "le500", label: "0,25 à 0,5 s" },
  { bucket: "le1000", label: "0,5 à 1 s" },
  { bucket: "le2500", label: "1 à 2,5 s" },
  { bucket: "le5000", label: "2,5 à 5 s" },
  { bucket: "le10000", label: "5 à 10 s" },
  { bucket: "more", label: "plus de 10 s" },
];

export const FEATURE_LABELS: Record<string, string> = {
  go: "GO (guidage)",
  journey: "Itinéraires",
  map: "Point sur la carte",
  stop: "Fiche arrêt",
  line: "Fiche ligne",
  search: "Recherche",
  traffic: "Info trafic",
  favorite: "Favoris ajoutés",
  bikes: "Station Vélib",
};

export const TIMING_LABELS: Record<string, string> = {
  startup: "Démarrage de l'app",
  departures: "Départs d'un arrêt",
  journey: "Recherche d'itinéraire",
};
