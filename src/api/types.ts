// Answers of the backend's admin endpoints (website-back: AdminController, AdminStatsController, GtfsController) and
// of the mobility API used here. Instants are ISO strings, days ISO dates (Paris days).

export type PrimApi = "STOP_MONITORING" | "ESTIMATED_TIMETABLE" | "NAVITIA" | "DISRUPTIONS_BULK";
export type Feature = "DEPARTURES" | "VEHICLES" | "JOURNEYS" | "WALKING_PATHS" | "PLACES" | "TRAFFIC";
export type TransportMode = "BUS" | "NOCTILIEN" | "METRO" | "TRAM" | "TER" | "TRANSILIEN" | "RER";

export interface QuotaUsage {
  api: PrimApi;
  used: number;
  limit: number;
  guestUsed: number;
  guestLimit: number;
  primUsed: number | null;
  primLimit: number | null;
  primObservedAt: string | null;
}

export interface FeatureUsage {
  feature: Feature;
  api: PrimApi;
  calls: number;
  guestCalls: number;
}

export interface CircuitStatus {
  api: PrimApi;
  state: "CLOSED" | "OPEN" | "TRIAL";
  failures: number;
  openUntil: string | null;
  lastFailureAt: string | null;
  lastError: string | null;
}

export interface GtfsImport {
  id: number;
  source: "WATCH" | "MANUAL";
  feedDate: string | null;
  startedAt: string;
  finishedAt: string | null;
  status: "RUNNING" | "SUCCESS" | "FAILED";
  /** "agency=12, calendar=345, …" */
  rowCounts: string | null;
  error: string | null;
}

export interface Status {
  now: string;
  startedAt: string;
  quotas: QuotaUsage[];
  features: FeatureUsage[];
  prim: CircuitStatus[];
  lastGtfsSuccess: GtfsImport | null;
  lastGtfsImport: GtfsImport | null;
  gtfsStale: boolean;
  trafficSnapshotAt: string | null;
  elevatorsSnapshotAt: string | null;
}

export interface DayCount {
  day: string;
  count: number;
}

export interface GroupCount {
  group: string;
  count: number;
}

export interface Accounts {
  counts: {
    total: number;
    admins: number;
    activeToday: number;
    active7Days: number;
    active30Days: number;
    new7Days: number;
    new30Days: number;
    withSession: number;
    apiTokens: number;
    apiTokensUsed7Days: number;
  };
  signUps: DayCount[];
  activePerDay: DayCount[];
  lastSignIns: GroupCount[];
  favoritesPerAccount: GroupCount[];
}

export interface LineSummary {
  id: string;
  name: string;
  longName: string | null;
  mode: TransportMode | null;
  color: string | null;
  textColor: string | null;
}

export interface Favorites {
  total: number;
  accounts: number;
  perKind: GroupCount[];
  stops: { id: string; name: string | null; count: number }[];
  lines: { line: LineSummary; count: number }[];
  created: DayCount[];
}

export interface QuotaDay {
  day: string;
  feature: Feature;
  api: PrimApi;
  calls: number;
  guestCalls: number;
}

export interface Quotas {
  apis: { api: PrimApi; perDay: number; limit: number; guestLimit: number }[];
  days: QuotaDay[];
}

export interface TableSize {
  schema: string;
  name: string;
  bytes: number;
  rows: number;
}

export interface Network {
  linesPerMode: Partial<Record<TransportMode, number>>;
  stopAreas: number;
  quays: number;
  calendar: { from: string | null; until: string | null };
  publishedVersion: string | null;
  importedVersion: string | null;
  database: { bytes: number; postgres: string; postgis: string | null; connections: number };
  tables: TableSize[];
}

export interface SystemInfo {
  /** The backend's release ("0.6.0"), "dev" for a build without tag */
  version: string;
  java: string;
  springBoot: string;
  builtAt: string | null;
  startedAt: string;
  uptimeSeconds: number;
  processors: number;
  systemCpu: number | null;
  loadAverage: number | null;
  heapUsed: number;
  heapMax: number;
  memoryTotal: number | null;
  memoryFree: number | null;
  diskFree: number;
  diskTotal: number;
  /** A GTFS import doesn't start with less free */
  diskNeeded: number;
}

export interface SiteCheck {
  url: string;
  status: number | null;
  millis: number | null;
  certificateExpiry: string | null;
  error: string | null;
}

export interface Sites {
  checkedAt: string;
  sites: SiteCheck[];
}

export type Severity = "INFO" | "DISRUPTED" | "BLOCKING";

export interface LineTraffic {
  line: LineSummary;
  severity: Severity | null;
  titles: string[];
}

export interface Account {
  email: string | null;
  firstName: string | null;
  role: string;
  google: boolean;
  createdAt: string;
}

export interface ActionResult {
  at: string;
  count: number | null;
}

export interface HourRequests {
  /** Instant of the hour (UTC) */
  hour: string;
  requests: number;
  clientErrors: number;
  serverErrors: number;
  rateLimited: number;
  totalMillis: number;
}

export interface EndpointRequests {
  /** "GET /api/v2/stops/{stopAreaId}/departures" */
  endpoint: string;
  requests: number;
  clientErrors: number;
  serverErrors: number;
  rateLimited: number;
  totalMillis: number;
  maxMillis: number;
}

export type Caller = "ACCOUNT" | "GUEST" | "ANONYMOUS";

export interface ApiUsage {
  perHour: HourRequests[];
  endpoints: EndpointRequests[];
  callers: { day: string; caller: Caller; requests: number }[];
}

/** Distinct members of a metric on a day: active:account, active:guest, platform:android, version:0.4.0, visitors:<site> */
export interface MetricCount {
  day: string;
  metric: string;
  count: number;
}

