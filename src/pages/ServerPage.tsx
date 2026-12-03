import { useState } from "react";

import { post } from "../api/client";
import type { ActionResult, Availability, LogEntry, Logs, Sites, SystemInfo, TaskState } from "../api/types";
import { BarChart, LineChart } from "../components/charts";
import { Period } from "../components/Period";
import { Button, Grid, Kpi, Load, Meter, Note, PageTitle, Section, StatusBadge, Table } from "../components/ui";
import { useApi, usePeriod, useRefresh } from "../data";
import { bytes, dateTime, duration, number, parisDate, relative, shortDay, time, twoDecimals, uptime } from "../format";
import {
  availabilityOf,
  availabilityPerDay,
  availabilityTone,
  certificateTone,
  dayRange,
  GTFS_MIN_FREE_DISK,
  logsPerHour,
  parisDayOf,
  siteName,
  siteTone,
  TASKS,
} from "../stats";
import styles from "./pages.module.css";

const DAY = 86_400_000;

/** The VPS and the server on it, the public pages and their history, the background tasks and what the server logged */
export default function ServerPage() {
  const [days, setDays] = usePeriod(7);
  return (
    <>
      <PageTitle title="Serveur">La machine, les sites vus de l'extérieur, les tâches de fond et les erreurs du serveur.</PageTitle>
      <Machine />
      <SitesSection days={days} setDays={setDays} />
      <Tasks />
      <LogsSection />
    </>
  );
}

function Machine() {
  const system = useApi<SystemInfo>("/api/admin/stats/system");
  return (
    <Section title="Machine" id="machine">
      <Load resource={system} label="la machine">
        {(data) => {
          const load = data.loadAverage !== null ? data.loadAverage / data.processors : null;
          return (
            <>
              <Grid>
                <Kpi label="En marche depuis" value={duration(data.uptimeSeconds)} detail={`démarré le ${dateTime(data.startedAt)}`} />
                <Kpi
                  label="Version du serveur"
                  value={data.version}
                  detail={
                    data.builtAt
                      ? `construite le ${shortDay(parisDate(Date.parse(data.builtAt)))} à ${time(data.builtAt).slice(0, 5)}`
                      : "sans date de construction"
                  }
                />
                <Kpi label="Java" value={data.java.split("+")[0]} detail={`Spring Boot ${data.springBoot}`} />
              </Grid>
              <div className={styles.meters}>
                {data.systemCpu !== null && <Meter label="Processeur" value={data.systemCpu} max={1} />}
                {load !== null && <Meter label="Charge par processeur" value={load} max={1} text={twoDecimals(load)} />}
                {data.memoryTotal !== null && data.memoryFree !== null && (
                  <Meter
                    label="Mémoire"
                    value={data.memoryTotal - data.memoryFree}
                    max={data.memoryTotal}
                    text={`${bytes(data.memoryTotal - data.memoryFree)} / ${bytes(data.memoryTotal)}`}
                  />
                )}
                <Meter
                  label="Mémoire du serveur (JVM)"
                  value={data.heapUsed}
                  max={data.heapMax}
                  text={`${bytes(data.heapUsed)} / ${bytes(data.heapMax)}`}
                />
                <Meter
                  label="Disque"
                  value={data.diskTotal - data.diskFree}
                  max={data.diskTotal}
                  tone={data.diskFree < GTFS_MIN_FREE_DISK ? "bad" : undefined}
                  text={`${bytes(data.diskFree)} libres sur ${bytes(data.diskTotal)}`}
                  mark={data.diskTotal - GTFS_MIN_FREE_DISK}
                  markLabel="Au-delà, l'import GTFS est refusé (6 Go libres)"
                />
              </div>
              <Note>Le trait du disque marque la place que demande un import GTFS.</Note>
            </>
          );
        }}
      </Load>
    </Section>
  );
}

