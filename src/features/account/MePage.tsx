import { useEffect, useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { BarChart3, BadgeCheck, CircleAlert, LogOut, Loader2 } from "lucide-react";
import { Page, Card, CardHeader, Field, Input, Button, EmptyState, Skeleton } from "@/components/ui";
import { getSupabase } from "@/lib/supabase";
import { fmtDate } from "@/lib/format";
import { useLang, useT } from "@/i18n";
import { useAppStore } from "@/store/useAppStore";
import { useContent } from "@/services/content";
import { useAuth } from "@/features/auth/AuthProvider";

const STEAM64_BASE = 76561197960265728n;
/** Accepts a Steam profile link with a 17-digit ID, a bare SteamID64, [U:1:x] or STEAM_X:Y:Z. Custom URLs are resolved by the lookup. */
function parseSteam(v: string): string | null {
  const s = v.trim();
  const m = s.match(/7656119\d{10}/);
  if (m) return m[0];
  const u = s.match(/\[?U:1:(\d+)\]?/i);
  if (u) return (STEAM64_BASE + BigInt(u[1])).toString();
  const o = s.match(/STEAM_[0-5]:([01]):(\d+)/i);
  if (o) return (STEAM64_BASE + BigInt(o[2]) * 2n + BigInt(o[1])).toString();
  return null;
}

interface HistoryRow {
  steam64: string;
  name: string | null;
  avatar: string | null;
  looked_at: string;
}

export function MePage() {
  const t = useT();
  const lang = useLang();
  const nav = useNavigate();
  const { enabled, ready, user, profile, provider, refreshProfile, signOut, notice, clearNotice } = useAuth();
  const learned = useAppStore((s) => Object.keys(s.learnedGrenades).length);
  const favs = useAppStore((s) => s.favorites.length);
  const { grenades } = useContent();
  const [display, setDisplay] = useState("");
  const [steamInput, setSteamInput] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [history, setHistory] = useState<HistoryRow[] | null>(null);

  useEffect(() => setDisplay(profile?.display_name ?? ""), [profile?.display_name]);
  useEffect(() => {
    if (!user) return;
    void getSupabase()!
      .from("lookup_history")
      .select("steam64, name, avatar, looked_at")
      .eq("user_id", user.id)
      .order("looked_at", { ascending: false })
      .limit(12)
      .then(({ data }) => setHistory((data as HistoryRow[]) ?? []));
  }, [user]);

  if (!enabled) return <Navigate to="/login" replace />;
  if (!ready) return <Page className="max-w-5xl"><Skeleton className="h-48" /></Page>;
  if (!user) return <Navigate to="/login" replace />;

  const save = async (patch: Record<string, unknown>, tag: string) => {
    setBusy(tag);
    setMsg(null);
    const { error } = await getSupabase()!.from("profiles").update(patch).eq("id", user.id);
    setBusy(null);
    if (error) setMsg(error.message);
    else {
      setMsg(t("me.saved"));
      await refreshProfile();
    }
  };

  const name = profile?.display_name || profile?.username || user.email;

  return (
    <Page className="max-w-5xl">
      {notice?.kind === "welcome" && (
        <div className="mb-5 flex items-center justify-between rounded-2xl bg-accent px-5 py-3 text-on-accent">
          <span className="font-display font-semibold">{t("auth.welcome", { name: name ?? "" })}</span>
          <button onClick={clearNotice} className="text-[13px] opacity-70 hover:opacity-100">✕</button>
        </div>
      )}

      <Card className="mb-4" inner="relative overflow-hidden p-6">
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-br from-accent/15 via-transparent to-accent-2/10" />
        <div className="relative flex flex-wrap items-center gap-5">
          {profile?.avatar_url ? (
            <img src={profile.avatar_url} alt="" referrerPolicy="no-referrer" className="h-20 w-20 rounded-3xl object-cover ring-1 ring-line" />
          ) : (
            <div className="grid h-20 w-20 place-items-center rounded-3xl bg-accent font-hero text-[32px] font-semibold text-on-accent">{(name ?? "?")[0]?.toUpperCase()}</div>
          )}
          <div className="min-w-0 flex-1">
            <h1 className="truncate font-hero text-[30px] font-semibold leading-tight">{name}</h1>
            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-ink-muted">
              {profile && <span className="font-mono">@{profile.username}</span>}
              {profile && <span>{t("me.member", { date: fmtDate(profile.created_at, lang) })}</span>}
            </div>
          </div>
          <div className="flex gap-2">
            {profile?.steam_id && (
              <Button variant="primary" onClick={() => nav(`/player/${profile.steam_id}`)}>
                <BarChart3 size={16} /> {t("me.myStats")}
              </Button>
            )}
            <Button
              onClick={async () => {
                await signOut();
                nav("/");
              }}
            >
              <LogOut size={15} /> {t("auth.signout")}
            </Button>
          </div>
        </div>
      </Card>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card inner="p-5">
          <CardHeader className="!p-0" title={t("set.profile")} />
          <div className="mt-4 space-y-4">
            <Field label={t("me.displayName")}>
              <div className="flex gap-2">
                <Input value={display} maxLength={40} onChange={(e) => setDisplay(e.target.value)} />
                <Button onClick={() => save({ display_name: display.trim() || null }, "name")} disabled={busy === "name" || display === (profile?.display_name ?? "")}>
                  {busy === "name" ? <Loader2 size={14} className="animate-spin" /> : t("me.save")}
                </Button>
              </div>
            </Field>

            <div>
              <div className="tag-label mb-1.5 !text-[10px]">{t("me.steam")}</div>
              {profile?.steam_id ? (
                <div className="flex flex-wrap items-center gap-2 rounded-2xl bg-ink/[0.03] p-3">
                  {profile.steam_verified ? <BadgeCheck size={17} className="text-ok" /> : <CircleAlert size={17} className="text-warn" />}
                  <Link to={`/player/${profile.steam_id}`} className="font-mono text-[13px] hover:text-accent">
                    {profile.steam_id}
                  </Link>
                  <span className="text-[12px] text-ink-faint">{profile.steam_verified ? t("me.steamVerified") : t("me.steamUnverified")}</span>
                  {!profile.steam_verified && (
                    <button onClick={() => save({ steam_id: null }, "steam")} className="ml-auto text-[12px] text-ink-faint hover:text-bad">
                      {t("me.steamUnlink")}
                    </button>
                  )}
                </div>
              ) : (
                <form
                  className="flex gap-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    const id = parseSteam(steamInput);
                    if (!id) return setMsg(t("me.badSteam"));
                    void save({ steam_id: id }, "steam");
                  }}
                >
                  <Input value={steamInput} onChange={(e) => setSteamInput(e.target.value)} placeholder="https://steamcommunity.com/profiles/7656119…" />
                  <Button type="submit" disabled={!steamInput.trim() || busy === "steam"}>
                    {t("me.steamLink")}
                  </Button>
                </form>
              )}
              {!profile?.steam_id && <p className="mt-1.5 text-[11px] text-ink-faint">{t("me.steamLinkHint")}</p>}
            </div>
            {msg && <p className="text-[13px] text-ink-muted">{msg}</p>}
          </div>
        </Card>

        <Card inner="p-5">
          <CardHeader className="!p-0" title={t("me.progress")} subtitle={t("me.synced")} />
          <div className="mt-4 grid grid-cols-2 gap-3">
            <Link to="/grenades" className="rounded-2xl bg-ink/[0.03] p-4 transition hover:bg-ink/[0.06]">
              <div className="tag-label !text-[10px]">{t("me.learned")}</div>
              <div className="mt-2 font-hero text-[30px] font-semibold leading-none">
                {learned}
                <span className="text-[15px] text-ink-faint"> / {grenades.length}</span>
              </div>
            </Link>
            <Link to="/favorites" className="rounded-2xl bg-ink/[0.03] p-4 transition hover:bg-ink/[0.06]">
              <div className="tag-label !text-[10px]">{t("me.favs")}</div>
              <div className="mt-2 font-hero text-[30px] font-semibold leading-none">{favs}</div>
            </Link>
          </div>
          <div className="mt-5">
            <div className="tag-label mb-1.5 !text-[10px]">{t("me.security")}</div>
            {provider === "steam" ? (
              <p className="text-[13px] text-ink-muted">{t("me.steamAccount")}</p>
            ) : (
              <Link to="/reset?mode=update" className="text-[13px] font-medium text-accent">
                {t("me.changePassword")} →
              </Link>
            )}
          </div>
        </Card>

        <Card className="lg:col-span-2" inner="p-5">
          <CardHeader className="!p-0" title={t("me.history")} />
          <div className="mt-4">
            {history === null ? (
              <Skeleton className="h-16" />
            ) : history.length === 0 ? (
              <EmptyState title={t("me.historyEmpty")} action={<Button size="sm" onClick={() => nav("/lookup")}>{t("nav.lookup")}</Button>} />
            ) : (
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {history.map((h) => (
                  <Link key={h.steam64} to={`/player/${h.steam64}`} className="flex items-center gap-3 rounded-2xl bg-ink/[0.03] p-2.5 transition hover:bg-ink/[0.06]">
                    {h.avatar ? <img src={h.avatar} alt="" referrerPolicy="no-referrer" className="h-10 w-10 rounded-xl object-cover" /> : <span className="h-10 w-10 rounded-xl bg-sunken" />}
                    <div className="min-w-0">
                      <div className="truncate text-[14px] font-medium">{h.name ?? h.steam64}</div>
                      <div className="text-[11px] text-ink-faint">{fmtDate(h.looked_at, lang)}</div>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </div>
        </Card>
      </div>
    </Page>
  );
}
