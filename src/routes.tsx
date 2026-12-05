import { Navigate, type RouteObject } from "react-router-dom";

import Layout from "./components/Layout";
import ControlPage from "./pages/ControlPage";
import DataPage from "./pages/DataPage";
import NotFound from "./pages/NotFound";
import Overview from "./pages/Overview";
import PrimPage from "./pages/PrimPage";
import ServerPage from "./pages/ServerPage";
import UsersPage from "./pages/UsersPage";

/** Former pages, now sections of the grouped ones (bookmarks) */
const MOVED: Record<string, string> = {
  audience: "/users",
  accounts: "/users#accounts",
  usage: "/prim",
  api: "/prim#api",
  network: "/data",
  system: "/server",
  security: "/admin#security",
  actions: "/admin#actions",
};

/** The pages of a signed-in admin */
export const routes: RouteObject[] = [
  {
    element: <Layout />,
    children: [
      { index: true, element: <Overview /> },
      { path: "users", element: <UsersPage /> },
      { path: "prim", element: <PrimPage /> },
      { path: "data", element: <DataPage /> },
      { path: "server", element: <ServerPage /> },
      { path: "admin", element: <ControlPage /> },
      ...Object.entries(MOVED).map(([path, to]) => ({ path, element: <Navigate to={to} replace /> })),
      { path: "*", element: <NotFound /> },
    ],
  },
];
