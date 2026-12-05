import { useState, type FormEvent, type ReactNode } from "react";

import { del, put } from "../api/client";
import type { Setting } from "../api/types";
import { Load, Note, Section, StatusBadge } from "../components/ui";
import { useApi, useRefresh } from "../data";
import { relative } from "../format";
import { SETTING_LABELS } from "../stats";
import styles from "./pages.module.css";

/** Platforms the apps send (X-App-Platform) */
const PLATFORMS = [
  { platform: "android", label: "Android" },
  { platform: "ios", label: "iOS" },
  { platform: "web", label: "Web" },
  { platform: "linux", label: "Linux" },
  { platform: "windows", label: "Windows" },
  { platform: "macos", label: "macOS" },
];

/** Features the app knows how to do without */
const SWITCHABLE = [{ feature: "vehicles", label: "Véhicules en temps réel", detail: "la carte d'une ligne ne montre plus ses véhicules" }];

const LANGUAGES = [
  { language: "fr", label: "Message en français" },
  { language: "en", label: "Message en anglais" },
];

const LIMITS: { key: string; label: string; detail: string; step?: number; percent?: boolean }[] = [
  {
    key: "quota.guest-share",
    label: "Part des invités dans chaque quota PRIM",
    detail: "au-delà, les invités reçoivent un refus et les comptes gardent le reste",
    percent: true,
  },
  { key: "budget.guest-journeys-per-day", label: "Itinéraires par appareil invité et par jour", detail: "les comptes en ont plus" },
  {
    key: "budget.guest-journeys-per-ip-per-day",
    label: "Itinéraires des invités par adresse IP et par jour",
    detail: "contre les appareils recréés",
  },
  { key: "budget.user-journeys-per-day", label: "Itinéraires par compte et par jour", detail: "" },
  { key: "budget.user-journeys-per-hour", label: "Itinéraires par compte et par heure", detail: "" },
  { key: "budget.guest-tokens-per-ip-per-hour", label: "Appareils invités créés par adresse IP et par heure", detail: "" },
  { key: "rate-limit.auth-per-minute", label: "Connexions par adresse IP et par minute", detail: "" },
  { key: "rate-limit.user-per-minute", label: "Requêtes par compte et par minute", detail: "" },
  { key: "rate-limit.anonymous-per-minute", label: "Requêtes par invité ou adresse IP et par minute", detail: "" },
];

type Message = { ok: boolean; text: string } | null;

/** Saves or resets one setting, with its message */
function useSetting(setting: Setting) {
  const { refreshNow } = useRefresh();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<Message>(null);
  const label = SETTING_LABELS[setting.key]?.label ?? setting.key;
  const send = async (call: () => Promise<unknown>, done: string) => {
    setBusy(true);
    setMessage(null);
    try {
      await call();
      setMessage({ ok: true, text: done });
      refreshNow();
    } catch (error) {
      setMessage({ ok: false, text: `Refusé : ${error instanceof Error ? error.message : String(error)}` });
    } finally {
      setBusy(false);
    }
  };
  return {
    busy,
    message,
    save: (value: unknown) => send(() => put(`/api/admin/settings/${setting.key}`, { value }), `Nouvelle valeur : ${label}.`),
    reset: () => send(() => del(`/api/admin/settings/${setting.key}`), `Valeur de la configuration rendue : ${label}.`),
  };
}

/** A setting's form: its fields, Save, and back to the configuration's value once changed */
function SettingForm({
  setting,
  title,
  detail,
  value,
  changed,
  children,
  compact = false,
}: {
  setting: Setting;
  title: string;
  detail?: ReactNode;
  /** The value the fields make, undefined while they don't make one */
  value: unknown;
  /** The fields differ from the setting's value */
  changed: boolean;
  children: ReactNode;
  /** On one row: for a single number */
  compact?: boolean;
}) {
  const { busy, message, save, reset } = useSetting(setting);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (value !== undefined) void save(value);
  };
  return (
    <form className={styles.setting} data-compact={compact || undefined} onSubmit={submit} aria-label={title}>
      {compact ? (
        <div>
          <h3>{title}</h3>
          <p className={styles.muted}>
            {detail}
            {setting.updatedAt && (
              <>
                {" "}
                <StatusBadge tone="warn">modifié {relative(setting.updatedAt)}</StatusBadge>
              </>
            )}
          </p>
        </div>
      ) : (
        <>
          <div className={styles.settingHead}>
            <h3>{title}</h3>
            {setting.updatedAt ? (
              <StatusBadge tone="warn">modifié {relative(setting.updatedAt)}</StatusBadge>
            ) : (
              <span className={styles.muted}>valeur de la configuration</span>
            )}
          </div>
          {detail && <p className={styles.muted}>{detail}</p>}
        </>
      )}
      <div className={styles.settingFields}>{children}</div>
      <div className={styles.actionButtons}>
        <button type="submit" className={styles.submit} disabled={busy || !changed || value === undefined}>
          Enregistrer
        </button>
        {setting.updatedAt && (
          <button type="button" className={styles.reset} disabled={busy} onClick={() => void reset()}>
            Revenir à la configuration
          </button>
        )}
      </div>
      {message && (
        <p role="status">
          <StatusBadge tone={message.ok ? "ok" : "bad"}>{message.text}</StatusBadge>
        </p>
      )}
    </form>
  );
}

