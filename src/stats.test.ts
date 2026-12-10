import type { AvailabilityHour, QuotaDay } from "./api/types";
import { uptime } from "./format";
import {
  actionLabel,
  appErrors,
  availabilityOf,
  compareVersions,
  errorVersions,
  failuresPerDay,
  forecastText,
  availabilityTone,
  logsOfTheDay,
  logsPerHour,
  newErrors,
  releasesOf,
  responseTimesPerHour,
  SECURITY_EVENT_THRESHOLD,
  securityTone,
  settingValueText,
  telemetryNames,
  telemetryPerDay,
  callsPerApi,
  callsPerFeature,
  metricGroups,
  metricPerDay,
  sites,
  cumulative,
  dayRange,
  fillDays,
  parseRowCounts,
  siteName,
  siteTone,
  slowestRoutes,
  usageTone,
  versionShares,
} from "./stats";
import * as fixtures from "./test/fixtures";

describe("stats", () => {
  it("lists the last days, oldest first", () => {
    expect(dayRange(3, "2026-10-01")).toEqual(["2026-09-29", "2026-09-30", "2026-10-01"]);
  });

  it("fills the days without a count with 0 and adds them up", () => {
    const days = dayRange(4, "2026-10-13");
    const values = fillDays(
      [
        { day: "2026-10-11", count: 2 },
        { day: "2026-10-13", count: 1 },
        { day: "2026-09-01", count: 9 },
      ],
      days,
    );
    expect(values).toEqual([0, 2, 0, 1]);
    expect(cumulative(values, 10)).toEqual([10, 12, 12, 13]);
  });

  it("spreads the PRIM calls per feature and per API", () => {
    const days = dayRange(2, "2026-10-13");
    const quotaDays: QuotaDay[] = [
      { day: "2026-10-12", feature: "DEPARTURES", api: "STOP_MONITORING", calls: 100, guestCalls: 10 },
      { day: "2026-10-13", feature: "JOURNEYS", api: "NAVITIA", calls: 5, guestCalls: 1 },
      { day: "2026-10-13", feature: "PLACES", api: "NAVITIA", calls: 2, guestCalls: 0 },
    ];
    expect(callsPerFeature(quotaDays, days).get("DEPARTURES")).toEqual([100, 0]);
    expect(callsPerFeature(quotaDays, days, true).get("JOURNEYS")).toEqual([0, 1]);
    expect(callsPerApi(quotaDays, days).get("NAVITIA")).toEqual([0, 7]);
  });

  it("reads the rows of an import", () => {
    expect(parseRowCounts("agency=40, stops=54000")).toEqual([
      ["agency", 40],
      ["stops", 54000],
    ]);
    expect(parseRowCounts(null)).toEqual([]);
  });

  it("names the sites by host, with their path", () => {
    expect(siteName("https://app.guillaumedamiens.com/")).toBe("app.guillaumedamiens.com");
    expect(siteName("https://guillaumedamiens.com/api/health")).toBe("guillaumedamiens.com/api/health");
  });

  it("colors a usage from 75 and 90 %", () => {
    expect(usageTone(0.5)).toBe("ok");
    expect(usageTone(0.8)).toBe("warn");
    expect(usageTone(0.95)).toBe("bad");
  });

  it("marks a site down, failing or with a certificate about to expire", () => {
    const site = fixtures.sites().sites[0];
    expect(siteTone(site)).toBe("ok");
    expect(siteTone({ ...site, status: 502 })).toBe("bad");
    expect(siteTone({ ...site, status: 404 })).toBe("warn");
    expect(siteTone({ ...site, certificateExpiry: new Date(Date.now() + 3 * 86_400_000).toISOString() })).toBe("bad");
  });

  it("adds up a metric's rows per day (a closed day and its late members)", () => {
    const metrics = [
      { day: "2026-10-13", metric: "active:guest", count: 10 },
      { day: "2026-10-13", metric: "active:guest", count: 2 },
      { day: "2026-10-14", metric: "active:guest", count: 7 },
      { day: "2026-10-14", metric: "active:account", count: 3 },
    ];
    expect(metricPerDay(metrics, "active:guest", ["2026-10-12", "2026-10-13", "2026-10-14"])).toEqual([0, 12, 7]);
  });

  it("lists the platforms or versions of a day, the most used first", () => {
    const metrics = [
      { day: "2026-10-14", metric: "version:0.4.0", count: 2 },
      { day: "2026-10-14", metric: "version:0.5.0", count: 9 },
      { day: "2026-10-13", metric: "version:0.3.0", count: 4 },
      { day: "2026-10-14", metric: "platform:android", count: 9 },
    ];
    expect(metricGroups(metrics, "version:", "2026-10-14")).toEqual([
      { name: "0.5.0", count: 9 },
      { name: "0.4.0", count: 2 },
    ]);
  });

  it("puts the main site first", () => {
    expect(sites(["app.guillaumedamiens.com", "guillaumedamiens.com", "admin.guillaumedamiens.com", "guillaumedamiens.com"])).toEqual([
      "guillaumedamiens.com",
      "app.guillaumedamiens.com",
      "admin.guillaumedamiens.com",
    ]);
  });
});

