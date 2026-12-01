import { useEffect, useState, type FormEvent } from "react";
import { useAuth } from "../lib/auth";
import { supabase, errorMessage } from "../lib/supabase";
import { IMAGE_ACCEPT, mediaFiles, uploadMedia } from "../lib/media";
import { Avatar } from "../components/Avatar";
import { ThemeSegmented } from "../components/ThemeToggle";
import { LanguagePicker } from "../components/LanguagePicker";
import { Link } from "react-router";
import { AccountProgress } from "./AccountProgress";
import { Toggle } from "../components/Controls";
import { usePageTitle } from "../lib/usePageTitle";
import { t } from "../lib/i18n";
import { confirmDialog } from "../lib/confirm";
import { DropZone } from "../components/DropZone";
import { PhotoEditor } from "../components/PhotoEditor";
import { Masthead } from "../components/Masthead";
import { PageSkeleton } from "../components/Skeleton";

export function Account() {
  usePageTitle(t("Account"));
  const { session, profile, refreshProfile, signOut } = useAuth();
  const [displayName, setDisplayName] = useState("");
  const [username, setUsername] = useState("");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<string | null>(null);

  useEffect(() => {
    if (profile) {
      setDisplayName(profile.display_name);
      setUsername(profile.username);
    }
  }, [profile]);

  const [avatarEdit, setAvatarEdit] = useState<File | null>(null);

  if (!profile || !session) return <PageSkeleton />;

  async function save(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setStatus(null);
    const { error } = await supabase.from("profiles").update({ display_name: displayName.trim(), username }).eq("id", profile!.id);
    setStatus(error ? (error.code === "23505" ? "That username is taken" : errorMessage(error)) : "Profile saved");
    await refreshProfile();
    setBusy(false);
  }

  // Photos open in the editor first (square frame); GIFs upload as they are.
  const pickAvatar = (file: File) => (file.type === "image/gif" ? void avatar(file) : setAvatarEdit(file));

  async function avatar(file: File) {
    setBusy(true);
    try {
      const { url } = await uploadMedia("avatars", profile!.id, file, { maxSide: 384, maxMB: 0.15 });
      const { error } = await supabase.from("profiles").update({ avatar_url: url }).eq("id", profile!.id);
      if (error) throw error;
      await refreshProfile();
    } catch (err) {
      setStatus(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function removeAvatar() {
    await supabase.from("profiles").update({ avatar_url: null }).eq("id", profile!.id);
    await refreshProfile();
  }

  return (
    <div className="mx-auto max-w-xl space-y-6">
      <Masthead eyebrow={t("Your account")} title={t("Account")} sub={t("Your profile, sign-in and notifications.")} />

      <section className="card enter space-y-5 p-5 sm:p-6" style={{ ["--i" as string]: 1 }}>
        <div className="flex flex-col items-center gap-3 text-center sm:flex-row sm:text-left">
          <Avatar name={profile.display_name} url={profile.avatar_url} size={80} />
          <div className="min-w-0 flex-1">
            <p className="truncate font-display text-xl font-extrabold tracking-tight">{profile.display_name}</p>
            <p className="truncate text-sm text-stone-500">
              {profile.username && (
                <Link viewTransition to={`/u/${profile.username}`} className="font-medium text-brand-700 hover:underline">
                  @{profile.username}
                </Link>
              )}{" "}
              · {session.user.email} <span className="text-xs">(only you see this)</span>
            </p>
          </div>
        </div>
        <div>
          <h2 className="section-title">Public profile</h2>
          <p className="text-sm text-stone-500">Everyone in an auction can see this. Don't use your real name if you prefer not to.</p>
        </div>
        <DropZone
          disabled={busy}
          label="Drop a picture to use it as your photo"
          className="flex items-center gap-3"
          onFiles={(list) => {
            const [first] = mediaFiles(list, true);
            if (first) pickAvatar(first);
          }}
        >
          <label className="btn-ghost cursor-pointer">
            Upload photo
            <input type="file" accept={IMAGE_ACCEPT} className="hidden" disabled={busy} onChange={(e) => {
                if (e.target.files?.[0]) pickAvatar(e.target.files[0]);
                e.target.value = "";
              }} />
          </label>
          {profile.avatar_url && (
            <button className="text-sm text-stone-500 hover:text-red-600" onClick={() => void removeAvatar()}>
              Remove
            </button>
          )}
          <span className="text-xs text-stone-500">or drag or paste a picture here</span>
        </DropZone>
        {avatarEdit && (
          <PhotoEditor
            file={avatarEdit}
            initialRatio={1}
            onCancel={() => setAvatarEdit(null)}
            onDone={(edited) => {
              setAvatarEdit(null);
              void avatar(edited);
            }}
          />
        )}
        <form onSubmit={save} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor="dn">
                Display name
              </label>
              <input id="dn" className="input" required maxLength={50} value={displayName} onChange={(e) => setDisplayName(e.target.value)} />
            </div>
            <div>
              <label className="label" htmlFor="un">
                Username
              </label>
              <input
                id="un"
                className="input"
                required
                pattern="[a-zA-Z0-9_]{3,24}"
                title="3-24 letters, numbers or underscores"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
              />
            </div>
          </div>
          {status && <p className="text-sm text-stone-600">{status}</p>}
          <button className="btn-primary" disabled={busy}>
            Save profile
          </button>
        </form>
      </section>

      <section className="enter space-y-2" style={{ ["--i" as string]: 2 }}>
        <h2 className="label px-4">Appearance &amp; language</h2>
        <div className="group-list">
          <div className="group-row flex-wrap justify-between">
            <span className="text-sm font-medium">Theme</span>
            <ThemeSegmented />
          </div>
          <div className="group-row flex-wrap justify-between">
            <span className="text-sm font-medium">Language</span>
            <div className="w-48">
              <LanguagePicker full />
            </div>
          </div>
        </div>
        <p className="px-4 text-xs text-stone-500">System follows your device's light or dark setting.</p>
      </section>

      <h2 className="label px-4 pt-2">Progress</h2>
      <AccountProgress userId={profile.id} />

      <ContactPrivacy userId={profile.id} email={session.user.email ?? ""} />

      <YourData />

      <div className="group-list">
        <button className="group-row w-full justify-center text-sm font-semibold text-red-600 transition hover:bg-red-50" onClick={() => void signOut()}>
          Sign out
        </button>
      </div>
    </div>
  );
}

function ContactPrivacy({ userId, email }: { userId: string; email: string }) {
  const [share, setShare] = useState(false);
  const [phone, setPhone] = useState("");
  const [note, setNote] = useState("");
  const [emailAlerts, setEmailAlerts] = useState(true);
  const [status, setStatus] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void supabase
      .from("contact_settings")
      .select("*")
      .eq("user_id", userId)
      .maybeSingle()
      .then(({ data }) => {
        if (data) {
          setShare(data.share_contact);
          setPhone(data.phone ?? "");
          setNote(data.note ?? "");
          setEmailAlerts(data.email_alerts ?? true);
        }
      });
  }, [userId]);

  async function save(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    const { error } = await supabase
      .from("contact_settings")
      .upsert({ user_id: userId, share_contact: share, phone: phone.trim() || null, note: note.trim() || null, email_alerts: emailAlerts });
    setBusy(false);
    setStatus(error ? errorMessage(error) : "Privacy settings saved");
  }

  return (
    <section className="card space-y-4 p-5 sm:p-6">
      <div>
        <h2 className="section-title">Privacy &amp; contact</h2>
        <p className="text-sm text-stone-500">
          Your email and phone are <strong>private by default</strong>. After a sale, hosts and winners can always talk in the private deal
          chat without sharing them.
        </p>
      </div>
      <form onSubmit={save} className="space-y-4">
        <label className="flex cursor-pointer items-start justify-between gap-4 rounded-2xl bg-stone-900/[0.04] p-4 dark:bg-snow/[0.05]">
          <span>
            <span className="block text-sm font-semibold">Share my contact details after a sale</span>
            <span className="block text-xs text-stone-500">
              When on, the other side of a completed sale (the host of a lot you won, or the winner of a lot you sold) can see your email
              {email && ` (${email})`}
              {phone ? `, phone` : ""} and note. Nobody else ever sees them.
            </span>
          </span>
          <Toggle checked={share} onChange={(v) => setShare(v)} className="mt-0.5" />
        </label>
        <label className="flex cursor-pointer items-start justify-between gap-4 rounded-2xl bg-stone-900/[0.04] p-4 dark:bg-snow/[0.05]">
          <span>
            <span className="block text-sm font-semibold">{t("Email me when I win a lot or get a deal message")}</span>
            <span className="block text-xs text-stone-500">
              {t("Only if you haven't seen it in the app within a couple of minutes, and at most one deal-chat email an hour.")}
            </span>
          </span>
          <Toggle checked={emailAlerts} onChange={(v) => setEmailAlerts(v)} className="mt-0.5" />
        </label>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="ph">
              Phone / WhatsApp (optional)
            </label>
            <input id="ph" className="input" type="tel" maxLength={30} value={phone} onChange={(e) => setPhone(e.target.value)} />
          </div>
          <div>
            <label className="label" htmlFor="nt">
              Note for buyers/sellers (optional)
            </label>
            <input id="nt" className="input" maxLength={200} placeholder="e.g. UPI accepted, pickup in Pune" value={note} onChange={(e) => setNote(e.target.value)} />
          </div>
        </div>
        {status && <p className="text-sm text-stone-600">{status}</p>}
        <button className="btn-primary" disabled={busy}>
          Save privacy settings
        </button>
      </form>
    </section>
  );
}

/** Download everything AuctionHub holds about you, or delete the account (privacy law: access and erasure). */
function YourData() {
  const [busy, setBusy] = useState<"export" | "delete" | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function download() {
    setBusy("export");
    setError(null);
    const { data, error } = await supabase.rpc("export_my_data");
    setBusy(null);
    if (error) return setError(errorMessage(error));
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }));
    a.download = `auctionhub-my-data-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  async function remove() {
    const ok = await confirmDialog({
      title: t("Delete your account?"),
      body: t(
        "Your profile, contact details, messages, watchlist and notifications are deleted and you are signed out. Bids, sales and ratings stay for the other people involved, shown as \"Deleted user\". This can't be undone.",
      ),
      confirmLabel: t("Delete my account"),
      danger: true,
    });
    if (!ok) return;
    setBusy("delete");
    setError(null);
    const { error } = await supabase.rpc("delete_my_account");
    if (error) {
      setBusy(null);
      return setError(errorMessage(error));
    }
    // The server already ended every session; just forget it here.
    await supabase.auth.signOut({ scope: "local" });
    window.location.assign("/");
  }

  return (
    <section className="space-y-2">
      <h2 className="label px-4">{t("Your data")}</h2>
      <div className="group-list">
        <button className="group-row w-full justify-between text-sm font-medium" disabled={busy !== null} onClick={() => void download()}>
          <span>{t("Download my data")}</span>
          <span className="text-xs text-stone-500">{busy === "export" ? t("Please wait...") : "JSON"}</span>
        </button>
        <button className="group-row w-full justify-between text-sm font-medium text-red-600" disabled={busy !== null} onClick={() => void remove()}>
          <span>{t("Delete my account")}</span>
          {busy === "delete" && <span className="text-xs">{t("Please wait...")}</span>}
        </button>
      </div>
      {error && <p className="px-4 text-sm text-red-600">{error}</p>}
      <p className="px-4 text-xs text-stone-500">{t("Finish or cancel your live auctions and wait for lots you're leading to close before deleting.")}</p>
    </section>
  );
}
