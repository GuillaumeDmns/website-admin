import { useEffect } from "react";
import { NavLink, Outlet, ScrollRestoration, useLocation } from "react-router-dom";

import { useSession } from "../auth/sessionContext";
import { apiUrl, appVersion } from "../config";
import { useRefresh } from "../data";
import styles from "./Layout.module.css";

const navigation = [
  { to: "/", label: "Vue d'ensemble", end: true },
  { to: "/users", label: "Utilisateurs" },
  { to: "/prim", label: "PRIM & API" },
  { to: "/data", label: "Données" },
  { to: "/server", label: "Serveur" },
  { to: "/admin", label: "Réglages & accès" },
];

/** Scrolls to the section a link names (#logs) once the page has drawn it: sections appear as their data loads */
function useScrollToHash() {
  const { hash, key } = useLocation();
  useEffect(() => {
    if (!hash) return;
    let tries = 0;
    const timer = window.setInterval(() => {
      const target = document.getElementById(`${decodeURIComponent(hash.slice(1))}-title`) ?? document.getElementById(hash.slice(1));
      if (target || ++tries > 20) {
        window.clearInterval(timer);
        target?.scrollIntoView?.({ block: "start" });
      }
    }, 100);
    return () => window.clearInterval(timer);
  }, [hash, key]);
}

export default function Layout() {
  const { signOut } = useSession();
  const { auto, setAuto, refreshNow } = useRefresh();
  useScrollToHash();
  return (
    <div className={styles.shell}>
      <a className={styles.skip} href="#content">
        Aller au contenu
      </a>
      <header className={styles.header}>
        <NavLink to="/" className={styles.name}>
          Administration
        </NavLink>
        <div className={styles.tools}>
          <label className={styles.auto}>
            <input type="checkbox" checked={auto} onChange={(event) => setAuto(event.target.checked)} />
            Actualiser chaque minute
          </label>
          <button type="button" className={styles.tool} onClick={refreshNow}>
            Actualiser
          </button>
          <button type="button" className={styles.tool} onClick={() => void signOut()}>
            Se déconnecter
          </button>
        </div>
        <nav aria-label="Navigation principale" className={styles.navBar}>
          <ul className={styles.nav}>
            {navigation.map((item) => (
              <li key={item.to}>
                <NavLink to={item.to} end={item.end} className={({ isActive }) => (isActive ? styles.active : undefined)}>
                  {item.label}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
      </header>

      <main id="content" className={styles.main}>
        <Outlet />
      </main>

      <footer className={styles.footer}>
        <span>Statistiques anonymes : des comptes, jamais une personne.</span>
        <span>
          Administration {appVersion} · API : {new URL(apiUrl).host}
        </span>
      </footer>
      <ScrollRestoration />
    </div>
  );
}