const asMap = (value: unknown) => (value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, string>) : {});
const asList = (value: unknown) => (Array.isArray(value) ? (value as string[]) : []);
const sameJson = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
/** The keys sorted, so that two maps compare */
const sorted = (map: Record<string, string>) => Object.fromEntries(Object.entries(map).sort(([a], [b]) => a.localeCompare(b)));

/** The form's fields start from the setting, and again once the server's value changes */
function useDraft<T>(setting: Setting, from: (value: unknown) => T): [T, (draft: T) => void] {
  const key = JSON.stringify(setting.value);
  const [state, setState] = useState(() => ({ key, draft: from(setting.value) }));
  if (state.key !== key) {
    const next = { key, draft: from(setting.value) };
    setState(next);
    return [next.draft, (draft) => setState({ key, draft })];
  }
  return [state.draft, (draft) => setState({ key, draft })];
}

function MinVersions({ setting }: { setting: Setting }) {
  const [draft, setDraft] = useDraft(setting, (value) => ({ ...asMap(value) }));
  const value = sorted(Object.fromEntries(Object.entries(draft).filter(([, version]) => version.trim() !== "")));
  const valid = Object.values(value).every((version) => /^\d+\.\d+\.\d+$/.test(version.trim()));
  const known = new Set(PLATFORMS.map((entry) => entry.platform));
  const platforms = [
    ...PLATFORMS,
    ...Object.keys(draft)
      .filter((platform) => !known.has(platform))
      .map((platform) => ({ platform, label: platform })),
  ];
  return (
    <SettingForm
      setting={setting}
      title="Versions minimales"
      detail="Une app plus ancienne demande d'être mise à jour au lieu d'ouvrir ses pages. Vide : toutes les versions."
      value={valid ? Object.fromEntries(Object.entries(value).map(([platform, version]) => [platform, version.trim()])) : undefined}
      changed={!sameJson(value, sorted(asMap(setting.value)))}
    >
      {platforms.map(({ platform, label }) => (
        <label key={platform} className={styles.field}>
          <span>{label}</span>
          <input
            value={draft[platform] ?? ""}
            onChange={(event) => setDraft({ ...draft, [platform]: event.target.value })}
            placeholder="X.Y.Z"
            inputMode="decimal"
            pattern="\d+\.\d+\.\d+"
            size={10}
          />
        </label>
      ))}
    </SettingForm>
  );
}

function DisabledFeatures({ setting }: { setting: Setting }) {
  const [draft, setDraft] = useDraft(setting, asList);
  const known = new Set(SWITCHABLE.map((entry) => entry.feature));
  const features = [
    ...SWITCHABLE,
    ...draft.filter((feature) => !known.has(feature)).map((feature) => ({ feature, label: feature, detail: "inconnue de l'app" })),
  ];
  const toggle = (feature: string, off: boolean) => setDraft(off ? [...draft, feature] : draft.filter((entry) => entry !== feature));
  return (
    <SettingForm
      setting={setting}
      title="Fonctions coupées"
      detail="L'app ne les demande plus au serveur, par exemple pour garder un quota PRIM."
      value={[...draft].sort()}
      changed={!sameJson([...draft].sort(), [...asList(setting.value)].sort())}
    >
      {features.map(({ feature, label, detail }) => (
        <label key={feature} className={styles.check}>
          <input type="checkbox" checked={draft.includes(feature)} onChange={(event) => toggle(feature, event.target.checked)} />
          <span>
            Couper : {label} <span className={styles.muted}>({detail})</span>
          </span>
        </label>
      ))}
    </SettingForm>
  );
}

