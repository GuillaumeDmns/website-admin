import { act, fireEvent, render, screen, within, waitFor } from "@testing-library/react";
import { createMemoryRouter } from "react-router-dom";

import App from "./App";
import { signOut } from "./api/client";
import { SessionProvider } from "./auth/session";
import { routes } from "./routes";
import { fakeBackend, type FakeBackend } from "./test/fakeBackend";
import * as fixtures from "./test/fixtures";

/** The answers of a working backend */
function standardBackend(): FakeBackend {
  const backend = fakeBackend();
  backend.on("POST", "/api/token/refresh", { body: { jwt: fixtures.adminJwt(), refreshToken: "refresh-next" } });
  backend.on("POST", "/api/logout", { status: 204 });
  backend.on("GET", "/api/admin/status", { body: fixtures.status() });
  backend.on("GET", "/api/admin/stats/accounts", { body: fixtures.accounts() });
  backend.on("GET", "/api/admin/stats/favorites", { body: fixtures.favorites() });
  backend.on("GET", "/api/admin/stats/quotas", { body: fixtures.quotas() });
  backend.on("GET", "/api/admin/stats/system", { body: fixtures.system() });
  backend.on("GET", "/api/admin/stats/sites", { body: fixtures.sites() });
  backend.on("GET", "/api/admin/stats/network", { body: fixtures.network() });
  backend.on("GET", "/api/admin/traffic", { body: fixtures.adminTraffic() });
  backend.on("GET", "/api/admin/alerts", { body: fixtures.alerts() });
  backend.on("GET", "/api/admin/settings/history", { body: fixtures.settingsHistory() });
  backend.on("GET", "/api/admin/tasks", { body: fixtures.tasks() });
  backend.on("GET", "/api/admin/logs", { body: fixtures.logs() });
  backend.on("GET", "/api/admin/stats/availability", { body: fixtures.availability() });
  backend.on("GET", "/api/admin/realtime", { body: fixtures.realtime() });
  backend.on("GET", "/api/admin/settings", { body: fixtures.settings() });
  backend.on("GET", "/api/admin/stats/telemetry", { body: fixtures.telemetry() });
  backend.on("GET", "/api/gtfs/imports", { body: fixtures.imports() });
  backend.on("GET", "/api/admin/stats/audience", { body: fixtures.audience() });
  backend.on("GET", "/api/admin/stats/usage", { body: fixtures.apiUsage() });
  backend.on("GET", "/api/admin/stats/security", { body: fixtures.security() });
  backend.on("GET", "/api/v2/me/api-tokens", { body: fixtures.apiTokens() });
  backend.on("GET", "/api/v2/me/sessions", { body: { active: 3 } });
  return backend;
}

function renderApp(path = "/") {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(
    <SessionProvider>
      <App router={router} />
    </SessionProvider>,
  );
  return router;
}

/** Google's script, already there: the button's callback is kept to sign in */
function fakeGoogle() {
  // A browser's, which jsdom lacks: the page picks the button's theme with it
  window.matchMedia ??= ((query: string) => ({ matches: false, media: query })) as unknown as typeof window.matchMedia;
  const google = { callback: undefined as undefined | ((response: { credential: string }) => void) };
  window.google = {
    accounts: {
      id: {
        initialize: (options) => {
          google.callback = options.callback;
        },
        renderButton: () => {},
        prompt: () => {},
        disableAutoSelect: () => {},
      },
    },
  };
  return google;
}

/** Signs in through Google's button once the page has set it up: its callback comes after the page's first render */
async function signInWithGoogleButton(google: ReturnType<typeof fakeGoogle>) {
  await waitFor(() => expect(google.callback).toBeDefined());
  expect(screen.queryByText("La connexion Google ne se charge pas (bloqueur de contenu ?).")).toBeNull();
  await act(async () => google.callback?.({ credential: "google-id-token" }));
}

