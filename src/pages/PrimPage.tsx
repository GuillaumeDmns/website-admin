import { useState } from "react";

import type { Availability, AvailabilityHour, PrimApi, Status } from "../api/types";
import { LineChart } from "../components/charts";
import { Period } from "../components/Period";
import { Load, Note, PageTitle, Section, StatusBadge, Table } from "../components/ui";
import { useApi, usePeriod } from "../data";
import { dateTime, number, relative, time } from "../format";
import { API_LABELS, availabilityOf, responseTimesPerHour } from "../stats";
import { ApiSections } from "./ApiSections";
import styles from "./pages.module.css";
import { AvailabilityText } from "./ServerPage";
import { QuotaSections } from "./QuotaSections";

const CIRCUIT_LABELS = { CLOSED: "Répond", OPEN: "Coupé", TRIAL: "Nouvel essai" } as const;

const DAY = 86_400_000;

/** PRIM (IDFM's APIs): today's quotas, whether it answers, calls per day; and how the server's own API is used */
export default function PrimPage() {
  const [days, setDays] = usePeriod(30);
  return (
    <>
      <PageTitle title="PRIM & API">
        Les appels à PRIM (quotas, disponibilité, coût de chaque fonction de l'app) et l'API du serveur que les apps appellent.
      </PageTitle>
      <div className={styles.toolbar}>
        <Period days={days} onChange={setDays} options={[2, 7, 30, 90, 365]} />
      </div>
      <QuotaSections days={days} />
      <PrimHealth />
      <ApiSections days={days} />
    </>
  );
}

/** Each PRIM API's mean and longest response time per hour over 48 h, one API at a time */
function ResponseTimes({ hours, apis }: { hours: AvailabilityHour[]; apis: PrimApi[] }) {
  const [api, setApi] = useState<PrimApi | null>(null);
  const shown = api ?? apis[0];
  if (!shown) return null;
  const perHour = responseTimesPerHour(hours, `prim:${shown}`);
  return (
    <div className={styles.block}>
      <h3>Temps de réponse sur 48 h</h3>
      <div className={styles.toolbar}>
        <label className={styles.field}>
          <span>API</span>
          <select value={shown} onChange={(event) => setApi(event.target.value as PrimApi)}>
            {apis.map((entry) => (
              <option key={entry} value={entry}>
                {API_LABELS[entry]}
              </option>
            ))}
          </select>
        </label>
      </div>
      <LineChart
        title={`Temps de réponse de ${API_LABELS[shown]} par heure, en millisecondes`}
        labels={perHour.map((hour) => time(hour.hour).slice(0, 5))}
        series={[
          { label: "Moyen", values: perHour.map((hour) => hour.average ?? 0) },
          { label: "Le plus long", values: perHour.map((hour) => hour.max ?? 0) },
        ]}
        format={(value) => `${number(value)} ms`}
      />
      <Note>Mesuré sur chaque appel du serveur ; 0 : aucun appel cette heure-là.</Note>
    </div>
  );
}

function PrimHealth() {
  const status = useApi<Status>("/api/admin/status");
  const availability = useApi<Availability>("/api/admin/stats/availability?days=7");
  return (
    <Section title="Disponibilité de PRIM" id="prim">
      <Load resource={status} label="l'état de PRIM">
        {(data) => {
          const hours = availability.data?.hours ?? [];
          return (
            <Table caption="API PRIM : disjoncteurs et réponses">
              <thead>
                <tr>
                  <th scope="col">API</th>
                  <th scope="col">État</th>
                  <th scope="col" data-numeric>
                    Réponses 24 h
                  </th>
                  <th scope="col" data-numeric>
                    7 j
                  </th>
                  <th scope="col" data-numeric>
                    Temps moyen (max)
                  </th>
                  <th scope="col">Dernier échec</th>
                </tr>
              </thead>
              <tbody>
                {data.prim.map((circuit) => {
                  const day = availabilityOf(hours, `prim:${circuit.api}`, DAY);
                  const week = availabilityOf(hours, `prim:${circuit.api}`);
                  return (
                    <tr key={circuit.api}>
                      <td>{API_LABELS[circuit.api]}</td>
                      <td>
                        <StatusBadge tone={circuit.state === "CLOSED" ? "ok" : circuit.state === "OPEN" ? "bad" : "warn"}>
                          {CIRCUIT_LABELS[circuit.state]}
                          {circuit.state === "OPEN" && circuit.openUntil ? ` jusqu'à ${dateTime(circuit.openUntil)}` : ""}
                        </StatusBadge>
                      </td>
                      <td data-numeric>{day.ratio === null ? "—" : <AvailabilityText ratio={day.ratio} />}</td>
                      <td data-numeric>{week.ratio === null ? "—" : <AvailabilityText ratio={week.ratio} />}</td>
                      <td data-numeric>
                        {week.averageMillis === null ? "—" : `${number(week.averageMillis)} ms (${number(week.maxMillis)})`}
                      </td>
                      <td>
                        {circuit.lastFailureAt ? (
                          <>
                            {relative(circuit.lastFailureAt)}
                            {circuit.lastError && <div className={styles.error}>{circuit.lastError}</div>}
                          </>
                        ) : (
                          "—"
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </Table>
          );
        }}
      </Load>
      <ResponseTimes hours={availability.data?.hours ?? []} apis={status.data?.prim.map((circuit) => circuit.api) ?? []} />
      <Note>
        Part des appels qui ont reçu une réponse, sans en faire de plus pour vérifier. Après 5 échecs de suite, une API n'est plus appelée
        pendant 30 s (5 min après un refus de quota), puis un appel réessaie ; « Rétablir les appels à PRIM » (Réglages) les rouvre tout de
        suite.
      </Note>
    </Section>
  );
}