function Notice({ setting }: { setting: Setting }) {
  const [draft, setDraft] = useDraft(setting, (value) => ({ ...asMap(value) }));
  const value = sorted(
    Object.fromEntries(
      Object.entries(draft)
        .filter(([, text]) => text.trim() !== "")
        .map(([language, text]) => [language, text.trim()]),
    ),
  );
  return (
    <SettingForm
      setting={setting}
      title="Message dans l'app"
      detail="Montré à tous en haut de l'accueil, dans la langue de l'app (le français sinon). Vide : aucun message."
      value={Object.values(value).every((text) => text.length <= 300) ? value : undefined}
      changed={!sameJson(value, sorted(asMap(setting.value)))}
    >
      {LANGUAGES.map(({ language, label }) => (
        <label key={language} className={`${styles.field} ${styles.wide}`}>
          <span>{label}</span>
          <textarea
            value={draft[language] ?? ""}
            onChange={(event) => setDraft({ ...draft, [language]: event.target.value })}
            maxLength={300}
            rows={2}
          />
        </label>
      ))}
    </SettingForm>
  );
}

function Limit({ setting, limit }: { setting: Setting; limit: (typeof LIMITS)[number] }) {
  const factor = limit.percent ? 100 : 1;
  const toText = (value: unknown) => (typeof value === "number" ? String(Math.round(value * factor * 100) / 100) : "");
  const [draft, setDraft] = useDraft(setting, toText);
  const parsed = draft.trim() === "" ? NaN : Number(draft.replace(",", "."));
  const value = Number.isFinite(parsed) ? (limit.percent ? parsed / 100 : Math.round(parsed)) : undefined;
  const valid = value !== undefined && (limit.percent ? value >= 0 && value <= 0.5 : value >= 1 && value <= 100_000);
  return (
    <SettingForm
      setting={setting}
      title={limit.label}
      detail={`${limit.detail ? `${limit.detail[0].toUpperCase()}${limit.detail.slice(1)}. ` : ""}Configuration : ${toText(setting.defaultValue)}${limit.percent ? " %" : ""}.`}
      value={valid ? value : undefined}
      changed={valid && value !== setting.value}
      compact
    >
      <label className={styles.field}>
        <span className="sr-only">{limit.percent ? "Pourcentage (0 à 50)" : "Nombre"}</span>
        <span className={styles.unit}>
          <input value={draft} onChange={(event) => setDraft(event.target.value)} inputMode="decimal" size={7} />
          {limit.percent && " %"}
        </span>
      </label>
    </SettingForm>
  );
}

/** Steering the apps without publishing a version: minimum versions, features switched off, a message for everyone */
export function AppControl() {
  const settings = useApi<Setting[]>("/api/admin/settings");
  const find = (list: Setting[], key: string) => list.find((setting) => setting.key === key);
  return (
    <Section title="Pilotage de l'app" id="app-control">
      <Load resource={settings} label="les réglages">
        {(list) => {
          const minVersions = find(list, "apps.min-versions");
          const disabled = find(list, "apps.disabled-features");
          const notice = find(list, "apps.notice");
          return (
            <div className={styles.settings}>
              {notice && <Notice setting={notice} />}
              {disabled && <DisabledFeatures setting={disabled} />}
              {minVersions && <MinVersions setting={minVersions} />}
            </div>
          );
        }}
      </Load>
      <Note>
        Les apps relisent ces réglages à leur ouverture puis chaque heure : ils s'appliquent sans nouvelle version ni redémarrage du
        serveur.
      </Note>
    </Section>
  );
}

/** Quotas shares, budgets of journeys and rate limits, changed without a restart */
export function Limits() {
  const settings = useApi<Setting[]>("/api/admin/settings");
  return (
    <Section title="Limites" id="limits">
      <Load resource={settings} label="les réglages">
        {(list) => (
          <div className={styles.settings}>
            {LIMITS.map((limit) => {
              const setting = list.find((entry) => entry.key === limit.key);
              return setting ? <Limit key={limit.key} setting={setting} limit={limit} /> : null;
            })}
          </div>
        )}
      </Load>
      <Note>
        Gardées en base : elles survivent aux redémarrages. Changer un budget ou une limite de requêtes remet les compteurs en cours à zéro.
      </Note>
    </Section>
  );
}
