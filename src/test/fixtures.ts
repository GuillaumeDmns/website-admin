// Answers of the backend as it sends them, for the tests

import type {
  Accounts,
  AdminTraffic,
  Alerts,
  ApiToken,
  ApiUsage,
  Audience,
  Availability,
  Favorites,
  GtfsImport,
  LineTraffic,
  Logs,
  Network,
  Quotas,
  Realtime,
  Security,
  Setting,
  SettingChange,
  Sites,
  Status,
  SystemInfo,
  TaskState,
  Telemetry,
} from "../api/types";

/** An unsigned JWT with these claims (the page reads them, the backend checks them) */
export function jwt(claims: Record<string, unknown>): string {
  const encode = (value: unknown) => btoa(JSON.stringify(value)).replace(/=+$/, "").replace(/\+/g, "-").replace(/\//g, "_");
  return `${encode({ alg: "HS256", typ: "JWT" })}.${encode(claims)}.signature`;
}

export const adminJwt = () => jwt({ sub: "google:123", auth: ["ROLE_ADMIN"], exp: Math.floor(Date.now() / 1000) + 3600 });
export const userJwt = () => jwt({ sub: "google:456", auth: ["ROLE_USER"], exp: Math.floor(Date.now() / 1000) + 3600 });

export const gtfsImport: GtfsImport = {
  id: 12,
  source: "WATCH",
  feedDate: "2026-10-13T06:00:00Z",
  startedAt: "2026-10-13T06:10:00Z",
  finishedAt: "2026-10-13T06:14:30Z",
  status: "SUCCESS",
  rowCounts: "agency=40, routes=1900, stop_times=12000000, stops=54000, trips=450000",
  error: null,
};

export const status = (): Status => ({
  now: new Date().toISOString(),
  startedAt: "2026-10-12T08:00:00Z",
  quotas: [
    {
      api: "STOP_MONITORING",
      used: 12_000,
      limit: 900_000,
      guestUsed: 1_000,
      guestLimit: 150_000,
      primUsed: 15_000,
      primLimit: 1_000_000,
      primObservedAt: new Date().toISOString(),
    },
    {
      api: "ESTIMATED_TIMETABLE",
      used: 1_300,
      limit: 1_350,
      guestUsed: 10,
      guestLimit: 225,
      primUsed: null,
      primLimit: null,
      primObservedAt: null,
    },
    { api: "NAVITIA", used: 300, limit: 18_000, guestUsed: 20, guestLimit: 3_000, primUsed: null, primLimit: null, primObservedAt: null },
    {
      api: "DISRUPTIONS_BULK",
      used: 200,
      limit: 16_200,
      guestUsed: 0,
      guestLimit: 2_700,
      primUsed: null,
      primLimit: null,
      primObservedAt: null,
    },
  ],
  features: [
    { feature: "DEPARTURES", api: "STOP_MONITORING", calls: 12_000, guestCalls: 1_000 },
    { feature: "JOURNEYS", api: "NAVITIA", calls: 250, guestCalls: 20 },
  ],
  prim: [
    { api: "STOP_MONITORING", state: "CLOSED", failures: 0, openUntil: null, lastFailureAt: null, lastError: null },
    {
      api: "NAVITIA",
      state: "OPEN",
      failures: 5,
      openUntil: new Date(Date.now() + 30_000).toISOString(),
      lastFailureAt: new Date().toISOString(),
      lastError: "503 Service Unavailable",
    },
  ],
  lastGtfsSuccess: gtfsImport,
  lastGtfsImport: gtfsImport,
  gtfsStale: false,
  trafficSnapshotAt: new Date().toISOString(),
  elevatorsSnapshotAt: null,
});

export const accounts = (): Accounts => ({
  counts: {
    total: 42,
    admins: 1,
    activeToday: 5,
    active7Days: 17,
    active30Days: 30,
    new7Days: 3,
    new30Days: 9,
    withSession: 25,
    apiTokens: 2,
    apiTokensUsed7Days: 1,
  },
  signUps: [{ day: new Date().toISOString().slice(0, 10), count: 2 }],
  activePerDay: [],
  lastSignIns: [{ group: "today", count: 5 }],
  favoritesPerAccount: [{ group: "0", count: 20 }],
});

export const favorites = (): Favorites => ({
  total: 60,
  accounts: 22,
  perKind: [{ group: "STOP", count: 30 }],
  stops: [{ id: "IDFM:71264", name: "Châtelet", count: 8 }],
  lines: [{ line: { id: "C01371", name: "1", longName: "Métro 1", mode: "METRO", color: "FFCD00", textColor: "000000" }, count: 6 }],
  created: [],
});

export const quotas = (): Quotas => ({
  apis: status().quotas.map((quota) => ({
    api: quota.api,
    perDay: Math.round(quota.limit / 0.9),
    limit: quota.limit,
    guestLimit: quota.guestLimit,
  })),
  days: [{ day: new Date().toISOString().slice(0, 10), feature: "DEPARTURES", api: "STOP_MONITORING", calls: 12_000, guestCalls: 1_000 }],
});

export const system = (): SystemInfo => ({
  version: "0.6.0",
  java: "25.0.1+8",
  springBoot: "4.1.1",
  builtAt: "2026-10-12T07:00:00Z",
  startedAt: "2026-10-12T08:00:00Z",
  uptimeSeconds: 100_000,
  processors: 4,
  systemCpu: 0.2,
  loadAverage: 0.8,
  heapUsed: 500 * 1024 ** 2,
  heapMax: 2 * 1024 ** 3,
  memoryTotal: 8 * 1024 ** 3,
  memoryFree: 3 * 1024 ** 3,
  diskFree: 40 * 1024 ** 3,
  diskTotal: 100 * 1024 ** 3,
  diskNeeded: 6 * 1024 ** 3,
});

export const sites = (): Sites => ({
  checkedAt: new Date().toISOString(),
  sites: [
    {
      url: "https://guillaumedamiens.com/",
      status: 200,
      millis: 80,
      certificateExpiry: new Date(Date.now() + 60 * 86_400_000).toISOString(),
      error: null,
    },
    {
      url: "https://app.guillaumedamiens.com/",
      status: 200,
      millis: 95,
      certificateExpiry: new Date(Date.now() + 60 * 86_400_000).toISOString(),
      error: null,
    },
  ],
});

export const network = (): Network => ({
  linesPerMode: { METRO: 16, RER: 5, BUS: 1500 },
  stopAreas: 15_000,
  quays: 40_000,
  calendar: { from: "2026-10-01", until: "2026-12-31" },
  publishedVersion: "2026-10-13T06:00:00Z",
  importedVersion: "2026-10-13T06:00:00Z",
  database: { bytes: 4 * 1024 ** 3, postgres: "18.0 (Debian 18.0-1)", postgis: "3.6.0", connections: 7 },
  tables: [{ schema: "gtfs", name: "stop_times", bytes: 2 * 1024 ** 3, rows: 12_000_000 }],
});

export const traffic = (): LineTraffic[] => [
  {
    line: { id: "C01742", name: "A", longName: "RER A", mode: "RER", color: "EB2132", textColor: "FFFFFF" },
    severity: "BLOCKING",
    titles: ["Trafic interrompu entre Nanterre et La Défense"],
  },
  {
    line: { id: "C01371", name: "1", longName: "Métro 1", mode: "METRO", color: "FFCD00", textColor: "000000" },
    severity: null,
    titles: [],
  },
];

export const imports = (): GtfsImport[] => [gtfsImport];

const today = () => new Date().toLocaleDateString("en-CA", { timeZone: "Europe/Paris" });

export const audience = (): Audience => ({
  metrics: [
    { day: today(), metric: "active:account", count: 4 },
    { day: today(), metric: "active:guest", count: 11 },
    { day: today(), metric: "platform:android", count: 9 },
    { day: today(), metric: "platform:web", count: 6 },
    { day: today(), metric: "version:0.5.0", count: 8 },
    { day: today(), metric: "version:dev", count: 1 },
    { day: today(), metric: "version:0.4.0", count: 2 },
    { day: today(), metric: "release:android/0.5.0", count: 7 },
    { day: today(), metric: "release:android/0.4.0", count: 2 },
    { day: today(), metric: "release:web/0.5.0", count: 1 },
    { day: today(), metric: "os:android-16", count: 7 },
    { day: today(), metric: "os:web-firefox", count: 2 },
    { day: today(), metric: "device:phone", count: 8 },
    { day: today(), metric: "device:desktop", count: 1 },
    { day: today(), metric: "visitors:guillaumedamiens.com", count: 23 },
    { day: today(), metric: "visitors:app.guillaumedamiens.com", count: 5 },
  ],
  viewsPerDay: [{ day: today(), host: "guillaumedamiens.com", views: 41 }],
  pages: [{ host: "guillaumedamiens.com", path: "/photos", views: 17 }],
  referrers: [{ host: "guillaumedamiens.com", referrer: "linkedin.com", views: 6 }],
  pagesReadAt: new Date().toISOString(),
});

export const apiUsage = (): ApiUsage => ({
  perHour: [
    {
      hour: new Date(Date.now() - 3_600_000).toISOString(),
      requests: 1200,
      clientErrors: 30,
      serverErrors: 2,
      rateLimited: 5,
      totalMillis: 96_000,
    },
  ],
  endpoints: [
    {
      endpoint: "GET /api/v2/stops/{stopAreaId}/departures",
      requests: 800,
      clientErrors: 10,
      serverErrors: 2,
      rateLimited: 3,
      totalMillis: 64_000,
      maxMillis: 900,
    },
  ],
  callers: [{ day: today(), caller: "GUEST", requests: 700 }],
});

export const security = (): Security => ({
  since: "2026-10-12T08:00:00Z",
  events: [
    { kind: "GOOGLE_TOKEN_REFUSED", today: 1, sinceStart: 3 },
    { kind: "REFRESH_TOKEN_REFUSED", today: 2, sinceStart: 9 },
    { kind: "REFRESH_TOKEN_REUSED", today: 0, sinceStart: 1 },
    { kind: "API_TOKEN_REFUSED", today: 0, sinceStart: 0 },
    { kind: "JWT_REFUSED", today: 27, sinceStart: 31 },
    { kind: "ACCESS_DENIED", today: 4, sinceStart: 12 },
    { kind: "AUTH_RATE_LIMITED", today: 0, sinceStart: 2 },
  ],
  access: { admins: 1, sessions: 64, accountsWithSession: 40, apiTokens: 2, apiTokensExpiringSoon: 0, apiTokensIdle: 1 },
  adminEmails: 1,
  actions: [
    { at: "2026-10-13T09:00:00Z", action: "search-index", count: 2515, error: null },
    { at: "2026-10-13T08:00:00Z", action: "gtfs-import", count: null, error: "AlreadyRunning" },
  ],
});

export const apiTokens = (): ApiToken[] => [
  { id: 7, name: "Bruno", createdAt: "2026-09-01T10:00:00Z", expiresAt: "2027-09-01T10:00:00Z", lastUsedAt: new Date().toISOString() },
];

export const adminTraffic = (): AdminTraffic => ({ snapshotAt: new Date(Date.now() - 60_000).toISOString(), lines: traffic() });

const minutesAgo = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString();
const hourOf = (hoursAgo: number) => new Date(Math.floor(Date.now() / 3_600_000) * 3_600_000 - hoursAgo * 3_600_000).toISOString();

export const alerts = (): Alerts => ({
  checkedAt: minutesAgo(0),
  alerts: [
    {
      id: "prim-open:NAVITIA",
      kind: "prim",
      tone: "bad",
      text: "Calculateur (Navitia) ne répond plus : 503",
      since: minutesAgo(12),
      mute: null,
    },
    {
      id: "security:JWT_REFUSED",
      kind: "security",
      tone: "warn",
      text: "Jeton d'accès falsifié : 27 aujourd'hui",
      since: minutesAgo(90),
      mute: { id: "security:JWT_REFUSED", at: minutesAgo(30), until: null },
    },
  ],
  raised: ["prim-open:NAVITIA"],
  history: [
    { at: minutesAgo(10), id: "prim-open:NAVITIA", tone: "bad", text: "Calculateur (Navitia) ne répond plus : 503", resolved: false },
    {
      at: minutesAgo(300),
      id: "site-down:https://app.guillaumedamiens.com/",
      tone: "bad",
      text: "app.guillaumedamiens.com ne répond pas",
      resolved: true,
    },
  ],
  notifies: true,
  mutes: [{ id: "security:JWT_REFUSED", at: minutesAgo(30), until: null }],
  forecasts: [
    { api: "STOP_MONITORING", used: 120_000, limit: 900_000, perHour: 9_000, projected: 210_000, exhaustedAt: null },
    { api: "NAVITIA", used: 9_000, limit: 18_000, perHour: 4_000, projected: 30_000, exhaustedAt: minutesAgo(-130) },
    { api: "ESTIMATED_TIMETABLE", used: 600, limit: 1_350, perHour: null, projected: null, exhaustedAt: null },
  ],
});

export const settingsHistory = (): SettingChange[] => [
  { at: minutesAgo(60), key: "apps.min-versions", before: { android: "0.9.0" }, after: { android: "0.14.0" } },
  { at: minutesAgo(600), key: "quota.guest-share", before: null, after: 0.2 },
];

export const tasks = (): TaskState[] => [
  {
    task: "gtfs-watch",
    runs: 40,
    failures: 0,
    lastStart: minutesAgo(3),
    lastMillis: 420,
    running: false,
    lastSuccess: minutesAgo(3),
    lastFailure: null,
    lastError: null,
  },
  {
    task: "pages-log",
    runs: 120,
    failures: 2,
    lastStart: minutesAgo(1),
    lastMillis: 35,
    running: false,
    lastSuccess: minutesAgo(6),
    lastFailure: minutesAgo(1),
    lastError: "NoSuchFileException: /var/log/nginx/access.log",
  },
  {
    task: "usage-close-days",
    runs: 0,
    failures: 0,
    lastStart: null,
    lastMillis: null,
    running: false,
    lastSuccess: null,
    lastFailure: null,
    lastError: null,
  },
];

export const logs = (): Logs => ({
  since: "2026-10-12T08:00:00Z",
  perHour: [{ hour: hourOf(1), warnings: 3, errors: 1 }],
  entries: [
    {
      level: "ERROR",
      logger: "com.gdamiens.website.usage.PageViewReader",
      pattern: "Page views unreadable: {}",
      message: "Page views unreadable: /var/log/nginx/access.log",
      exception: "java.nio.file.NoSuchFileException",
      where: "PageViewReader.read:88",
      count: 1,
      first: minutesAgo(60),
      last: minutesAgo(60),
    },
    {
      level: "WARN",
      logger: "com.gdamiens.website.client.PrimClient",
      pattern: "PRIM {} answered {}",
      message: "PRIM NAVITIA answered 503",
      exception: null,
      where: "PrimClient.call:140",
      count: 3,
      first: minutesAgo(70),
      last: minutesAgo(12),
    },
  ],
});

export const availability = (): Availability => ({
  hours: [
    { hour: hourOf(1), target: "site:https://guillaumedamiens.com/", checks: 60, failures: 0, totalMillis: 3_000, maxMillis: 120 },
    { hour: hourOf(1), target: "site:https://app.guillaumedamiens.com/", checks: 60, failures: 3, totalMillis: 6_000, maxMillis: 900 },
    { hour: hourOf(1), target: "prim:NAVITIA", checks: 40, failures: 20, totalMillis: 8_000, maxMillis: 2_000 },
    { hour: hourOf(30), target: "site:https://guillaumedamiens.com/", checks: 60, failures: 0, totalMillis: 3_000, maxMillis: 100 },
  ],
});

export const realtime = (): Realtime => ({
  vehicles: { enabled: true, snapshotAt: minutesAgo(1), lines: 312, attemptedAt: minutesAgo(1), usable: true },
  pacing: { watchedLines: 3, linesAlone: 1, earned: 585, used: 600, limit: 1350, networkSeconds: 100 },
  trafficSnapshotAt: minutesAgo(1),
  elevatorsSnapshotAt: minutesAgo(40),
});

export const settings = (): Setting[] => [
  { key: "apps.min-versions", value: { android: "0.4.0" }, defaultValue: {}, updatedAt: minutesAgo(600) },
  { key: "apps.disabled-features", value: [], defaultValue: [], updatedAt: null },
  { key: "apps.notice", value: {}, defaultValue: {}, updatedAt: null },
  { key: "quota.guest-share", value: 0.15, defaultValue: 0.15, updatedAt: null },
  { key: "budget.guest-journeys-per-day", value: 20, defaultValue: 20, updatedAt: null },
  { key: "budget.guest-journeys-per-ip-per-day", value: 60, defaultValue: 60, updatedAt: null },
  { key: "budget.user-journeys-per-day", value: 100, defaultValue: 100, updatedAt: null },
  { key: "budget.user-journeys-per-hour", value: 30, defaultValue: 30, updatedAt: null },
  { key: "budget.guest-tokens-per-ip-per-hour", value: 10, defaultValue: 10, updatedAt: null },
  { key: "rate-limit.auth-per-minute", value: 10, defaultValue: 10, updatedAt: null },
  { key: "rate-limit.user-per-minute", value: 120, defaultValue: 120, updatedAt: null },
  { key: "rate-limit.anonymous-per-minute", value: 60, defaultValue: 60, updatedAt: null },
];

export const telemetry = (): Telemetry => ({
  metrics: [
    { day: today(), metric: "feature:journey", count: 14 },
    { day: today(), metric: "feature:map", count: 30 },
    { day: today(), metric: "error:0.6.0:SocketException@api_client.dart:120", count: 4 },
    { day: today(), metric: "error:0.5.0:SocketException@api_client.dart:120", count: 1 },
    { day: today(), metric: "error:0.6.0:RangeError@go_card.dart:42", count: 2 },
    { day: today(), metric: "timing:startup:le1000", count: 9 },
    { day: today(), metric: "timing:startup:le5000", count: 1 },
  ],
});
