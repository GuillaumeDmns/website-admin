import { useState } from "react";

import { post } from "../api/client";
import type { ActionResult, Alerts } from "../api/types";
import { Button, Load, Note, PageTitle, Section, StatusBadge } from "../components/ui";
import { useApi } from "../data";
import { ActionSections } from "./ActionSections";
import { SecuritySections } from "./SecuritySections";
import styles from "./pages.module.css";
import { AppControl, Limits } from "./SettingsEditor";

/** What an admin changes and runs: the apps' remote settings, limits, alerts on the phone, actions, and who gets in */
export default function ControlPage() {
  return (
    <>
      <PageTitle title="Réglages & accès">
        Piloter l'app et le serveur sans déploiement, lancer une action, recevoir les alertes, et qui peut entrer.
      </PageTitle>
      <AppControl />
      <Notifications />
      <ActionSections />
      <Limits />
      <SecuritySections />
    </>
  );
}

/** Alerts pushed to the phone (ntfy), and a test */
function Notifications() {
  const alerts = useApi<Alerts>("/api/admin/alerts");
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const summary = async () => {
    setBusy(true);
    try {
      const result = await post<{ text: string; pushed: boolean }>("/api/admin/actions/daily-summary");
      setMessage(
        result.pushed
          ? { ok: true, text: `Résumé envoyé : ${result.text}` }
          : { ok: false, text: "ntfy n'a pas pris le résumé : voir le journal du serveur." },
      );
    } catch (error) {
      setMessage({ ok: false, text: `Échec : ${error instanceof Error ? error.message : String(error)}` });
    } finally {
      setBusy(false);
    }
  };
  const test = async () => {
    setBusy(true);
    try {
      const result = await post<ActionResult>("/api/admin/actions/alerts-test");
      setMessage(
        result.count
          ? { ok: true, text: "Notification envoyée : elle doit arriver sur le téléphone." }
          : { ok: false, text: "ntfy n'a pas pris la notification : voir le journal du serveur." },
      );
    } catch (error) {
      setMessage({ ok: false, text: `Échec : ${error instanceof Error ? error.message : String(error)}` });
    } finally {
      setBusy(false);
    }
  };
  return (
    <Section title="Alertes sur le téléphone" id="notifications">
      <Load resource={alerts} label="les alertes">
        {(data) =>
          data.notifies ? (
            <>
              <p>
                <StatusBadge tone="ok">Envoyées par ntfy</StatusBadge>
              </p>
              <div className={styles.actionButtons}>
                <Button onClick={() => void test()} disabled={busy}>
                  Envoyer une notification de test
                </Button>
                <Button onClick={() => void summary()} disabled={busy}>
                  Envoyer le résumé d'hier maintenant
                </Button>
              </div>
              {message && (
                <p role="status">
                  <StatusBadge tone={message.ok ? "ok" : "bad"}>{message.text}</StatusBadge>
                </p>
              )}
            </>
          ) : (
            <p>
              <StatusBadge tone="warn">Pas de notification : application.alerts.ntfy-url n'est pas réglé sur le serveur</StatusBadge>
            </p>
          )
        }
      </Load>
      <Note>
        Une alerte part quand un problème est vu deux minutes de suite, puis une fois résolu ; les alertes du serveur sont vérifiées chaque
        minute, même sans page ouverte. Chaque matin à 8 h, un résumé discret de la veille arrive aussi : utilisateurs, appels PRIM, erreurs
        du serveur et de l'app, alertes.
      </Note>
    </Section>
  );
}