describe("security", () => {
  it("tones each kind by today's count", () => {
    expect(securityTone("REFRESH_TOKEN_REUSED", 0)).toBe("ok");
    expect(securityTone("AUTH_RATE_LIMITED", 1)).toBe("warn");
    expect(securityTone("REFRESH_TOKEN_REFUSED", SECURITY_EVENT_THRESHOLD - 1)).toBe("ok");
  });
});

describe("availability", () => {
  const hour = (
    at: string,
    target: string,
    checks: number,
    failures: number,
    totalMillis = checks * 100,
    maxMillis = 300,
  ): AvailabilityHour => ({
    hour: at,
    target,
    checks,
    failures,
    totalMillis,
    maxMillis,
  });
  const hours = [
    hour("2026-10-12T10:00:00Z", "site:https://guillaumedamiens.com/", 60, 0),
    hour("2026-10-13T10:00:00Z", "site:https://guillaumedamiens.com/", 60, 6, 9_000, 2_000),
    hour("2026-10-13T10:00:00Z", "prim:NAVITIA", 10, 10),
  ];

  it("adds up a target's hours, since a moment", () => {
    expect(availabilityOf(hours, "site:https://guillaumedamiens.com/")).toEqual({
      checks: 120,
      failures: 6,
      ratio: 0.95,
      averageMillis: 125,
      maxMillis: 2_000,
    });
    expect(availabilityOf(hours, "site:https://guillaumedamiens.com/", 86_400_000, Date.parse("2026-10-13T12:00:00Z")).ratio).toBe(0.9);
    expect(availabilityOf(hours, "prim:STOP_MONITORING")).toEqual({
      checks: 0,
      failures: 0,
      ratio: null,
      averageMillis: null,
      maxMillis: 0,
    });
  });

  it("counts the failed checks of each Paris day", () => {
    expect(failuresPerDay(hours, "site:https://guillaumedamiens.com/", ["2026-10-11", "2026-10-12", "2026-10-13"])).toEqual([0, 0, 6]);
  });

  it("is ok from 99.9 %, never shown as 100 % with a failure", () => {
    expect(availabilityTone(0.9995)).toBe("ok");
    expect(availabilityTone(0.995)).toBe("warn");
    expect(availabilityTone(0.9)).toBe("bad");
    expect(uptime(0.99996)).toBe("99,99 %");
    expect(uptime(1)).toBe("100 %");
  });
});

