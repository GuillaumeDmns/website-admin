import type { ApiUsage, Caller } from "../api/types";
import { BarChart } from "../components/charts";
import { Grid, Kpi, Load, Note, Section, StatusBadge, Table } from "../components/ui";
import { useApi } from "../data";
import { compact, number, percent, shortDay, time } from "../format";
import { CALLER_LABELS, dayRange, parisDayOf, SLOW_MIN_REQUESTS, slowestRoutes, type SlowRoute, sum } from "../stats";
import styles from "./pages.module.css";

const CALLERS: Caller[] = ["ACCOUNT", "GUEST", "ANONYMOUS"];

/** Days the server keeps (AdminStatsService.MAX_DAYS) */
const MAX_DAYS = 366;

/** The slowest routes, against the period before: a route much slower than before is a regression to look at */
function SlowRoutes({ routes, compared }: { routes: SlowRoute[]; compared: boolean }) {
  return (
    <Section title="Routes les plus lentes" id="slow-routes">
      {routes.length === 0 ? (
        <Note>Aucune route avec au moins {SLOW_MIN_REQUESTS} requêtes sur la période.</Note>
      ) : (
        <Table caption="Temps de réponse moyen des routes les plus lentes">
          <thead>
            <tr>
              <th scope="col">Route</th>
              <th scope="col" data-numeric>
                Requêtes
              </th>
              <th scope="col" data-numeric>
                Moyenne
              </th>
              {compared && (
                <th scope="col" data-numeric>
                  Période d'avant
                </th>
              )}
              <th scope="col" data-numeric>
                Max
              </th>
            </tr>
          </thead>
          <tbody>
            {routes.map((route) => (
              <tr key={route.endpoint}>
                <td>
                  <code>{route.endpoint}</code>
                </td>
                <td data-numeric>{number(route.requests)}</td>
                <td data-numeric>
                  {route.slower ? (
                    <StatusBadge tone="warn">{number(route.averageMillis)} ms</StatusBadge>
                  ) : (
                    `${number(route.averageMillis)} ms`
                  )}
                </td>
                {compared && <td data-numeric>{route.previousMillis === null ? "—" : `${number(route.previousMillis)} ms`}</td>}
                <td data-numeric>{number(route.maxMillis)} ms</td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
      <Note>
        Routes d'au moins {SLOW_MIN_REQUESTS} requêtes sur la période. En orange : moitié plus lente que sur la période d'avant (et 50 ms de
        plus au moins).
      </Note>
    </Section>
  );
}

/** How the backend's API is used and answers: requests per hour or day, per route, per kind of caller */
export function ApiSections({ days }: { days: number }) {
  const usage = useApi<ApiUsage>(`/api/admin/stats/usage?days=${days}`);
  // This period and the one before together, to compare the routes' times (the server keeps a year)
  const compared = days * 2 <= MAX_DAYS;
  const both = useApi<ApiUsage>(compared ? `/api/admin/stats/usage?days=${days * 2}` : null);
  const range = dayRange(days);

  return (
    <>
      <Load resource={usage} label="l'utilisation de l'API">
        {(data) => {
          const total = sum(data.perHour.map((hour) => hour.requests));
          const serverErrors = sum(data.perHour.map((hour) => hour.serverErrors));
          const rateLimited = sum(data.perHour.map((hour) => hour.rateLimited));
          const totalMillis = sum(data.perHour.map((hour) => hour.totalMillis));
          // Per hour over 2 days at most, per day beyond
          const hourly = days <= 2;
          const buckets = hourly ? data.perHour.map((hour) => hour.hour) : range;
          const bucketOf = (hour: string) => (hourly ? hour : parisDayOf(hour));
          const series = (pick: (hour: ApiUsage["perHour"][number]) => number) =>
            buckets.map((bucket) => sum(data.perHour.filter((hour) => bucketOf(hour.hour) === bucket).map(pick)));
          const labels = hourly ? buckets.map((hour) => time(hour).slice(0, 5)) : range.map(shortDay);
          return (
            <>
              <Section title="API du serveur" id="api">
                <Grid>
                  <Kpi
                    label="Requêtes"
                    value={compact(total)}
                    detail={`${number(Math.round(total / Math.max(1, days)))} par jour en moyenne`}
                  />
                  <Kpi
                    label="Erreurs du serveur (5xx)"
                    value={number(serverErrors)}
                    tone={total > 0 && serverErrors / total > 0.01 ? "bad" : undefined}
                    detail={total > 0 ? `${percent(serverErrors / total)} des requêtes` : undefined}
                  />
                  <Kpi
                    label="Refus (429)"
                    value={number(rateLimited)}
                    tone={total > 0 && rateLimited / total > 0.01 ? "warn" : undefined}
                    detail="trop de requêtes d'un même appelant"
                  />
                  <Kpi label="Temps de réponse moyen" value={`${number(total > 0 ? Math.round(totalMillis / total) : 0)} ms`} />
                </Grid>
                <BarChart
                  title={hourly ? "Requêtes par heure" : "Requêtes par jour"}
                  labels={labels}
                  series={[
                    {
                      label: "Réussies",
                      values: series((hour) => hour.requests - hour.clientErrors - hour.serverErrors - hour.rateLimited),
                    },
                    { label: "Erreurs de la requête (4xx)", values: series((hour) => hour.clientErrors) },
                    { label: "Refus (429)", values: series((hour) => hour.rateLimited) },
                    { label: "Erreurs du serveur (5xx)", values: series((hour) => hour.serverErrors) },
                  ]}
                  format={compact}
                  height={200}
                />
              </Section>

              <Section title="Requêtes par type d'appelant" id="callers">
                <BarChart
                  title="Requêtes par jour et par type d'appelant"
                  labels={range.map(shortDay)}
                  series={CALLERS.map((caller) => ({
                    label: CALLER_LABELS[caller],
                    values: range.map((day) =>
                      sum(data.callers.filter((entry) => entry.day === day && entry.caller === caller).map((entry) => entry.requests)),
                    ),
                  }))}
                  format={compact}
                />
                <Note>« Sans jeton » : connexion, renouvellement de session, santé du serveur.</Note>
              </Section>

              <Section title="Requêtes par route" id="endpoints">
                <Table caption="Requêtes par route">
                  <thead>
                    <tr>
                      <th scope="col">Route</th>
                      <th scope="col" data-numeric>
                        Requêtes
                      </th>
                      <th scope="col" data-numeric>
                        4xx
                      </th>
                      <th scope="col" data-numeric>
                        429
                      </th>
                      <th scope="col" data-numeric>
                        5xx
                      </th>
                      <th scope="col" data-numeric>
                        Moyenne
                      </th>
                      <th scope="col" data-numeric>
                        Max
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.endpoints.map((endpoint) => (
                      <tr key={endpoint.endpoint}>
                        <td>
                          <code>{endpoint.endpoint}</code>
                        </td>
                        <td data-numeric>{number(endpoint.requests)}</td>
                        <td data-numeric>{number(endpoint.clientErrors)}</td>
                        <td data-numeric>{number(endpoint.rateLimited)}</td>
                        <td data-numeric className={endpoint.serverErrors > 0 ? styles.error : undefined}>
                          {number(endpoint.serverErrors)}
                        </td>
                        <td data-numeric>{number(Math.round(endpoint.totalMillis / Math.max(1, endpoint.requests)))} ms</td>
                        <td data-numeric>{number(endpoint.maxMillis)} ms</td>
                      </tr>
                    ))}
                  </tbody>
                </Table>
                <Note>Les 60 routes les plus demandées, comptées depuis la mise en place des statistiques d'usage.</Note>
              </Section>

              <SlowRoutes routes={slowestRoutes(data.endpoints, both.data?.endpoints ?? null)} compared={compared} />
            </>
          );
        }}
      </Load>
    </>
  );
}
