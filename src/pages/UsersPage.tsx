import { Period } from "../components/Period";
import { PageTitle } from "../components/ui";
import { usePeriod } from "../data";
import { AccountsSections } from "./AccountsSections";
import { AppTelemetry } from "./AppTelemetry";
import { AudienceSections } from "./AudienceSections";
import { VersionSections } from "./VersionSections";
import styles from "./pages.module.css";

/** Who uses the app and the sites, the accounts and their favorites, and what the app reports of its own use: counts only */
export default function UsersPage() {
  const [days, setDays] = usePeriod(30);
  return (
    <>
      <PageTitle title="Utilisateurs">
        Combien utilisent l'app et les sites, sur quels appareils, les comptes et leurs favoris, et ce que l'app fait : des comptes, jamais
        une personne.
      </PageTitle>
      <div className={styles.toolbar}>
        <Period days={days} onChange={setDays} />
      </div>
      <AudienceSections days={days} />
      <VersionSections days={days} />
      <AppTelemetry days={days} />
      <AccountsSections days={days} />
    </>
  );
}
