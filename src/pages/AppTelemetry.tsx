import { useState } from "react";

import type { Telemetry } from "../api/types";
import { BarChart, HBars } from "../components/charts";
import { Load, Note, Section, StatusBadge, Table } from "../components/ui";
import { useApi } from "../data";
import { longDay, number, percent, shortDay } from "../format";
import {
  type AppError,
  appErrors,
  dayRange,
  errorVersions,
  newErrors,
  FEATURE_LABELS,
  sum,
  telemetryNames,
  telemetryPerDay,
  TIMING_BUCKETS,
  TIMING_LABELS,
} from "../stats";
import styles from "./pages.module.css";

/** Most features drawn per day; the others are in the totals */
const FEATURES_DRAWN = 6;

/** What the apps send of their own use: features, errors, timings (sums over every device, per day) */
export function AppTelemetry({ days }: { days: number }) {
  const telemetry = useApi<Telemetry>(`/api/admin/stats/telemetry?days=${days}`);
  const range = dayRange(days);

  return (
    <Load resource={telemetry} label="ce que les apps envoient">
      {({ metrics }) => {
        if (metrics.length === 0) {
          return (
            <Section title="L'app vue de l'intérieur" id="telemetry">
              <Note>
                Rien reçu sur la période : les versions de l'app qui envoient leurs compteurs (fonctions utilisées, erreurs, temps de
                chargement) ne sont pas encore en circulation.
              </Note>
            </Section>
          );
        }
        const features = telemetryNames(metrics, "feature:");
        const errors = appErrors(metrics);
        const timings = [...new Set(telemetryNames(metrics, "timing:").map((entry) => entry.name.split(":")[0]))];
        return (
          <>
            <Section title="Fonctions utilisées" id="features">
              <div className={styles.columns}>
                <div className={styles.block}>
                  <BarChart
                    title="Utilisations par jour et par fonction"
                    labels={range.map(shortDay)}
                    series={features.slice(0, FEATURES_DRAWN).map(({ name }) => ({
                      label: FEATURE_LABELS[name] ?? name,
                      values: telemetryPerDay(metrics, `feature:${name}`, range),
                    }))}
                  />
                </div>
                <div className={styles.block}>
                  <h3>Sur la période</h3>
                  <HBars rows={features.map(({ name, count }) => ({ key: name, label: FEATURE_LABELS[name] ?? name, value: count }))} />
                </div>
              </div>
              <Note>Additionnées sur tous les appareils : rien ne dit qui a utilisé quoi, ni où.</Note>
            </Section>

            <Section title="Erreurs de l'app" id="app-errors" aside={`${number(sum(errors.map((error) => error.count)))} sur la période`}>
              {errors.length === 0 ? <Note>Aucune erreur remontée sur la période.</Note> : <AppErrors errors={errors} />}
            </Section>

            {timings.length > 0 && (
              <Section title="Temps de chargement" id="timings">
                <div className={styles.columns}>
                  {timings.map((measure) => {
                    const counts = TIMING_BUCKETS.map(({ bucket }) => sum(telemetryPerDay(metrics, `timing:${measure}:${bucket}`, range)));
                    const total = sum(counts);
                    const fast = sum(counts.slice(0, 4));
                    return (
                      <div key={measure} className={styles.block}>
                        <h3>{TIMING_LABELS[measure] ?? measure}</h3>
                        <HBars rows={TIMING_BUCKETS.map(({ bucket, label }, index) => ({ key: bucket, label, value: counts[index] }))} />
                        <Note>
                          {number(total)} mesures, {total > 0 ? percent(fast / total) : "—"} en 1 s ou moins.
                        </Note>
                      </div>
                    );
                  })}
                </div>
              </Section>
            )}
          </>
        );
      }}
    </Load>
  );
}

/** "all", a version, or "new": the latest version's errors not seen before it */
type ErrorFilter = string;

function AppErrors({ errors }: { errors: AppError[] }) {
  const [filter, setFilter] = useState<ErrorFilter>("all");
  const versions = errorVersions(errors);
  const fresh = newErrors(errors);
  const shown = errors.filter((error) =>
    filter === "all" ? true : filter === "new" ? fresh.has(errorKey(error)) : error.version === filter,
  );
  return (
    <>
      <div className={styles.toolbar}>
        <label className={styles.field}>
          <span>Version</span>
          <select value={filter} onChange={(event) => setFilter(event.target.value)}>
            <option value="all">Toutes</option>
            {fresh.size > 0 && (
              <option value="new">
                Nouvelles avec la {versions[0]} ({fresh.size})
              </option>
            )}
            {versions.map((version) => (
              <option key={version} value={version}>
                {version}
              </option>
            ))}
          </select>
        </label>
      </div>
      {shown.length === 0 ? (
        <Note>Aucune erreur pour cette version sur la période.</Note>
      ) : (
        <Table caption="Erreurs remontées par les apps">
          <thead>
            <tr>
              <th scope="col">Erreur</th>
              <th scope="col">Endroit</th>
              <th scope="col">Version</th>
              <th scope="col" data-numeric>
                Fois
              </th>
              <th scope="col">Dernier jour</th>
            </tr>
          </thead>
          <tbody>
            {shown.slice(0, 30).map((error) => (
              <tr key={errorKey(error)}>
                <td>
                  <code>{error.kind}</code>
                  {fresh.has(errorKey(error)) && (
                    <>
                      {" "}
                      <StatusBadge tone="warn">nouvelle</StatusBadge>
                    </>
                  )}
                </td>
                <td>
                  <code>{error.where}</code>
                </td>
                <td>{error.version === "unknown" ? "—" : error.version}</td>
                <td data-numeric>{number(error.count)}</td>
                <td>{longDay(error.lastDay)}</td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
      {fresh.size > 0 && (
        <Note>
          « nouvelle » : vue avec la {versions[0]} et avec aucune version précédente sur la période ; le serveur alerte aussi, sur 90 jours.
        </Note>
      )}
    </>
  );
}

const errorKey = (error: AppError) => `${error.version}:${error.kind}@${error.where}`;
