import { useState } from "react";

import { put } from "../api/client";
import type { Audience, Setting } from "../api/types";
import { LineChart } from "../components/charts";
import { Button, Load, Note, Section, StatusBadge, Table } from "../components/ui";
import { useApi } from "../data";
import { number, parisDate, percent, shortDay } from "../format";
import { compareVersions, dayRange, PLATFORM_LABELS, releasesOf, versionShares, type Release } from "../stats";
import styles from "./pages.module.css";

/** How a new version spreads, and the minimum version of a platform raised in one click */
export function VersionSections({ days }: { days: number }) {
  const audience = useApi<Audience>(`/api/admin/stats/audience?days=${days}`);
  const settings = useApi<Setting[]>("/api/admin/settings");
  const range = dayRange(days);
  const minVersions = (settings.data?.find((setting) => setting.key === "apps.min-versions")?.value ?? {}) as Record<string, string>;

  return (
    <Section title="Versions de l'app" id="versions">
      <Load resource={audience} label="les versions">
        {(data) => {
          const shares = versionShares(data.metrics, range);
          const releases = releasesOf(data.metrics, parisDate());
          return (
            <div className={styles.columns}>
              <div className={styles.block}>
                <h3>Adoption</h3>
                {shares.length === 0 ? (
                  <Note>Pas encore de version connue sur la période.</Note>
                ) : (
                  <LineChart
                    title="Part des appareils par version et par jour"
                    labels={range.map(shortDay)}
                    series={shares}
                    format={percent}
                  />
                )}
              </div>
              <div className={styles.block}>
                <h3>Par plateforme aujourd'hui</h3>
                {releases.length === 0 ? (
                  <Note>
                    Pas encore d'appareil aujourd'hui (seules les versions récentes de l'app disent leur plateforme et leur version
                    ensemble).
                  </Note>
                ) : (
                  <Releases releases={releases} minVersions={minVersions} onChange={settings.reload} />
                )}
              </div>
            </div>
          );
        }}
      </Load>
      <Note>
        Une version minimale fait demander la mise à jour aux apps plus anciennes de la plateforme, à leur ouverture et dans l'heure ; à
        relever quand la nouvelle version est arrivée sur la plupart des appareils.
      </Note>
    </Section>
  );
}

function Releases({ releases, minVersions, onChange }: { releases: Release[]; minVersions: Record<string, string>; onChange: () => void }) {
  const [confirming, setConfirming] = useState<Release | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const require = async (release: Release) => {
    setBusy(true);
    try {
      await put("/api/admin/settings/apps.min-versions", { value: { ...minVersions, [release.platform]: release.version } });
      setMessage({ ok: true, text: `Version minimale ${platformName(release.platform)} : ${release.version}.` });
      onChange();
    } catch (error) {
      setMessage({ ok: false, text: `Échec : ${error instanceof Error ? error.message : String(error)}` });
    } finally {
      setBusy(false);
      setConfirming(null);
    }
  };
  return (
    <>
      <Table caption="Appareils du jour par plateforme et version">
        <thead>
          <tr>
            <th scope="col">Plateforme</th>
            <th scope="col">Version</th>
            <th scope="col" data-numeric>
              Appareils
            </th>
            <th scope="col">Version minimale</th>
          </tr>
        </thead>
        <tbody>
          {releases.map((release) => {
            const minimum = minVersions[release.platform];
            const requirable = /^\d+\.\d+\.\d+$/.test(release.version) && (!minimum || compareVersions(minimum, release.version) < 0);
            return (
              <tr key={`${release.platform}/${release.version}`}>
                <td>{platformName(release.platform)}</td>
                <td>{release.version === "dev" ? "développement" : release.version}</td>
                <td data-numeric>{number(release.count)}</td>
                <td>
                  {minimum === release.version ? (
                    <span className={styles.muted}>exigée</span>
                  ) : requirable ? (
                    <button type="button" className={styles.linkButton} disabled={busy} onClick={() => setConfirming(release)}>
                      Exiger cette version
                    </button>
                  ) : null}
                </td>
              </tr>
            );
          })}
        </tbody>
      </Table>
      {confirming && (
        <div className={styles.confirm} role="alertdialog" aria-label="Exiger une version">
          <p>
            Exiger {confirming.version} sur {platformName(confirming.platform)} :{" "}
            {confirming.older === 0
              ? "aucun appareil d'aujourd'hui n'a une version plus ancienne."
              : `${number(confirming.older)} appareil${confirming.older > 1 ? "s" : ""} d'aujourd'hui sur ${number(confirming.total)} (${percent(
                  confirming.older / confirming.total,
                )}) devront se mettre à jour.`}
          </p>
          <div className={styles.actionButtons}>
            <Button kind="danger" onClick={() => void require(confirming)} disabled={busy}>
              Confirmer
            </Button>
            <Button onClick={() => setConfirming(null)}>Annuler</Button>
          </div>
        </div>
      )}
      {message && (
        <p role="status">
          <StatusBadge tone={message.ok ? "ok" : "bad"}>{message.text}</StatusBadge>
        </p>
      )}
    </>
  );
}

const platformName = (platform: string) => PLATFORM_LABELS[platform] ?? platform;