describe("App", () => {
  beforeEach(async () => {
    localStorage.clear();
    fakeBackend();
    await signOut();
  });

  afterEach(() => {
    delete window.google;
  });

  it("asks to sign in without a session", async () => {
    standardBackend();
    fakeGoogle();

    renderApp();

    expect(await screen.findByRole("heading", { name: "Administration" })).toBeTruthy();
    expect(screen.getByText(/Réservé aux administrateurs/)).toBeTruthy();
  });

  it("turns away a Google account that isn't an admin", async () => {
    const backend = standardBackend();
    backend.on("POST", "/api/auth/google", { body: { jwt: fixtures.userJwt(), refreshToken: "user-refresh" } });
    const google = fakeGoogle();
    renderApp();
    await screen.findByRole("heading", { name: "Administration" });

    await signInWithGoogleButton(google);

    expect(await screen.findByText("Ce compte Google n'est pas administrateur.")).toBeTruthy();
    expect(backend.requests.some((request) => request.method === "POST" && request.path === "/api/logout")).toBe(true);
    expect(localStorage.getItem("admin.refreshToken")).toBeNull();
  });

  it("signs an admin in with Google and shows the overview", async () => {
    const backend = standardBackend();
    backend.on("POST", "/api/auth/google", { body: { jwt: fixtures.adminJwt(), refreshToken: "admin-refresh" } });
    const google = fakeGoogle();
    renderApp();
    await screen.findByRole("heading", { name: "Administration" });

    await signInWithGoogleButton(google);

    expect(await screen.findByRole("heading", { name: "Vue d'ensemble" })).toBeTruthy();
    expect(localStorage.getItem("admin.refreshToken")).toBe("admin-refresh");
  });

  it("gives the server's alerts and the key figures", async () => {
    standardBackend();
    localStorage.setItem("admin.refreshToken", "stored");

    renderApp();

    const alerts = await screen.findByRole("region", { name: "À surveiller" });
    const navitia = await within(alerts).findByRole("link", { name: "Calculateur (Navitia) ne répond plus : 503" });
    expect(navitia.getAttribute("href")).toBe("/prim");
    expect(within(alerts).getByText("Jeton d'accès falsifié : 27 aujourd'hui")).toBeTruthy();
    expect(within(alerts).getByText(/Résolu : app.guillaumedamiens.com ne répond pas/)).toBeTruthy();
    expect(within(alerts).getByText("Envoyées sur le téléphone")).toBeTruthy();
    const kpis = screen.getByRole("region", { name: "Chiffres clés" });
    expect(await within(kpis).findByText("42")).toBeTruthy();
    // 4 accounts and 11 guest devices today; 23 + 5 visitors of the sites
    expect(await within(kpis).findByText("15")).toBeTruthy();
    expect(within(kpis).getByText("28")).toBeTruthy();
    expect(within(kpis).getByText("2 / 2")).toBeTruthy();
    // The server's errors of the day, and the disrupted lines (traffic as last fetched, at no PRIM cost)
    expect(await within(kpis).findByText("3 avertissements")).toBeTruthy();
    expect(within(kpis).getByText("dont 1 interrompue")).toBeTruthy();
    // The app's errors of the day, from what the apps send
    expect(await within(kpis).findByText("7 sur 7 jours, tous appareils")).toBeTruthy();
  });

  it("holds without any quota, task, log or telemetry yet (a server just started)", async () => {
    const backend = standardBackend();
    backend.on("GET", "/api/admin/status", { body: { ...fixtures.status(), quotas: [], features: [], prim: [] } });
    backend.on("GET", "/api/admin/tasks", { body: [] });
    backend.on("GET", "/api/admin/logs", { body: { since: new Date().toISOString(), perHour: [], entries: [] } });
    backend.on("GET", "/api/admin/stats/availability", { body: { hours: [] } });
    backend.on("GET", "/api/admin/stats/telemetry", { body: { metrics: [] } });
    backend.on("GET", "/api/admin/traffic", { body: { snapshotAt: null, lines: [] } });
    backend.on("GET", "/api/admin/alerts", { body: { ...fixtures.alerts(), alerts: [], history: [], notifies: false } });
    localStorage.setItem("admin.refreshToken", "stored");

    renderApp();
    const kpis = await screen.findByRole("region", { name: "Chiffres clés" });
    expect(await within(kpis).findByText("quota le plus entamé : 0 %")).toBeTruthy();
    expect(within(kpis).getByText("info trafic pas encore relevée")).toBeTruthy();
    expect(screen.getByText("Rien à signaler")).toBeTruthy();
    expect(screen.getByText("Pas envoyées sur le téléphone")).toBeTruthy();

    for (const [link, text] of [
      ["Utilisateurs", /Rien reçu sur la période/],
      ["Serveur", /Ni erreur ni avertissement/],
    ] as const) {
      fireEvent.click(screen.getByRole("link", { name: link }));
      expect(await screen.findByText(text)).toBeTruthy();
    }
    fireEvent.click(screen.getByRole("link", { name: "PRIM & API" }));
    expect(await screen.findByRole("heading", { name: "Disponibilité de PRIM" })).toBeTruthy();
    fireEvent.click(screen.getByRole("link", { name: "Données" }));
    expect(await screen.findByText(/Pas encore relevée/)).toBeTruthy();
  });

  it("never asks PRIM for the traffic", async () => {
    const backend = standardBackend();
    localStorage.setItem("admin.refreshToken", "stored");
    for (const path of ["/", "/users", "/prim", "/data", "/server", "/admin"]) {
      const { unmount } = render(
        <SessionProvider>
          <App router={createMemoryRouter(routes, { initialEntries: [path] })} />
        </SessionProvider>,
      );
      await screen.findByRole("heading", { level: 1 });
      unmount();
    }
    expect(backend.requests.some((request) => request.path.startsWith("/api/v2/traffic"))).toBe(false);
  });

  it("goes from page to page", async () => {
    standardBackend();
    localStorage.setItem("admin.refreshToken", "stored");
    renderApp();
    await screen.findByRole("heading", { name: "Vue d'ensemble" });

    fireEvent.click(screen.getByRole("link", { name: "Utilisateurs" }));
    expect(await screen.findByText("linkedin.com")).toBeTruthy();
    expect(screen.getByText("Visiteurs de guillaumedamiens.com")).toBeTruthy();
    expect(screen.getAllByText("Android").length).toBeGreaterThan(0);
    expect(screen.getByText("Android 16")).toBeTruthy();
    expect(screen.getByText("Téléphone")).toBeTruthy();
    expect(await screen.findByText("Châtelet")).toBeTruthy();
    const errors = await screen.findByRole("region", { name: "Erreurs de l'app" });
    expect(within(errors).getAllByText("SocketException")).toHaveLength(2);
    // Seen with 0.6.0 only: brought by the update
    const fresh = within(errors).getByText("RangeError").closest("tr") as HTMLElement;
    expect(within(fresh).getByText("nouvelle")).toBeTruthy();
    fireEvent.change(within(errors).getByLabelText("Version"), { target: { value: "new" } });
    expect(within(errors).queryByText("SocketException")).toBeNull();
    fireEvent.change(within(errors).getByLabelText("Version"), { target: { value: "0.5.0" } });
    expect(within(errors).getByText("api_client.dart:120")).toBeTruthy();
    expect(within(errors).queryByText("RangeError")).toBeNull();
    expect(screen.getByText("10 mesures, 90 % en 1 s ou moins.")).toBeTruthy();

    fireEvent.click(screen.getByRole("link", { name: "PRIM & API" }));
    expect(await screen.findByRole("heading", { name: "Appels PRIM par jour" })).toBeTruthy();
    expect((await screen.findAllByText("GET /api/v2/stops/{stopAreaId}/departures")).length).toBeGreaterThan(0);
    const slow = screen.getByRole("region", { name: "Routes les plus lentes" });
    expect(within(slow).getByText("GET /api/v2/stops/{stopAreaId}/departures")).toBeTruthy();
    const prim = screen.getByRole("region", { name: "Disponibilité de PRIM" });
    expect(await within(prim).findByText("Coupé", { exact: false })).toBeTruthy();
    // Navitia answered half of its calls in the last hour
    expect(await within(prim).findAllByText("50 %")).toHaveLength(2);
    // Response times per hour, one API at a time
    fireEvent.change(within(prim).getByLabelText("API"), { target: { value: "NAVITIA" } });
    expect(within(prim).getByRole("img", { name: /^Temps de réponse de Calculateur/ })).toBeTruthy();
    // Navitia runs out before midnight at the last hour's pace
    const quotas = screen.getByRole("region", { name: "Quotas du jour" });
    expect(await within(quotas).findByText(/4\s000 par heure\), épuisé vers/)).toBeTruthy();

    fireEvent.click(screen.getByRole("link", { name: "Données" }));
    expect(await screen.findByText("Trafic interrompu entre Nanterre et La Défense")).toBeTruthy();
    const realtime = screen.getByRole("region", { name: "Temps réel" });
    expect(await within(realtime).findByText("312 lignes")).toBeTruthy();
    expect(within(realtime).getByText("600 / 1 350")).toBeTruthy();

    fireEvent.click(screen.getByRole("link", { name: "Serveur" }));
    expect(await screen.findByText("0.6.0")).toBeTruthy();
    // No JVM details
    expect(screen.queryByText("Ramasse-miettes")).toBeNull();
    expect(screen.queryByText("Threads")).toBeNull();
    const sites = screen.getByRole("region", { name: "Sites" });
    expect(await within(sites).findAllByText("95 %")).not.toHaveLength(0);
    const tasks = screen.getByRole("region", { name: "Tâches de fond" });
    expect(await within(tasks).findByText("Journal des pages vues")).toBeTruthy();
    expect(within(tasks).getByText("Dernière en échec")).toBeTruthy();
    expect(within(tasks).getByText("Pas encore lancée")).toBeTruthy();
    const logs = screen.getByRole("region", { name: "Erreurs du serveur" });
    expect(await within(logs).findByText(/Page views unreadable: \/var\/log\/nginx\/access.log/)).toBeTruthy();
    expect(within(logs).getByText("PrimClient.call:140")).toBeTruthy();
    // This site's own release: none in the tests
    expect(screen.getByText(/Administration dev/)).toBeTruthy();

    fireEvent.click(screen.getByRole("link", { name: "Réglages & accès" }));
    expect(await screen.findByRole("heading", { name: "Pilotage de l'app" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Actions" })).toBeTruthy();
  });

  it("sends a former page to its new place", async () => {
    standardBackend();
    localStorage.setItem("admin.refreshToken", "stored");
    const router = renderApp("/system");

    expect(await screen.findByRole("heading", { name: "Serveur", level: 1 })).toBeTruthy();
    expect(router.state.location.pathname).toBe("/server");
  });

  it("changes a setting of the apps, and gives it back to the configuration", async () => {
    const backend = standardBackend();
    backend.on("PUT", "/api/admin/settings/apps.disabled-features", (body) => ({
      body: {
        key: "apps.disabled-features",
        value: (body as { value: unknown }).value,
        defaultValue: [],
        updatedAt: new Date().toISOString(),
      },
    }));
    backend.on("DELETE", "/api/admin/settings/apps.min-versions", {
      body: { key: "apps.min-versions", value: {}, defaultValue: {}, updatedAt: null },
    });
    localStorage.setItem("admin.refreshToken", "stored");
    renderApp("/admin");

    const features = await screen.findByRole("form", { name: "Fonctions coupées" });
    const save = within(features).getByRole("button", { name: "Enregistrer" }) as HTMLButtonElement;
    expect(save.disabled).toBe(true);
    fireEvent.click(within(features).getByRole("checkbox"));
    fireEvent.click(save);
    expect(await within(features).findByText("Nouvelle valeur : fonctions coupées.")).toBeTruthy();
    expect(backend.requests.find((request) => request.method === "PUT")?.body).toEqual({ value: ["vehicles"] });

    const versions = screen.getByRole("form", { name: "Versions minimales" });
    expect((within(versions).getByLabelText("Android") as HTMLInputElement).value).toBe("0.4.0");
    fireEvent.click(within(versions).getByRole("button", { name: "Revenir à la configuration" }));
    expect(await within(versions).findByText("Valeur de la configuration rendue : versions minimales.")).toBeTruthy();
    expect(
      backend.requests.some((request) => request.method === "DELETE" && request.path === "/api/admin/settings/apps.min-versions"),
    ).toBe(true);
  });

  it("refuses a version that isn't X.Y.Z before sending it", async () => {
    standardBackend();
    localStorage.setItem("admin.refreshToken", "stored");
    renderApp("/admin");

    const versions = await screen.findByRole("form", { name: "Versions minimales" });
    fireEvent.change(within(versions).getByLabelText("iOS"), { target: { value: "1.2" } });

    expect((within(versions).getByRole("button", { name: "Enregistrer" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("mutes an alert for a while, and pushes a muted one again", async () => {
    const backend = standardBackend();
    backend.on("POST", "/api/admin/actions/alert-mute", { body: fixtures.alerts() });
    backend.on("POST", "/api/admin/actions/alert-unmute", { body: fixtures.alerts() });
    localStorage.setItem("admin.refreshToken", "stored");
    renderApp();

    const alerts = await screen.findByRole("region", { name: "À surveiller" });
    // Muted until resolved: still listed
    expect(await within(alerts).findByText("en sourdine jusqu'à sa résolution")).toBeTruthy();
    const choices = within(alerts).getByLabelText("Mettre en sourdine : Calculateur (Navitia) ne répond plus : 503");
    fireEvent.click(within(choices).getByRole("button", { name: "1 jour" }));
    await waitFor(() =>
      expect(backend.requests.find((request) => request.path === "/api/admin/actions/alert-mute")?.body).toEqual({
        id: "prim-open:NAVITIA",
        hours: 24,
      }),
    );

    fireEvent.click(within(alerts).getByRole("button", { name: "Réactiver" }));
    await waitFor(() =>
      expect(backend.requests.find((request) => request.path === "/api/admin/actions/alert-unmute")?.body).toEqual({
        id: "security:JWT_REFUSED",
      }),
    );
  });

  it("sends a test notification", async () => {
    const backend = standardBackend();
    backend.on("POST", "/api/admin/actions/alerts-test", { body: { at: "2026-10-13T10:00:00Z", count: 1 } });
    localStorage.setItem("admin.refreshToken", "stored");
    renderApp("/admin");

    fireEvent.click(await screen.findByRole("button", { name: "Envoyer une notification de test" }));

    expect(await screen.findByText(/Notification envoyée/)).toBeTruthy();
  });

  it("shows what each change of a setting replaced", async () => {
    standardBackend();
    localStorage.setItem("admin.refreshToken", "stored");
    renderApp("/admin");

    const history = await screen.findByRole("region", { name: "Historique des réglages" });
    const row = (await within(history).findByText("versions minimales")).closest("tr") as HTMLElement;
    expect(within(row).getByText("android 0.9.0")).toBeTruthy();
    expect(within(row).getByText("android 0.14.0")).toBeTruthy();
    expect(within(history).getByText("configuration")).toBeTruthy();
  });

  it("raises a platform's minimum version once told how many devices it turns away", async () => {
    const backend = standardBackend();
    backend.on("PUT", "/api/admin/settings/apps.min-versions", { body: fixtures.settings()[0] });
    localStorage.setItem("admin.refreshToken", "stored");
    renderApp("/users");

    const versions = await screen.findByRole("region", { name: "Versions de l'app" });
    expect(await within(versions).findByRole("img", { name: /Part des appareils par version/ })).toBeTruthy();
    const android = (await within(versions).findAllByRole("row")).find(
      (row) => within(row).queryByText("Android") && within(row).queryByText("0.5.0"),
    ) as HTMLElement;
    // Android 0.4.0 is already required
    expect(within(versions).getByText("exigée")).toBeTruthy();
    fireEvent.click(within(android).getByRole("button", { name: "Exiger cette version" }));

    const confirm = within(versions).getByRole("alertdialog", { name: "Exiger une version" });
    expect(within(confirm).getByText(/2 appareils d'aujourd'hui sur 9 \(22,2\s%\) devront se mettre à jour/)).toBeTruthy();
    fireEvent.click(within(confirm).getByRole("button", { name: "Confirmer" }));
    await waitFor(() =>
      expect(backend.requests.find((request) => request.method === "PUT")?.body).toEqual({ value: { android: "0.5.0" } }),
    );
  });

  it("sends the summary of the day before now", async () => {
    const backend = standardBackend();
    backend.on("POST", "/api/admin/actions/daily-summary", { body: { text: "Utilisateurs : 42 comptes", pushed: true } });
    localStorage.setItem("admin.refreshToken", "stored");
    renderApp("/admin");

    fireEvent.click(await screen.findByRole("button", { name: "Envoyer le résumé d'hier maintenant" }));

    expect(await screen.findByText("Résumé envoyé : Utilisateurs : 42 comptes")).toBeTruthy();
  });

  it("clears the server's log once confirmed", async () => {
    const backend = standardBackend();
    backend.on("POST", "/api/admin/actions/logs-clear", { body: { at: "2026-10-13T10:00:00Z", count: 2 } });
    localStorage.setItem("admin.refreshToken", "stored");
    renderApp("/server");
    await screen.findByText("PrimClient.call:140");

    fireEvent.click(screen.getByRole("button", { name: "Effacer, une fois lu" }));
    expect(backend.requests.some((request) => request.path === "/api/admin/actions/logs-clear")).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: "Effacer le journal" }));

    expect(await screen.findByText("2 entrées effacées.")).toBeTruthy();
  });

  it("runs an action once confirmed", async () => {
    const backend = standardBackend();
    backend.on("POST", "/api/admin/actions/traffic", { body: { at: "2026-10-13T10:00:00Z", count: null } });
    localStorage.setItem("admin.refreshToken", "stored");
    renderApp("/admin");
    await screen.findByRole("heading", { name: "Actions" });

    fireEvent.click(screen.getByRole("button", { name: "Recharger l'info trafic" }));
    expect(backend.requests.some((request) => request.path === "/api/admin/actions/traffic")).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: "Confirmer" }));

    expect(await screen.findByText(/Info trafic relue à 12:00:00/)).toBeTruthy();
    expect(backend.requests.filter((request) => request.path === "/api/admin/actions/traffic")).toHaveLength(1);
  });

  it("reloads the rail traces once confirmed", async () => {
    const backend = standardBackend();
    backend.on("POST", "/api/admin/actions/rail-traces", { body: { at: "2026-10-13T10:00:00Z", count: 676 } });
    localStorage.setItem("admin.refreshToken", "stored");
    renderApp("/admin");
    await screen.findByRole("heading", { name: "Actions" });

    fireEvent.click(screen.getByRole("button", { name: "Recharger les tracés du réseau ferré" }));
    fireEvent.click(screen.getByRole("button", { name: "Confirmer" }));

    expect(await screen.findByText(/676 tronçons de tracés importés à 12:00:00/)).toBeTruthy();
    expect(backend.requests.filter((request) => request.path === "/api/admin/actions/rail-traces")).toHaveLength(1);
  });

  it("shows the server's journal of admin actions", async () => {
    standardBackend();
    localStorage.setItem("admin.refreshToken", "stored");
    renderApp("/admin");

    const journal = await screen.findByRole("region", { name: "Journal" });
    expect(await within(journal).findByText(/Reconstruire l'index de recherche : 2 515/)).toBeTruthy();
    expect(within(journal).getByText(/un import était déjà en cours/)).toBeTruthy();
  });

  it("shows what the backend refused and who can get in", async () => {
    standardBackend();
    localStorage.setItem("admin.refreshToken", "stored");
    renderApp("/admin");

    const refusals = await screen.findByRole("region", { name: "Refus" });
    expect(await within(refusals).findByText("Session réutilisée")).toBeTruthy();
    expect(within(refusals).getByText("31")).toBeTruthy();
    const access = screen.getByRole("region", { name: "Accès" });
    expect(within(access).getByText("64")).toBeTruthy();
    expect(await screen.findByText("Bruno")).toBeTruthy();
    expect(await screen.findByText(/3 sessions ouvertes/)).toBeTruthy();
  });

  it("creates an API token shown once, and revokes one", async () => {
    const backend = standardBackend();
    backend.on("POST", "/api/v2/me/api-tokens", (body) => ({
      status: 201,
      body: {
        apiToken: {
          id: 8,
          name: (body as { name: string }).name,
          createdAt: "2026-11-12T10:00:00Z",
          expiresAt: "2027-02-10T10:00:00Z",
          lastUsedAt: null,
        },
        token: "gdpat_secret-value",
      },
    }));
    backend.on("DELETE", "/api/v2/me/api-tokens/7", { status: 204 });
    localStorage.setItem("admin.refreshToken", "stored");
    renderApp("/admin");
    await screen.findByText("Bruno");

    fireEvent.change(screen.getByLabelText("Nom"), { target: { value: " Script " } });
    fireEvent.click(screen.getByRole("button", { name: "Créer un jeton" }));

    expect(await screen.findByText("gdpat_secret-value")).toBeTruthy();
    expect(backend.requests.find((request) => request.method === "POST" && request.path === "/api/v2/me/api-tokens")?.body).toEqual({
      name: "Script",
      validDays: 90,
    });
    fireEvent.click(screen.getByRole("button", { name: "Masquer" }));
    expect(screen.queryByText("gdpat_secret-value")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Révoquer" }));
    expect(backend.requests.some((request) => request.method === "DELETE")).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: "Révoquer « Bruno »" }));
    expect(await screen.findByText("Jeton « Bruno » révoqué.")).toBeTruthy();
    expect(backend.requests.filter((request) => request.method === "DELETE" && request.path === "/api/v2/me/api-tokens/7")).toHaveLength(1);
  });

  it("signs out everywhere once confirmed", async () => {
    const backend = standardBackend();
    backend.on("DELETE", "/api/v2/me/sessions", { body: { closed: 3 } });
    localStorage.setItem("admin.refreshToken", "stored");
    fakeGoogle();
    renderApp("/admin");
    await screen.findByText(/3 sessions ouvertes/);

    fireEvent.click(screen.getByRole("button", { name: "Se déconnecter partout" }));
    fireEvent.click(screen.getByRole("button", { name: "Fermer toutes mes sessions" }));

    expect(await screen.findByRole("heading", { name: "Administration" })).toBeTruthy();
    expect(backend.requests.some((request) => request.method === "DELETE" && request.path === "/api/v2/me/sessions")).toBe(true);
    expect(localStorage.getItem("admin.refreshToken")).toBeNull();
  });

  it("tells when a GTFS import already runs", async () => {
    const backend = standardBackend();
    backend.on("POST", "/api/gtfs", { status: 409 });
    localStorage.setItem("admin.refreshToken", "stored");
    renderApp("/admin");
    await screen.findByRole("heading", { name: "Actions" });

    fireEvent.click(screen.getByRole("button", { name: "Importer le GTFS" }));
    fireEvent.click(screen.getByRole("button", { name: "Confirmer" }));

    expect(await screen.findAllByText("Un import est déjà en cours.", { exact: false })).not.toHaveLength(0);
  });

  it("signs out", async () => {
    const backend = standardBackend();
    localStorage.setItem("admin.refreshToken", "stored");
    fakeGoogle();
    renderApp();
    await screen.findByRole("heading", { name: "Vue d'ensemble" });

    fireEvent.click(screen.getByRole("button", { name: "Se déconnecter" }));

    expect(await screen.findByRole("heading", { name: "Administration" })).toBeTruthy();
    expect(backend.requests.find((request) => request.path === "/api/logout")?.body).toEqual({ refreshToken: "refresh-next" });
  });
});