describe("telemetry", () => {
  const metrics = [
    { day: "2026-10-12", metric: "feature:journey", count: 4 },
    { day: "2026-10-13", metric: "feature:journey", count: 6 },
    { day: "2026-10-13", metric: "feature:map", count: 12 },
    { day: "2026-10-12", metric: "error:0.6.0:SocketException@api_client.dart:120", count: 3 },
    { day: "2026-10-13", metric: "error:0.6.0:SocketException@api_client.dart:120", count: 2 },
    { day: "2026-10-13", metric: "error:0.5.0:StateError@map_screen.dart:88", count: 1 },
    { day: "2026-10-13", metric: "timing:startup:le1000", count: 9 },
  ];

  it("lists the features, the most used first, and per day", () => {
    expect(telemetryNames(metrics, "feature:")).toEqual([
      { name: "map", count: 12 },
      { name: "journey", count: 10 },
    ]);
    expect(telemetryPerDay(metrics, "feature:journey", ["2026-10-11", "2026-10-12", "2026-10-13"])).toEqual([0, 4, 6]);
  });

  it("reads the errors: version, type and place, the most frequent first", () => {
    expect(appErrors(metrics)).toEqual([
      { version: "0.6.0", kind: "SocketException", where: "api_client.dart:120", count: 5, lastDay: "2026-10-13" },
      { version: "0.5.0", kind: "StateError", where: "map_screen.dart:88", count: 1, lastDay: "2026-10-13" },
    ]);
  });
});

describe("server logs", () => {
  const now = Date.parse("2026-10-13T12:30:00Z");
  const perHour = [
    { hour: "2026-10-12T11:00:00Z", warnings: 5, errors: 5 },
    { hour: "2026-10-12T12:00:00Z", warnings: 1, errors: 0 },
    { hour: "2026-10-13T12:00:00Z", warnings: 0, errors: 2 },
  ];

  it("adds up the last 24 hours", () => {
    expect(logsOfTheDay(perHour, now)).toEqual({ errors: 2, warnings: 1 });
  });

  it("gives every hour of the last 2 days", () => {
    const hours = logsPerHour(perHour, now);
    expect(hours).toHaveLength(48);
    expect(hours[0]).toEqual({ hour: "2026-10-11T13:00:00.000Z", warnings: 0, errors: 0 });
    expect(hours.at(-1)).toEqual({ hour: "2026-10-13T12:00:00.000Z", warnings: 0, errors: 2 });
  });
});

describe("journal", () => {
  it("names the actions, settings included", () => {
    expect(actionLabel("logs-clear")).toBe("Effacer le journal du serveur");
    expect(actionLabel("rail-traces")).toBe("Recharger les tracés du réseau ferré");
    expect(actionLabel("setting:apps.notice")).toBe("Réglage message des apps modifié");
    expect(actionLabel("setting-reset:quota.guest-share")).toBe("Réglage part des invités dans les quotas PRIM rendu à la configuration");
    expect(actionLabel("unknown")).toBe("unknown");
  });
});

