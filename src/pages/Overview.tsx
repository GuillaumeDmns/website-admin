import { useState } from "react";
import { Link } from "react-router-dom";

import { post } from "../api/client";

import type {
  Accounts,
  AdminTraffic,
  Alerts,
  Audience,
  Logs,
  Quotas,
  ServerAlert,
  Sites,
  Status,
  SystemInfo,
  Telemetry,
} from "../api/types";
import { Sparkline } from "../components/charts";
import { Grid, Kpi, Load, Note, PageTitle, Section, StatusBadge } from "../components/ui";
import { useApi } from "../data";
import { compact, dateTime, duration, number, percent, relative, time } from "../format";
import {
  ALERT_PAGES,
  appErrors,
  callsPerApi,
  certificateTone,
  cumulative,
  dayRange,
  fillDays,
  logsOfTheDay,
  metricPerDay,
  siteTone,
  sum,
  usageTone,
} from "../stats";
import styles from "./pages.module.css";

/** Mutes offered for an alert: hours, null until resolved */
const MUTES: { hours: number | null; label: string }[] = [
  { hours: 1, label: "1 h" },
  { hours: 24, label: "1 jour" },
  { hours: null, label: "jusqu'à sa résolution" },
];

/** Mutes an alert (no notification on the phone meanwhile), or pushes it again */
function MuteControl({ alert, onChange }: { alert: ServerAlert; onChange: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const act = async (path: string, body: unknown) => {
    setBusy(true);
    setError(null);
    try {
      await post(path, body);
      onChange();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : String(failure));
    } finally {
      setBusy(false);
    }
  };
  return (
    <span className={styles.mute}>
      {alert.mute ? (
        <>
          <span className={styles.muted}>
            en sourdine {alert.mute.until ? `jusqu'à ${dateTime(alert.mute.until)}` : "jusqu'à sa résolution"}
          </span>{" "}
          <button
            type="button"
            className={styles.linkButton}
            disabled={busy}
            onClick={() => void act("/api/admin/actions/alert-unmute", { id: alert.id })}
          >
            Réactiver
          </button>
        </>
      ) : (
        <details>
          <summary>Sourdine</summary>
          <span className={styles.muteChoices} aria-label={`Mettre en sourdine : ${alert.text}`}>
            {MUTES.map((mute) => (
              <button
                key={mute.label}
                type="button"
                className={styles.linkButton}
                disabled={busy}
                onClick={() => void act("/api/admin/actions/alert-mute", { id: alert.id, hours: mute.hours })}
              >
                {mute.label}
              </button>
            ))}
          </span>
        </details>
      )}
      {error && <StatusBadge tone="bad">{error}</StatusBadge>}
    </span>
  );
}

/** Events of the alerts' history shown */
const HISTORY = 8;

/** What needs a look (the server's alerts) and the key figures, each leading to its page */
export default function Overview() {
  const alerts = useApi<Alerts>("/api/admin/alerts");

  return (
    <>
      <PageTitle title="Vue d'ensemble">
        L'application, son serveur et les sites en un coup d'œil
        {alerts.loadedAt ? `, mis à jour à ${time(new Date(alerts.loadedAt).toISOString())}` : ""}.
      </PageTitle>

      <Section
        title="À surveiller"
        id="alerts"
        aside={
          alerts.data && (
            <Link to="/admin#notifications">{alerts.data.notifies ? "Envoyées sur le téléphone" : "Pas envoyées sur le téléphone"}</Link>
          )
        }
      >
        <Load resource={alerts} label="les alertes">
          {(data) => (
            <>
              {data.alerts.length === 0 ? (
                <StatusBadge tone="ok">Rien à signaler</StatusBadge>
              ) : (
                <ul className={styles.alerts}>
                  {data.alerts.map((alert) => (
                    <li key={alert.id}>
                      <StatusBadge tone={alert.tone}>
                        <Link to={ALERT_PAGES[alert.kind] ?? "/"}>{alert.text}</Link>
                      </StatusBadge>{" "}
                      <span className={styles.muted}>{relative(alert.since)}</span>
                      {data.notifies && <MuteControl alert={alert} onChange={alerts.reload} />}
                    </li>
                  ))}
                </ul>
              )}
              {data.history.length > 0 && (
                <details className={styles.history}>
                  <summary>Dernières alertes</summary>
                  <ul>
                    {data.history.slice(0, HISTORY).map((event) => (
                      <li key={event.at + event.id + event.resolved}>
                        <span className={styles.muted}>{dateTime(event.at)}</span>{" "}
                        <StatusBadge tone={event.resolved ? "ok" : event.tone}>
                          {event.resolved ? "Résolu" : "Levée"} : {event.text}
                        </StatusBadge>
                      </li>
                    ))}
                  </ul>
                </details>
              )}
            </>
          )}
        </Load>
        <Note>
          Vérifié par le serveur chaque minute ; une alerte n'est envoyée qu'une fois vue deux minutes de suite. Une alerte en sourdine
          reste listée mais n'arrive plus sur le téléphone.
        </Note>
      </Section>

      <KeyFigures />
    </>
  );
}

