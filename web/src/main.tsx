import { lazy, StrictMode, Suspense, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { createBrowserRouter, RouterProvider } from "react-router";
import "@fontsource-variable/geist/wght.css";
import "./index.css";
import { AuthProvider } from "./lib/auth";
import { installTabThumbs } from "./lib/tabThumb";
import { startSpotlight } from "./lib/spotlight";
import { Layout } from "./components/Layout";
import { RequireAuth } from "./components/RequireAuth";
import { PageSkeleton } from "./components/Skeleton";
import { Home } from "./pages/Home";
import { NotFound } from "./pages/NotFound";
import { RouteError } from "./components/RouteError";
import { initMonitoring } from "./lib/monitoring";
import { registerServiceWorker } from "./lib/notifications";
import { initI18n, useLanguage } from "./lib/i18n";

initMonitoring();
registerServiceWorker();

// A deploy replaced the code this tab was opened with, and a page it hasn't
// loaded yet is gone: load the new version instead of showing an error.
// At most once a minute, so a real outage can't cause a reload loop.
window.addEventListener("vite:preloadError", (event) => {
  try {
    const last = Number(sessionStorage.getItem("reloaded-for-update") ?? 0);
    if (Date.now() - last < 60_000) return;
    sessionStorage.setItem("reloaded-for-update", String(Date.now()));
  } catch {
    return; // storage blocked: can't guard against loops, so don't reload
  }
  event.preventDefault();
  window.location.reload();
});

// Route-level code splitting: each page downloads only when visited.
const Login = lazy(() => import("./pages/Login").then((m) => ({ default: m.Login })));
const Account = lazy(() => import("./pages/Account").then((m) => ({ default: m.Account })));
const AuctionRoom = lazy(() => import("./pages/AuctionRoom").then((m) => ({ default: m.AuctionRoom })));
const MyActivity = lazy(() => import("./pages/MyActivity").then((m) => ({ default: m.MyActivity })));
const HostDashboard = lazy(() => import("./pages/host/HostDashboard").then((m) => ({ default: m.HostDashboard })));
const AuctionEditor = lazy(() => import("./pages/host/AuctionEditor").then((m) => ({ default: m.AuctionEditor })));
const NewAuction = lazy(() => import("./pages/host/NewAuction").then((m) => ({ default: m.NewAuction })));
const AdminDashboard = lazy(() => import("./pages/admin/AdminDashboard").then((m) => ({ default: m.AdminDashboard })));
const Privacy = lazy(() => import("./pages/Legal").then((m) => ({ default: m.Privacy })));
const HostProfile = lazy(() => import("./pages/HostProfile").then((m) => ({ default: m.HostProfile })));
const Support = lazy(() => import("./pages/Support").then((m) => ({ default: m.Support })));
const Guide = lazy(() => import("./pages/Guide").then((m) => ({ default: m.Guide })));
const Terms = lazy(() => import("./pages/Legal").then((m) => ({ default: m.Terms })));
const SeasonTable = lazy(() => import("./pages/SeasonTable").then((m) => ({ default: m.SeasonTable })));

const page = (el: ReactNode) => (
  <Suspense fallback={<PageSkeleton />}>{el}</Suspense>
);

const router = createBrowserRouter([
  {
    element: <Layout />,
    errorElement: <RouteError />,
    children: [
      { path: "/", element: <Home /> },
      { path: "/login", element: page(<Login />) },
      { path: "/a/:id", element: page(<AuctionRoom />) },
      { path: "/privacy", element: page(<Privacy />) },
      { path: "/terms", element: page(<Terms />) },
      { path: "/support", element: page(<Support />) },
      { path: "/guide", element: page(<Guide />) },
      { path: "/u/:username", element: page(<HostProfile />) },
      { path: "/league/:id/season", element: page(<SeasonTable />) },
      {
        element: <RequireAuth />,
        children: [
          { path: "/me", element: page(<MyActivity />) },
          { path: "/account", element: page(<Account />) },
          { path: "/host", element: page(<HostDashboard />) },
          { path: "/host/new", element: page(<NewAuction />) },
          { path: "/host/a/:id", element: page(<AuctionEditor />) },
          { path: "/admin", element: page(<AdminDashboard />) },
        ],
      },
      { path: "*", element: <NotFound /> },
    ],
  },
]);

/** Remounts the routed UI when the language changes, so every t() call re-runs. */
function Localized() {
  const lang = useLanguage();
  return <RouterProvider key={lang} router={router} />;
}

installTabThumbs();
startSpotlight();

// Once the first page is up and the browser is idle, fetch the pages people
// open next, so following a link doesn't wait for a download. Skipped when the
// user asked to save data.
const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
if (!connection?.saveData) {
  // One page per idle moment, so loading them never competes with a tap or a scroll.
  const queue = [
    () => import("./pages/AuctionRoom"),
    () => import("./pages/Login"),
    () => import("./pages/MyActivity"),
    () => import("./pages/host/HostDashboard"),
  ];
  const idle = (fn: () => void) => ("requestIdleCallback" in window ? requestIdleCallback(fn, { timeout: 5000 }) : setTimeout(fn, 1500));
  const next = () => {
    const load = queue.shift();
    if (load) void load().finally(() => idle(next));
  };
  idle(next);
}

void initI18n().then(() =>
  createRoot(document.getElementById("root")!).render(
    <StrictMode>
      <AuthProvider>
        <Localized />
      </AuthProvider>
    </StrictMode>,
  ),
);