describe("quota forecast", () => {
  const forecast = { api: "NAVITIA", used: 9_000, limit: 18_000, perHour: 1_000, projected: 15_000, exhaustedAt: null };

  it("says the day at the last hour's pace", () => {
    expect(forecastText(forecast)).toEqual({ text: expect.stringMatching(/1\s000 par heure\), environ 15\s000 d'ici minuit \(83,3\s%\)/) });
  });

  it("warns when the quota runs out before midnight", () => {
    const result = forecastText({ ...forecast, exhaustedAt: "2026-12-04T17:30:00Z" });
    expect(result.tone).toBe("warn");
    expect(result.text).toMatch(/épuisé vers 18:30/);
  });

  it("waits for half an hour of measure", () => {
    expect(forecastText({ ...forecast, perHour: null, projected: null }).text).toBe("Rythme mesuré après une demi-heure de service");
  });
});

describe("settings' history", () => {
  it("says each kind of value in words", () => {
    expect(settingValueText("apps.min-versions", null)).toBe("configuration");
    expect(settingValueText("apps.min-versions", { android: "0.14.0", web: "" })).toBe("android 0.14.0");
    expect(settingValueText("apps.disabled-features", [])).toBe("aucune");
    expect(settingValueText("apps.disabled-features", ["vehicles"])).toBe("vehicles");
    expect(settingValueText("apps.notice", { fr: "Grève mardi" })).toBe("fr : « Grève mardi »");
    expect(settingValueText("quota.guest-share", 0.2)).toMatch(/^20\s%$/);
    expect(settingValueText("budget.user-journeys-per-day", 1500)).toMatch(/^1\s500$/);
  });
});

describe("versions", () => {
  it("orders X.Y.Z versions as numbers, the others after", () => {
    expect(["0.10.0", "0.9.2", "dev", "1.0.0"].sort(compareVersions)).toEqual(["0.9.2", "0.10.0", "1.0.0", "dev"]);
  });

  it("gives each version's share of the devices per day", () => {
    const shares = versionShares(
      [
        { day: "2026-12-03", metric: "version:0.5.0", count: 3 },
        { day: "2026-12-03", metric: "version:0.4.0", count: 1 },
        { day: "2026-12-04", metric: "version:0.5.0", count: 1 },
      ],
      ["2026-12-03", "2026-12-04"],
    );
    expect(shares).toEqual([
      { label: "0.5.0", values: [0.75, 1] },
      { label: "Autres", values: [0.25, 0] },
    ]);
  });

  it("counts per platform the devices on an older version", () => {
    const releases = releasesOf(
      [
        { day: "2026-12-04", metric: "release:android/0.5.0", count: 7 },
        { day: "2026-12-04", metric: "release:android/0.4.0", count: 2 },
        { day: "2026-12-04", metric: "release:web/0.5.0", count: 1 },
      ],
      "2026-12-04",
    );
    expect(releases.map(({ platform, version, older, total }) => [platform, version, older, total])).toEqual([
      ["android", "0.5.0", 2, 9],
      ["android", "0.4.0", 0, 9],
      ["web", "0.5.0", 0, 1],
    ]);
  });
});

describe("app errors per version", () => {
  const error = (version: string, kind: string, where = "a.dart:1") => ({ version, kind, where, count: 1, lastDay: "2026-12-04" });

  it("lists the versions, the latest first", () => {
    expect(errorVersions([error("0.9.0", "A"), error("unknown", "A"), error("0.10.0", "B")])).toEqual(["0.10.0", "0.9.0"]);
  });

  it("finds what the latest version brought", () => {
    const errors = [error("0.9.0", "StateError"), error("0.10.0", "StateError"), error("0.10.0", "RangeError", "b.dart:2")];
    expect([...newErrors(errors)]).toEqual(["0.10.0:RangeError@b.dart:2"]);
    // A single version: nothing to compare with
    expect(newErrors([error("0.10.0", "RangeError")]).size).toBe(0);
  });
});

describe("response times per hour", () => {
  it("gives the mean and longest of each of the last 48 hours", () => {
    const now = Date.parse("2026-12-04T10:30:00Z");
    const hours = responseTimesPerHour(
      [
        { hour: "2026-12-04T09:00:00Z", target: "prim:NAVITIA", checks: 4, failures: 0, totalMillis: 1_000, maxMillis: 600 },
        { hour: "2026-12-04T09:00:00Z", target: "prim:STOP_MONITORING", checks: 1, failures: 0, totalMillis: 90, maxMillis: 90 },
      ],
      "prim:NAVITIA",
      now,
    );
    expect(hours).toHaveLength(48);
    expect(hours.at(-2)).toEqual({ hour: "2026-12-04T09:00:00.000Z", average: 250, max: 600 });
    expect(hours.at(-1)).toEqual({ hour: "2026-12-04T10:00:00.000Z", average: null, max: null });
  });
});

describe("slowest routes", () => {
  const route = (endpoint: string, requests: number, totalMillis: number) => ({
    endpoint,
    requests,
    clientErrors: 0,
    serverErrors: 0,
    rateLimited: 0,
    totalMillis,
    maxMillis: 900,
  });

  it("ranks by mean time against the period before", () => {
    const routes = slowestRoutes(
      [route("GET /a", 100, 30_000), route("GET /b", 50, 2_500), route("GET /rare", 3, 9_000)],
      [route("GET /a", 200, 40_000), route("GET /b", 100, 5_000)],
    );
    // /a: 300 ms now, 100 ms before; /rare: too few requests
    expect(routes.map(({ endpoint, averageMillis, previousMillis, slower }) => [endpoint, averageMillis, previousMillis, slower])).toEqual([
      ["GET /a", 300, 100, true],
      ["GET /b", 50, 50, false],
    ]);
  });

  it("compares nothing without the period before", () => {
    expect(slowestRoutes([route("GET /a", 100, 30_000)], null)[0].previousMillis).toBeNull();
  });
});
