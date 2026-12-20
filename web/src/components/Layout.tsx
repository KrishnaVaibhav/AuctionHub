import { useEffect, useState } from "react";
import { Link, NavLink, Outlet, ScrollRestoration, useLocation } from "react-router";
import { DotsThreeCircleIcon, GavelIcon, QuestionIcon, HandCoinsIcon, SignInIcon, StorefrontIcon, UserCircleIcon, WifiSlashIcon, XIcon } from "@phosphor-icons/react";
import type { Icon } from "@phosphor-icons/react";
import { useAuth } from "../lib/auth";
import { supabase, supabaseConfigured } from "../lib/supabase";
import { Avatar } from "./Avatar";
import { ThemeSegmented, ThemeToggle } from "./ThemeToggle";
import { useIsAdmin } from "../lib/admin";
import { NotificationBell } from "./NotificationBell";
import { useNotifications } from "../lib/notifications";
import { useOnline } from "../lib/useOnline";
import { LanguagePicker } from "./LanguagePicker";
import { t } from "../lib/i18n";

export function Layout() {
  const { session, profile, signOut } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const { isAdmin } = useIsAdmin();
  const location = useLocation();
  // One live notification feed for both bells (phone and desktop headers).
  const notes = useNotifications(session?.user.id ?? null);
  const online = useOnline();

  useEffect(() => setMenuOpen(false), [location.pathname]);

  // Claim a pending invite once signed in (the server ignores it for older accounts).
  useEffect(() => {
    const ref = localStorage.getItem("ref");
    if (!session || !ref) return;
    localStorage.removeItem("ref");
    void supabase.rpc("claim_referral", { p_username: ref });
  }, [session]);

  // Phone tab bar: top-level places only. Hidden where a page brings its own bottom bar.
  const tabs: { to: string; label: string; icon: Icon; end?: boolean }[] = [
    { to: "/", label: t("Auctions"), icon: GavelIcon, end: true },
    ...(session
      ? [
          { to: "/me", label: t("My bids"), icon: HandCoinsIcon },
          { to: "/host", label: t("Host"), icon: StorefrontIcon },
          { to: "/account", label: t("Account"), icon: UserCircleIcon },
        ]
      : [{ to: "/login", label: t("Sign in"), icon: SignInIcon }]),
  ];
  const showTabBar = !/^\/(a|host\/a)\//.test(location.pathname);

  const links = [
    { to: "/", label: t("Auctions"), end: true },
    ...(session
      ? [
          { to: "/me", label: t("My bids") },
          { to: "/host", label: t("Host") },
          ...(isAdmin ? [{ to: "/admin", label: t("Admin") }] : []),
        ]
      : []),
  ];

  const navClass = ({ isActive }: { isActive: boolean }) =>
    `rounded-full px-3.5 py-2 text-sm font-medium transition duration-300 ${
      isActive
        ? "bg-brand-400 text-ink"
        : "text-stone-600 hover:bg-white/[0.06] hover:text-stone-900"
    }`;

  return (
    <div className="flex min-h-dvh flex-col">
      {/* New pages open at the top; Back returns to where you were. */}
      <ScrollRestoration />
      <a
        href="#main"
        className="sr-only z-50 rounded-full bg-ink px-4 py-2 text-sm font-semibold text-snow focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        {t("Skip to content")}
      </a>
      {/* Floating navigation: a raised paper bar; content scrolls underneath it. */}
      <header className="site-header sticky top-0 z-30 px-3 sm:px-6" style={{ paddingTop: "max(0.75rem, env(safe-area-inset-top))" }}>
        <div className="ink-scope mx-auto flex h-14 max-w-page items-center gap-2 rounded-full pr-2 pl-3 shadow-[0_24px_48px_-24px_rgb(0_0_0/0.7)] ring-1 ring-white/10 sm:pl-4">
          <Link viewTransition to="/" className="flex items-center gap-2 font-display text-lg font-extrabold tracking-tight">
            <img src="/favicon.svg" alt="" className="h-8 w-8" />
            <span>
              Auction<span className="text-brand-600">Hub</span>
            </span>
          </Link>

          <nav className="ml-4 hidden items-center gap-1 md:flex">
            {links.map((l) => (
              <NavLink viewTransition key={l.to} to={l.to} end={l.end} className={navClass}>
                {l.label}
              </NavLink>
            ))}
          </nav>

          <div className="ml-auto hidden items-center gap-1 md:flex">
            <NotificationBell notes={notes} />
            <Link viewTransition to="/guide" className="flex h-11 w-11 items-center justify-center rounded-full text-stone-600 transition hover:bg-stone-900/5 hover:text-stone-900 md:h-10 md:w-10" title={t("User guide")} aria-label={t("User guide")}>
              <QuestionIcon size={20} weight="bold" aria-hidden="true" />
            </Link>
            <LanguagePicker />
            <ThemeToggle />
            {session ? (
              <>
                <Link viewTransition to="/account" className="flex items-center gap-2 rounded-full py-1 pr-3 pl-1 transition hover:bg-stone-900/5 dark:hover:bg-snow/5">
                  <Avatar name={profile?.display_name} url={profile?.avatar_url} size={32} />
                  <span className="max-w-32 truncate text-sm font-medium">{profile?.display_name ?? t("Account")}</span>
                </Link>
                <button className="btn-ghost" onClick={() => void signOut()}>
                  {t("Sign out")}
                </button>
              </>
            ) : (
              <Link viewTransition to="/login" className="btn-accent">
                {t("Sign in")}
              </Link>
            )}
          </div>

          <div className="ml-auto flex items-center md:hidden">
            <NotificationBell notes={notes} />
            <Link viewTransition to="/guide" className="flex h-11 w-11 items-center justify-center rounded-full text-stone-600 transition hover:bg-stone-900/5 hover:text-stone-900 md:h-10 md:w-10" title={t("User guide")} aria-label={t("User guide")}>
              <QuestionIcon size={20} weight="bold" aria-hidden="true" />
            </Link>
            <ThemeToggle />
            <button className="btn-icon" onClick={() => setMenuOpen((o) => !o)} aria-label={t("Menu")} aria-expanded={menuOpen}>
              {menuOpen ? <XIcon size={22} weight="bold" aria-hidden="true" /> : <DotsThreeCircleIcon size={24} aria-hidden="true" />}
            </button>
          </div>
        </div>

        {menuOpen && (
          <div className="ink-scope mx-auto mt-2 max-w-page animate-rise rounded-[28px] p-3 shadow-[0_24px_48px_-24px_rgb(0_0_0/0.7)] ring-1 ring-white/10 md:hidden">
            {isAdmin && (
              <nav className="mb-3 flex flex-col gap-1 border-b border-stone-900/5 pb-3 dark:border-snow/5">
                <NavLink viewTransition to="/admin" className={navClass}>
                  {t("Admin")}
                </NavLink>
              </nav>
            )}
            <div className="space-y-2">
              <ThemeSegmented />
              <LanguagePicker full />
            </div>
            <div className="mt-3 border-t border-stone-900/5 pt-3 dark:border-snow/5">
              {session ? (
                <button className="btn-ghost w-full" onClick={() => void signOut()}>
                  {t("Sign out")}
                </button>
              ) : (
                <Link viewTransition to="/login" className="btn-accent w-full">
                  {t("Sign in")}
                </Link>
              )}
            </div>
          </div>
        )}
      </header>

      {!supabaseConfigured && (
        <div className="mx-3 mt-3 rounded-full bg-red-600 px-4 py-2 text-center text-sm text-snow sm:mx-6">
          Supabase is not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.
        </div>
      )}

      {!online && (
        <p role="status" className="mx-auto mt-3 flex w-fit items-center gap-2 rounded-full bg-stone-900 px-4 py-2 text-sm font-medium text-snow">
          <WifiSlashIcon size={16} weight="bold" aria-hidden="true" />
          {t("You're offline. Live prices and chat resume when you're back.")}
        </p>
      )}

      <main id="main" tabIndex={-1} className={`mx-auto w-full max-w-page flex-1 px-4 py-6 outline-none sm:px-6 sm:py-8 2xl:px-8 2xl:py-10`}>
        <Outlet />
      </main>

      {showTabBar && (
        <nav
          aria-label={t("Main")}
          className="tab-bar fixed inset-x-0 bottom-0 z-30 px-3 md:hidden"
          style={{ paddingBottom: "max(0.75rem, env(safe-area-inset-bottom))" }}
        >
          <div className="ink-scope mx-auto flex max-w-md items-stretch justify-around gap-1 rounded-full p-1.5 shadow-[0_24px_48px_-20px_rgb(0_0_0/0.7)] ring-1 ring-white/10">
            {tabs.map(({ to, label, icon: TabIcon, end }) => (
              <NavLink viewTransition
                key={to}
                to={to}
                end={end}
                className={({ isActive }) =>
                  `flex min-h-12 flex-1 flex-col items-center justify-center gap-0.5 rounded-full px-2 text-[11px] font-semibold transition duration-300 active:scale-95 ${
                    isActive ? "bg-brand-400 text-ink" : "text-stone-600"
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    <TabIcon size={22} weight={isActive ? "fill" : "regular"} aria-hidden="true" />
                    <span className="max-w-full truncate">{label}</span>
                  </>
                )}
              </NavLink>
            ))}
          </div>
        </nav>
      )}

      {/* Footer: the back cover of the catalogue. Ink in both themes, with the wordmark engraved across it. */}
      <footer className={`ink-scope relative mt-16 overflow-hidden ${showTabBar ? "pb-28 md:pb-0" : ""}`}>
        <div className="mx-auto max-w-page px-4 pt-14 sm:px-6 2xl:px-8">
          <div className="grid gap-10 border-b border-white/10 pb-10 sm:grid-cols-[1.4fr_1fr_1fr]">
            <div>
              <p className="font-display text-2xl font-extrabold tracking-tight">
                Auction<span className="text-brand-400">Hub</span>
              </p>
              <p className="mt-2 max-w-xs text-sm text-stone-500">{t("Live auctions, real-time bidding")}</p>
            </div>
            <nav aria-label={t("Explore")} className="flex flex-col gap-2 text-sm">
              <p className="mb-1 font-mono text-[11px] tracking-[0.18em] text-stone-500 uppercase">{t("Explore")}</p>
              <Link viewTransition to="/" className="w-fit text-stone-700 hover:text-brand-400">{t("Auctions")}</Link>
              <Link viewTransition to="/host" className="w-fit text-stone-700 hover:text-brand-400">{t("Host an auction")}</Link>
              {session && <Link viewTransition to="/me" className="w-fit text-stone-700 hover:text-brand-400">{t("My bids")}</Link>}
            </nav>
            <nav aria-label={t("Help")} className="flex flex-col gap-2 text-sm">
              <p className="mb-1 font-mono text-[11px] tracking-[0.18em] text-stone-500 uppercase">{t("Help")}</p>
              <Link viewTransition to="/guide" className="w-fit text-stone-700 hover:text-brand-400">{t("User guide")}</Link>
              <Link viewTransition to="/support" className="w-fit text-stone-700 hover:text-brand-400">{t("Support")}</Link>
              <Link viewTransition to="/privacy" className="w-fit text-stone-700 hover:text-brand-400">{t("Privacy")}</Link>
              <Link viewTransition to="/terms" className="w-fit text-stone-700 hover:text-brand-400">{t("Terms")}</Link>
            </nav>
          </div>
          <p className="footer-mark -mb-[0.12em] pt-6" aria-hidden="true">AuctionHub</p>
        </div>
      </footer>
    </div>
  );
}