function SitesSection({ days, setDays }: { days: number; setDays: (days: number) => void }) {
  const sites = useApi<Sites>("/api/admin/stats/sites");
  const availability = useApi<Availability>(`/api/admin/stats/availability?days=${Math.min(days, 90)}`);
  const hours = availability.data?.hours ?? [];
  // From the first day checked: a day without any check after it is a day the server was down
  const first = hours.reduce<string | null>((min, hour) => (min === null || hour.hour < min ? hour.hour : min), null);
  const range = dayRange(Math.min(days, 90)).filter((day) => first !== null && day >= parisDayOf(first));
  return (
    <Section title="Sites" id="sites" aside={<Period days={days} onChange={setDays} options={[7, 30, 90]} />}>
      <Load resource={sites} label="les sites">
        {(data) => {
          return (
            <>
              <Table caption="Pages publiques">
                <thead>
                  <tr>
                    <th scope="col">Page</th>
                    <th scope="col">Maintenant</th>
                    <th scope="col" data-numeric>
                      24 h
                    </th>
                    <th scope="col" data-numeric>
                      {days} j
                    </th>
                    <th scope="col" data-numeric>
                      Temps moyen
                    </th>
                    <th scope="col">Certificat</th>
                  </tr>
                </thead>
                <tbody>
                  {data.sites.map((site) => {
                    const day = availabilityOf(hours, `site:${site.url}`, DAY);
                    const period = availabilityOf(hours, `site:${site.url}`);
                    return (
                      <tr key={site.url}>
                        <td>
                          <a href={site.url}>{siteName(site.url)}</a>
                        </td>
                        <td>
                          <StatusBadge tone={site.status === null ? "bad" : siteTone({ ...site, certificateExpiry: null })}>
                            {site.status ?? "Pas de réponse"}
                            {site.millis !== null ? ` en ${number(site.millis)} ms` : ""}
                          </StatusBadge>
                          {site.error && <div className={styles.error}>{site.error}</div>}
                        </td>
                        <td data-numeric>{day.ratio === null ? "—" : <AvailabilityText ratio={day.ratio} />}</td>
                        <td data-numeric>{period.ratio === null ? "—" : <AvailabilityText ratio={period.ratio} />}</td>
                        <td data-numeric>{period.averageMillis === null ? "—" : `${number(period.averageMillis)} ms`}</td>
                        <td>
                          {site.certificateExpiry ? (
                            <StatusBadge tone={certificateTone(site.certificateExpiry)}>
                              expire {relative(site.certificateExpiry)}
                            </StatusBadge>
                          ) : (
                            "—"
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </Table>
              {range.length > 1 && (
                <LineChart
                  title="Disponibilité par jour"
                  labels={range.map(shortDay)}
                  format={(value) => uptime(value)}
                  series={data.sites.map((site) => ({
                    label: siteName(site.url),
                    values: availabilityPerDay(hours, `site:${site.url}`, range).map((ratio) => ratio ?? 0),
                  }))}
                />
              )}
            </>
          );
        }}
      </Load>
      <Note>
        Vérifiés depuis le serveur chaque minute, même sans page ouverte (redirections non suivies) ; historique gardé 90 jours. certbot
        renouvelle les certificats 30 jours avant leur fin.
      </Note>
    </Section>
  );
}

export function AvailabilityText({ ratio }: { ratio: number }) {
  const tone = availabilityTone(ratio);
  return tone === "ok" ? <>{uptime(ratio)}</> : <StatusBadge tone={tone}>{uptime(ratio)}</StatusBadge>;
}

function taskTone(task: TaskState) {
  if (task.lastFailure && (!task.lastSuccess || task.lastFailure > task.lastSuccess)) return "bad";
  return task.failures > 0 ? "warn" : "ok";
}

function Tasks() {
  const tasks = useApi<TaskState[]>("/api/admin/tasks");
  return (
    <Section title="Tâches de fond" id="tasks">
      <Load resource={tasks} label="les tâches">
        {(list) => (
          <Table caption="Tâches planifiées du serveur">
            <thead>
              <tr>
                <th scope="col">Tâche</th>
                <th scope="col">État</th>
                <th scope="col">Dernière fois</th>
                <th scope="col" data-numeric>
                  Durée
                </th>
                <th scope="col" data-numeric>
                  Fois
                </th>
              </tr>
            </thead>
            <tbody>
              {list.map((task) => {
                const known = TASKS[task.task];
                const tone = taskTone(task);
                return (
                  <tr key={task.task}>
                    <td>
                      {known?.label ?? task.task}
                      {known && (
                        <>
                          <br />
                          <span className={styles.muted}>{known.schedule}</span>
                        </>
                      )}
                    </td>
                    <td>
                      {task.running ? (
                        <StatusBadge tone="warn">En cours</StatusBadge>
                      ) : task.runs === 0 ? (
                        <span className={styles.muted}>Pas encore lancée</span>
                      ) : (
                        <StatusBadge tone={tone}>
                          {tone === "bad"
                            ? "Dernière en échec"
                            : tone === "warn"
                              ? `${number(task.failures)} échec${task.failures > 1 ? "s" : ""}`
                              : "Réussie"}
                        </StatusBadge>
                      )}
                      {task.lastError && tone !== "ok" && (
                        <div className={styles.error}>
                          {task.lastError} ({relative(task.lastFailure)})
                        </div>
                      )}
                    </td>
                    <td>{task.lastStart ? relative(task.lastStart) : "—"}</td>
                    <td data-numeric>{task.lastMillis === null ? "—" : millis(task.lastMillis)}</td>
                    <td data-numeric>{number(task.runs)}</td>
                  </tr>
                );
              })}
            </tbody>
          </Table>
        )}
      </Load>
      <Note>Depuis le démarrage du serveur. Une tâche qui échoue deux fois de suite déclenche une alerte.</Note>
    </Section>
  );
}

function millis(value: number): string {
  return value < 1_000 ? `${number(value)} ms` : duration(value / 1_000);
}

const LEVELS: Record<LogEntry["level"], { label: string; tone: "warn" | "bad" }> = {
  WARN: { label: "Avertissement", tone: "warn" },
  ERROR: { label: "Erreur", tone: "bad" },
};

function LogsSection() {
  const logs = useApi<Logs>("/api/admin/logs");
  const { refreshNow } = useRefresh();
  const [confirming, setConfirming] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const clear = async () => {
    setConfirming(false);
    try {
      const result = await post<ActionResult>("/api/admin/actions/logs-clear");
      setMessage(`${number(result.count ?? 0)} entrée${(result.count ?? 0) > 1 ? "s" : ""} effacée${(result.count ?? 0) > 1 ? "s" : ""}.`);
    } catch (error) {
      setMessage(`Échec : ${error instanceof Error ? error.message : String(error)}`);
    }
    logs.reload();
    refreshNow();
  };
  return (
    <Section
      title="Erreurs du serveur"
      id="logs"
      aside={logs.data ? `Depuis ${relative(logs.data.since).replace("il y a ", "")}` : undefined}
    >
      <Load resource={logs} label="le journal du serveur">
        {(data) => {
          const hours = logsPerHour(data.perHour);
          return data.entries.length === 0 ? (
            <Note>Ni erreur ni avertissement depuis {relative(data.since).replace("il y a ", "")}.</Note>
          ) : (
            <>
              <BarChart
                title="Erreurs et avertissements par heure (48 h)"
                labels={hours.map((hour) => time(hour.hour).slice(0, 5))}
                series={[
                  { label: "Erreurs", values: hours.map((hour) => hour.errors) },
                  { label: "Avertissements", values: hours.map((hour) => hour.warnings) },
                ]}
                height={120}
              />
              <Table caption="Erreurs et avertissements, regroupés">
                <thead>
                  <tr>
                    <th scope="col">Message</th>
                    <th scope="col" data-numeric>
                      Fois
                    </th>
                    <th scope="col">Dernière</th>
                  </tr>
                </thead>
                <tbody>
                  {data.entries.map((entry) => (
                    <tr key={`${entry.level}|${entry.logger}|${entry.pattern}|${entry.exception}|${entry.where}`}>
                      <td>
                        <StatusBadge tone={LEVELS[entry.level].tone}>{LEVELS[entry.level].label}</StatusBadge> {entry.message}
                        <div className={styles.muted}>
                          {entry.exception && <code>{entry.exception}</code>}
                          {entry.exception && " · "}
                          <code>{entry.where ?? entry.logger.split(".").at(-1)}</code>
                        </div>
                      </td>
                      <td data-numeric>{number(entry.count)}</td>
                      <td>{relative(entry.last)}</td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            </>
          );
        }}
      </Load>
      <div className={styles.actionButtons}>
        {confirming ? (
          <>
            <Button kind="danger" onClick={() => void clear()}>
              Effacer le journal
            </Button>
            <Button onClick={() => setConfirming(false)}>Annuler</Button>
          </>
        ) : (
          <Button onClick={() => setConfirming(true)} disabled={!logs.data || logs.data.entries.length === 0}>
            Effacer, une fois lu
          </Button>
        )}
      </div>
      {message && <p role="status">{message}</p>}
      <Note>
        Regroupés par message et par endroit du code, 200 au plus, en mémoire : un redémarrage les efface. Le détail est dans les journaux
        du serveur (journalctl).
      </Note>
    </Section>
  );
}
