import type { Realtime } from "../api/types";
import { Grid, Kpi, Load, Meter, Note, PageTitle, Section } from "../components/ui";
import { useApi } from "../data";
import { duration, number, relative } from "../format";
import { NetworkSections } from "./NetworkSections";
import styles from "./pages.module.css";

/** What the apps are served: the GTFS and its imports, real time, traffic, and the database */
export default function DataPage() {
  return (
    <>
      <PageTitle title="Données">Le GTFS et ses imports, le temps réel, l'info trafic et la base de données.</PageTitle>
      <RealtimeSection />
      <NetworkSections />
    </>
  );
}

function RealtimeSection() {
  const realtime = useApi<Realtime>("/api/admin/realtime");
  return (
    <Section title="Temps réel" id="realtime">
      <Load resource={realtime} label="le temps réel">
        {({ vehicles, pacing, elevatorsSnapshotAt }) => {
          const fresh = vehicles.snapshotAt !== null && vehicles.usable;
          return (
            <>
              <Grid>
                <Kpi
                  label="Lignes suivies"
                  value={number(pacing.watchedLines)}
                  detail={
                    pacing.watchedLines === 0
                      ? "personne ne regarde de véhicules"
                      : `${number(pacing.linesAlone)} demandée${pacing.linesAlone > 1 ? "s" : ""} seule${pacing.linesAlone > 1 ? "s" : ""}, les autres par le flux du réseau`
                  }
                />
                <Kpi
                  label="Flux du réseau"
                  value={!vehicles.enabled ? "Coupé" : fresh ? `${number(vehicles.lines)} lignes` : "En attente"}
                  tone={vehicles.enabled && vehicles.attemptedAt !== null && !fresh ? "warn" : undefined}
                  detail={
                    !vehicles.enabled
                      ? "désactivé dans la configuration"
                      : vehicles.snapshotAt
                        ? `relevé ${relative(vehicles.snapshotAt)}${pacing.networkSeconds > 0 ? `, toutes les ${duration(pacing.networkSeconds)}` : ""}`
                        : "lu seulement quand une ligne est suivie"
                  }
                />
                <Kpi
                  label="Ascenseurs"
                  value={elevatorsSnapshotAt ? relative(elevatorsSnapshotAt) : "Pas encore lus"}
                  detail="relus au plus chaque heure"
                />
              </Grid>
              <div className={styles.meters}>
                <Meter
                  label="Véhicules : appels du jour"
                  value={pacing.used}
                  max={pacing.limit}
                  text={`${number(pacing.used)} / ${number(pacing.limit)}`}
                  mark={pacing.earned}
                  markLabel={`Gagnés à cette heure : ${number(pacing.earned)}`}
                />
              </div>
              <Note>
                Le quota des véhicules (estimated-timetable) se gagne au fil de la journée : au-delà du trait, les lignes suivies sont
                rafraîchies moins souvent (5 min au plus) pour tenir jusqu'à minuit.
              </Note>
            </>
          );
        }}
      </Load>
    </Section>
  );
}