function KeyFigures() {
  const status = useApi<Status>("/api/admin/status");
  const accounts = useApi<Accounts>("/api/admin/stats/accounts?days=30");
  const quotas = useApi<Quotas>("/api/admin/stats/quotas?days=30");
  const system = useApi<SystemInfo>("/api/admin/stats/system");
  const sites = useApi<Sites>("/api/admin/stats/sites");
  const traffic = useApi<AdminTraffic>("/api/admin/traffic");
  const audience = useApi<Audience>("/api/admin/stats/audience?days=30");
  const logs = useApi<Logs>("/api/admin/logs");
  const telemetry = useApi<Telemetry>("/api/admin/stats/telemetry?days=7");
  const days = dayRange(30);

  return (
    <Section title="Chiffres clés" id="kpis">
      <Grid>
        <Load resource={audience} label="l'audience">
          {(data) => {
            const accountsPerDay = metricPerDay(data.metrics, "active:account", days);
            const guestsPerDay = metricPerDay(data.metrics, "active:guest", days);
            const users = days.map((_, index) => accountsPerDay[index] + guestsPerDay[index]);
            const visitors = days.map((day) =>
              sum(data.metrics.filter((entry) => entry.day === day && entry.metric.startsWith("visitors:")).map((entry) => entry.count)),
            );
            return (
              <>
                <Kpi
                  label="Utilisateurs de l'app aujourd'hui"
                  value={number(users.at(-1) ?? 0)}
                  detail="comptes et appareils invités"
                  to="/users"
                  chart={<Sparkline values={users} label="Utilisateurs par jour sur 30 jours" />}
                />
                <Kpi
                  label="Visiteurs des sites aujourd'hui"
                  value={number(visitors.at(-1) ?? 0)}
                  detail="site, app web et admin"
                  to="/users"
                  chart={<Sparkline values={visitors} label="Visiteurs par jour sur 30 jours" />}
                />
              </>
            );
          }}
        </Load>
        <Load resource={accounts} label="des comptes">
          {({ counts, signUps }) => (
            <Kpi
              label="Comptes"
              value={number(counts.total)}
              detail={`+${number(counts.new7Days)} en 7 jours, ${number(counts.active7Days)} actifs en 7 jours`}
              to="/users#accounts"
              chart={
                <Sparkline values={cumulative(fillDays(signUps, days), counts.total - counts.new30Days)} label="Comptes sur 30 jours" />
              }
            />
          )}
        </Load>
        <Load resource={status} label="l'état du service">
          {(data) => {
            const used = sum(data.quotas.map((quota) => quota.used));
            // The share of its quota the most used API has used
            const tightest = Math.max(0, ...data.quotas.map((quota) => (quota.limit > 0 ? quota.used / quota.limit : 0)));
            const perDay = quotas.data ? sumPerDay(quotas.data, days) : undefined;
            return (
              <>
                <Kpi
                  label="Appels PRIM aujourd'hui"
                  value={compact(used)}
                  detail={`quota le plus entamé : ${percent(tightest)}`}
                  tone={usageTone(tightest) === "ok" ? undefined : usageTone(tightest)}
                  to="/prim"
                  chart={perDay && <Sparkline values={perDay} label="Appels PRIM par jour sur 30 jours" />}
                />
                <Kpi
                  label="GTFS"
                  value={data.gtfsStale ? "En retard" : "À jour"}
                  tone={data.gtfsStale ? "bad" : data.lastGtfsImport?.status === "FAILED" ? "warn" : "ok"}
                  detail={`importé ${relative(data.lastGtfsSuccess?.finishedAt)}`}
                  to="/data#gtfs"
                />
              </>
            );
          }}
        </Load>
        <Load resource={traffic} label="l'info trafic">
          {({ lines, snapshotAt }) => {
            const disrupted = lines.filter((line) => line.severity === "DISRUPTED" || line.severity === "BLOCKING");
            const blocking = disrupted.filter((line) => line.severity === "BLOCKING").length;
            return (
              <Kpi
                label="Lignes perturbées"
                value={snapshotAt ? number(disrupted.length) : "—"}
                detail={
                  !snapshotAt
                    ? "info trafic pas encore relevée"
                    : blocking > 0
                      ? `dont ${number(blocking)} interrompue${blocking > 1 ? "s" : ""}`
                      : "aucune interrompue"
                }
                tone={blocking > 0 ? "warn" : undefined}
                to="/data#traffic"
              />
            );
          }}
        </Load>
        <Load resource={sites} label="les sites">
          {({ sites: checks }) => {
            const up = checks.filter((site) => siteTone(site) !== "bad").length;
            const expiries = checks.flatMap((site) => (site.certificateExpiry ? [site.certificateExpiry] : [])).sort();
            return (
              <Kpi
                label="Sites en ligne"
                value={`${up} / ${checks.length}`}
                tone={up < checks.length ? "bad" : expiries[0] ? certificateTone(expiries[0]) : undefined}
                detail={expiries[0] ? `premier certificat à renouveler ${relative(expiries[0])}` : "sans HTTPS"}
                to="/server#sites"
              />
            );
          }}
        </Load>
        <Load resource={system} label="la machine">
          {(data) => (
            <Kpi
              label="Serveur"
              value={duration(data.uptimeSeconds)}
              detail={`version ${data.version}, sans redémarrage depuis le ${dateTime(data.startedAt)}`}
              to="/server"
            />
          )}
        </Load>
        <Load resource={logs} label="le journal du serveur">
          {(data) => {
            const { errors, warnings } = logsOfTheDay(data.perHour);
            return (
              <Kpi
                label="Erreurs du serveur (24 h)"
                value={number(errors)}
                detail={`${number(warnings)} avertissement${warnings > 1 ? "s" : ""}`}
                tone={errors > 0 ? "warn" : undefined}
                to="/server#logs"
              />
            );
          }}
        </Load>
        <Load resource={telemetry} label="ce que les apps envoient">
          {({ metrics }) => {
            const week = dayRange(7);
            const perDay = week.map((day) => sum(appErrors(metrics.filter((metric) => metric.day === day)).map((error) => error.count)));
            const today = perDay.at(-1) ?? 0;
            return (
              <Kpi
                label="Erreurs de l'app aujourd'hui"
                value={number(today)}
                detail={`${number(sum(perDay))} sur 7 jours, tous appareils`}
                tone={today > 0 ? "warn" : undefined}
                to="/users#app-errors"
                chart={<Sparkline values={perDay} label="Erreurs de l'app par jour sur 7 jours" />}
              />
            );
          }}
        </Load>
      </Grid>
    </Section>
  );
}

function sumPerDay(quotas: Quotas, days: string[]): number[] {
  const perApi = [...callsPerApi(quotas.days, days).values()];
  return days.map((_, index) => sum(perApi.map((values) => values[index])));
}
