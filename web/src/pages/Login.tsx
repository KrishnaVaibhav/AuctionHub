import { t } from "../lib/i18n";
import { useState, type FormEvent } from "react";
import { Link, Navigate, useSearchParams } from "react-router";
import { supabase, errorMessage } from "../lib/supabase";
import { useAuth } from "../lib/auth";
import { usePageTitle } from "../lib/usePageTitle";
import { LEGAL } from "../lib/legal";

type Mode = "signin" | "signup" | "magic";

export function Login() {
  usePageTitle(t("Sign in"));
  const { session } = useAuth();
  const [params] = useSearchParams();
  const next = params.get("next") || "/";
  // Invite links: remember who sent you; claimed once you are signed in.
  const ref = params.get("ref");
  if (ref && /^[a-zA-Z0-9_]{3,24}$/.test(ref)) localStorage.setItem("ref", ref);
  const [mode, setMode] = useState<Mode>(params.get("mode") === "signup" ? "signup" : "signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (session) return <Navigate to={next} replace />;

  const redirectTo = `${window.location.origin}${next}`;

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      if (mode === "signin") {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
      } else if (mode === "signup") {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          // The age and terms confirmation is kept with the account (which version, and when).
          options: {
            emailRedirectTo: redirectTo,
            data: { display_name: displayName, terms_version: LEGAL.version, terms_accepted_at: new Date().toISOString(), age_confirmed: true },
          },
        });
        if (error) throw error;
        if (!data.session) setMessage(t("Check your email to confirm your account."));
      } else {
        const { error } = await supabase.auth.signInWithOtp({ email, options: { emailRedirectTo: redirectTo } });
        if (error) throw error;
        setMessage(t("Check your email for a sign-in link."));
      }
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function google() {
    const { error } = await supabase.auth.signInWithOAuth({ provider: "google", options: { redirectTo } });
    if (error) setError(errorMessage(error));
  }

  return (
    // Members' entrance: the ink sale room, split into a pitch and the sign-in card.
    <div className="masthead">
    <div className="mx-auto grid min-h-[calc(100svh-4.25rem)] max-w-page items-center gap-12 px-4 py-12 sm:px-6 lg:grid-cols-[1.1fr_0.9fr] lg:py-20 2xl:px-8">
    <div className="hidden lg:block">
      <p className="masthead-eyebrow enter">{t("Members' entrance")}</p>
      <p className="enter font-display text-[clamp(3.5rem,7vw,7.5rem)] leading-[0.88] font-extrabold tracking-[-0.045em]" style={{ ["--i" as string]: 1 }}>
        {t("Take a")}
        <br />
        <span className="text-brand-400">{t("paddle.")}</span>
      </p>
      <ol className="mt-12 max-w-md divide-y divide-white/10 border-y border-white/10">
        {["Bid live, or let auto-bid do it for you.", "Watch lots and get told before they close.", "Host your own sale in minutes."].map((line, i) => (
          <li key={line} className="enter flex items-baseline gap-4 py-4 text-stone-600" style={{ ["--i" as string]: i + 2 }}>
            <span className="font-mono text-xs text-brand-400">{String(i + 1).padStart(2, "0")}</span>
            {t(line)}
          </li>
        ))}
      </ol>
    </div>
    <div className="card enter w-full max-w-md justify-self-center rounded-[28px] p-6 shadow-[0_40px_80px_-30px_rgb(0_0_0/0.9)] sm:p-8 lg:justify-self-end" style={{ ["--i" as string]: 2 }}>
      <img src="/favicon.svg" alt="" className="h-11 w-11" />
      <h1 className="mt-4 font-display text-3xl font-extrabold tracking-tight">{t(mode === "signup" ? "Create account" : "Sign in")}</h1>
      <div className="segmented mt-5 flex w-full" role="tablist">
        {(["signin", "signup", "magic"] as Mode[]).map((m) => (
          <button
            key={m}
            role="tab"
            aria-selected={mode === m}
            className={`tab flex-1 justify-center px-2 ${mode === m ? "tab-active" : ""}`}
            onClick={() => setMode(m)}
            type="button"
          >
            {t(m === "signin" ? "Password" : m === "signup" ? "Sign up" : "Email link")}
          </button>
        ))}
      </div>

      <form onSubmit={submit} className="mt-5 space-y-4">
        {mode === "signup" && (
          <div>
            <label className="label" htmlFor="name">
              {t("Display name")}
            </label>
            <input id="name" className="input" required maxLength={50} value={displayName} onChange={(e) => setDisplayName(e.target.value)} />
          </div>
        )}
        <div>
          <label className="label" htmlFor="email">
            {t("Email")}
          </label>
          <input id="email" type="email" className="input" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
        {mode !== "magic" && (
          <div>
            <label className="label" htmlFor="password">
              {t("Password")}
            </label>
            <input
              id="password"
              type="password"
              className="input"
              required
              minLength={8}
              autoComplete={mode === "signup" ? "new-password" : "current-password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>
        )}
        {mode === "signup" && (
          <label className="flex items-start gap-3 text-sm leading-snug text-stone-600">
            <input type="checkbox" required checked={agreed} onChange={(e) => setAgreed(e.target.checked)} className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--color-brand-500)]" />
            <span>
              {t("I am {age} or older and I agree to the", { age: LEGAL.minAge })}{" "}
              <Link to="/terms" target="_blank" className="font-semibold text-brand-700 underline-offset-2 hover:underline">
                {t("Terms")}
              </Link>{" "}
              {t("and")}{" "}
              <Link to="/privacy" target="_blank" className="font-semibold text-brand-700 underline-offset-2 hover:underline">
                {t("Privacy Policy")}
              </Link>
              .
            </span>
          </label>
        )}
        {error && <p className="text-sm text-red-600">{error}</p>}
        {message && <p className="text-sm text-emerald-700">{message}</p>}
        <button className="btn-accent w-full py-3" disabled={busy}>
          {t(busy ? "Please wait..." : mode === "signup" ? "Create account" : mode === "magic" ? "Send link" : "Sign in")}
        </button>
      </form>

      <div className="my-5 flex items-center gap-3 text-xs text-stone-500">
        <span className="h-px flex-1 bg-stone-900/10 dark:bg-snow/10" /> {t("or")} <span className="h-px flex-1 bg-stone-900/10 dark:bg-snow/10" />
      </div>
      <button className="btn-ghost w-full py-3" onClick={() => void google()}>
        {t("Continue with Google")}
      </button>
      <p className="mt-4 text-center text-xs leading-relaxed text-stone-500">
        {t("By continuing you confirm you are {age} or older and agree to the", { age: LEGAL.minAge })}{" "}
        <Link to="/terms" className="underline underline-offset-2">
          {t("Terms")}
        </Link>{" "}
        {t("and")}{" "}
        <Link to="/privacy" className="underline underline-offset-2">
          {t("Privacy Policy")}
        </Link>
        .
      </p>
    </div>
    </div>
    </div>
  );
}