export interface Audience {
  metrics: MetricCount[];
  viewsPerDay: { day: string; host: string; views: number }[];
  pages: { host: string; path: string; views: number }[];
  referrers: { host: string; referrer: string; views: number }[];
  /** When the page log of nginx was last read, null when it isn't (development) */
  pagesReadAt: string | null;
}

/** Refused credentials and access counted by the backend (SecurityEvents.Kind) */
export type SecurityEventKind =
  | "GOOGLE_TOKEN_REFUSED"
  | "REFRESH_TOKEN_REFUSED"
  | "REFRESH_TOKEN_REUSED"
  | "API_TOKEN_REFUSED"
  | "JWT_REFUSED"
  | "ACCESS_DENIED"
  | "AUTH_RATE_LIMITED";

export interface SecurityEventCount {
  kind: SecurityEventKind;
  /** Since midnight in Paris */
  today: number;
  sinceStart: number;
}

/** An admin action as the server recorded it */
export interface AdminActionEntry {
  at: string;
  /** traffic, elevators, search-index, prim-circuits, sessions-cleanup, gtfs-import */
  action: string;
  count: number | null;
  /** Kind of error when it failed */
  error: string | null;
}

export interface AccessCounts {
  admins: number;
  sessions: number;
  accountsWithSession: number;
  apiTokens: number;
  apiTokensExpiringSoon: number;
  apiTokensIdle: number;
}

/** GET /api/admin/stats/security: in memory since the backend started */
export interface Security {
  since: string;
  events: SecurityEventCount[];
  access: AccessCounts;
  /** Addresses that get the admin role */
  adminEmails: number;
  actions: AdminActionEntry[];
}

/** A personal API token of the signed-in admin, without its value */
export interface ApiToken {
  id: number;
  name: string;
  createdAt: string;
  expiresAt: string;
  lastUsedAt: string | null;
}

export interface NewApiToken {
  apiToken: ApiToken;
  /** Given this once */
  token: string;
}

export interface Sessions {
  active: number;
}

/** GET /api/admin/alerts: what needs a look, worked out by the server every minute */
export type AlertKind = "gtfs" | "prim" | "quota" | "site" | "certificate" | "machine" | "security" | "task" | "logs" | "app";

/** An alert an admin muted: not pushed to the phone until [until], or until resolved when null */
export interface AlertMute {
  id: string;
  at: string;
  until: string | null;
}

/** A quota's day at the pace of the last hour (null until measured for 30 min) */
export interface QuotaForecast {
  api: string;
  used: number;
  limit: number;
  perHour: number | null;
  projected: number | null;
  /** Before midnight only */
  exhaustedAt: string | null;
}

export interface ServerAlert {
  /** Stable from check to check ("site-down:https://…") */
  id: string;
  kind: AlertKind;
  tone: "warn" | "bad";
  text: string;
  since: string;
  mute: AlertMute | null;
}

export interface AlertEvent {
  at: string;
  id: string;
  tone: "warn" | "bad";
  text: string;
  resolved: boolean;
}

export interface Alerts {
  checkedAt: string;
  alerts: ServerAlert[];
  /** Found at two checks in a row, pushed to ntfy */
  raised: string[];
  history: AlertEvent[];
  /** ntfy is set up */
  notifies: boolean;
  mutes: AlertMute[];
  forecasts: QuotaForecast[];
}

/** GET /api/admin/tasks: the background tasks since the server started */
export interface TaskState {
  task: string;
  runs: number;
  failures: number;
  lastStart: string | null;
  lastMillis: number | null;
  running: boolean;
  lastSuccess: string | null;
  lastFailure: string | null;
  lastError: string | null;
}

/** GET /api/admin/logs: warnings and errors logged, grouped */
export interface LogEntry {
  level: "WARN" | "ERROR";
  logger: string;
  /** The message before its arguments */
  pattern: string;
  /** The last one, arguments put in */
  message: string;
  exception: string | null;
  /** First line of the server's own code ("ApiQuotaStore.save:72") */
  where: string | null;
  count: number;
  first: string;
  last: string;
}

export interface Logs {
  since: string;
  perHour: { hour: string; warnings: number; errors: number }[];
  entries: LogEntry[];
}

/** GET /api/admin/stats/availability: per hour and target ("site:<url>", "prim:<API>") */
export interface AvailabilityHour {
  hour: string;
  target: string;
  checks: number;
  failures: number;
  totalMillis: number;
  maxMillis: number;
}

export interface Availability {
  hours: AvailabilityHour[];
}

/** GET /api/admin/traffic: the traffic as last fetched for the apps, never fetching it */
export interface AdminTraffic {
  snapshotAt: string | null;
  lines: LineTraffic[];
}

/** GET /api/admin/realtime */
export interface Realtime {
  vehicles: { enabled: boolean; snapshotAt: string | null; lines: number; attemptedAt: string | null; usable: boolean };
  pacing: { watchedLines: number; linesAlone: number; earned: number; used: number; limit: number; networkSeconds: number };
  trafficSnapshotAt: string | null;
  elevatorsSnapshotAt: string | null;
}

/** GET /api/admin/settings: what an admin changes without a deployment */
export interface Setting {
  key: string;
  value: unknown;
  defaultValue: unknown;
  /** When an admin set it, null when it has the configuration's value */
  updatedAt: string | null;
}

/** GET /api/admin/settings/history: a change by an admin; null is the configuration's value */
export interface SettingChange {
  at: string;
  key: string;
  before: unknown;
  after: unknown;
}

/** GET /api/admin/stats/telemetry: what the apps send, added up per day */
export interface Telemetry {
  /** feature:<name>, error:<version>:<type>@<file:line>, timing:<measure>:<bucket> */
  metrics: { day: string; metric: string; count: number }[];
}
