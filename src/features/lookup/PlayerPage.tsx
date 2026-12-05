import { useCallback, useEffect, useState, type ReactNode } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { motion } from "framer-motion";
import { AlertTriangle, Check, Copy, ExternalLink, RefreshCw, ShieldAlert, ShieldCheck, ShieldX, UserX } from "lucide-react";
import { Page, Card, CardHeader, Button, EmptyState, ErrorNotice, Skeleton, ProgressBar, Stagger, Rise } from "@/components/ui";
import { openExternal } from "@/lib/open";
import { fmtDate } from "@/lib/format";
import { cn } from "@/lib/cn";
import { useLang, useT, type UIKey } from "@/i18n";
import { useAuth } from "@/features/auth/AuthProvider";
import { LookupSearch } from "./LookupSearch";
import { LookupFail, lookupPlayer, pushRecent, saveHistory, type Player } from "./api";
import { compRankName, faceitLevelColor, fmtLeetRating, fmtNum, fmtPct, fmtPremier, premierColor } from "./ranks";

type State = { status: "loading" } | { status: "ok"; data: Player } | { status: "error"; code: LookupFail["code"]; message: string };

const MAP_NAMES: Record<string, string> = { dust2: "Dust II", mirage: "Mirage", inferno: "Inferno", nuke: "Nuke", ancient: "Ancient", anubis: "Anubis", overpass: "Overpass", train: "Train", vertigo: "Vertigo", cache: "Cache" };
const mapName = (m: string) => MAP_NAMES[m.toLowerCase()] ?? m;

export function PlayerPage() {
  const { q = "" } = useParams();
  const nav = useNavigate();
  const t = useT();
  const { user } = useAuth();
  const [state, setState] = useState<State>({ status: "loading" });
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(
    async (fresh = false) => {
      if (fresh) setRefreshing(true);
      else setState({ status: "loading" });
      try {
        const data = await lookupPlayer(q, fresh);
        setState({ status: "ok", data });
        const r = { steam64: data.ids.steam64, name: data.steam?.name ?? data.faceit?.nickname ?? data.ids.steam64, avatar: data.steam?.avatar ?? data.faceit?.avatar ?? "", at: new Date().toISOString() };
        pushRecent(r);
        void saveHistory(user?.id, r);
        if (q !== data.ids.steam64) nav(`/player/${data.ids.steam64}`, { replace: true });
      } catch (e) {
        const f = e instanceof LookupFail ? e : new LookupFail("upstream", String(e));
        setState({ status: "error", code: f.code, message: f.message });
      } finally {
        setRefreshing(false);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [q, user?.id],
  );

  useEffect(() => {
    // Don't refetch when we just replaced the URL with the resolved Steam64.
    if (state.status === "ok" && state.data.ids.steam64 === q) return;
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);

  return (
    <Page>
      <LookupSearch className="mb-8" />
      {state.status === "loading" && <Loading />}
      {state.status === "error" && <Failure code={state.code} message={state.message} onRetry={() => load()} />}
      {state.status === "ok" && <Result p={state.data} refreshing={refreshing} onRefresh={() => load(true)} t={t} />}
    </Page>
  );
}

function Loading() {
  const t = useT();
  return (
    <div>
      <div className="mb-4 flex items-center gap-3 text-[13px] text-ink-muted">
        <RefreshCw size={15} className="animate-spin text-accent" /> {t("lk.loading")}
      </div>
      <Skeleton className="h-40" />
      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Skeleton className="h-64" />
        <Skeleton className="h-64" />
        <Skeleton className="h-64" />
      </div>
    </div>
  );
}

function Failure({ code, message, onRetry }: { code: LookupFail["code"]; message: string; onRetry(): void }) {
  const t = useT();
  if (code === "offline") return <EmptyState icon={<AlertTriangle size={22} />} title={t("lk.offline")} text={t("lk.offlineText")} />;
  if (code === "not_found") return <EmptyState icon={<UserX size={22} />} title={t("lk.notFound")} text={t("lk.notFoundText")} />;
  if (code === "bad_query") return <EmptyState icon={<AlertTriangle size={22} />} title={t("lk.notFound")} text={t("lk.badQuery")} />;
  if (code === "rate_limited") return <ErrorNotice title={t("lk.failed")} message={t("lk.rateLimited")} onRetry={onRetry} />;
  return <ErrorNotice title={t("lk.failed")} message={message} onRetry={onRetry} />;
}

// ── result ─────────────────────────────────────────────────────────────────────────

function Result({ p, refreshing, onRefresh, t }: { p: Player; refreshing: boolean; onRefresh(): void; t: ReturnType<typeof useT> }) {
  const lang = useLang();
  const errs = Object.entries(p.errors ?? {});
  return (
    <Stagger className="grid grid-cols-12 gap-4">
      <Rise className="col-span-12">
        <ProfileHeader p={p} refreshing={refreshing} onRefresh={onRefresh} />
      </Rise>
      {errs.length > 0 && (
        <Rise className="col-span-12">
          <div className="flex flex-wrap gap-2">
            {errs.map(([src]) => (
              <span key={src} className="rounded-full bg-warn/10 px-3 py-1 text-[12px] text-warn ring-1 ring-inset ring-warn/30">
                {t("lk.sectionError", { src: src[0].toUpperCase() + src.slice(1) })}
              </span>
            ))}
          </div>
        </Rise>
      )}
      <Rise className="col-span-12 md:col-span-6 xl:col-span-4">
        <TrustCard p={p} />
      </Rise>
      <Rise className="col-span-12 md:col-span-6 xl:col-span-4">
        <RanksCard p={p} />
      </Rise>
      <Rise className="col-span-12 xl:col-span-4">
        <BansCard p={p} />
      </Rise>
      <Rise className="col-span-12 xl:col-span-8">
        <FaceitCard p={p} />
      </Rise>
      <Rise className="col-span-12 xl:col-span-4">
        <FaceitMaps p={p} />
      </Rise>
      <Rise className="col-span-12">
        <LeetifyCard p={p} />
      </Rise>
      <Rise className="col-span-12 md:col-span-6">
        <IdsCard p={p} />
      </Rise>
      <Rise className="col-span-12 md:col-span-6">
        <p className="px-1 pt-2 text-[12px] leading-relaxed text-ink-faint">
          {t("home.sources")} {t("lk.disclaimer")} {p.cached ? t("lk.cached", { time: fmtDate(p.fetchedAt, lang) + " " + new Date(p.fetchedAt).toLocaleTimeString(lang, { hour: "2-digit", minute: "2-digit" }) }) : ""}
        </p>
      </Rise>
    </Stagger>
  );
}

function years(iso?: string) {
  if (!iso) return undefined;
  return Math.floor(((Date.now() - Date.parse(iso)) / (365.25 * 864e5)) * 10) / 10;
}

function Fact({ label, value, sub }: { label: string; value: ReactNode; sub?: ReactNode }) {
  return (
    <div className="min-w-[96px]">
      <div className="tag-label !text-[10px]">{label}</div>
      <div className="mt-1 font-hero text-[22px] font-semibold leading-none tabular-nums">{value}</div>
      {sub && <div className="mt-1 text-[11px] text-ink-faint">{sub}</div>}
    </div>
  );
}

function ProfileHeader({ p, refreshing, onRefresh }: { p: Player; refreshing: boolean; onRefresh(): void }) {
  const t = useT();
  const lang = useLang();
  const s = p.steam;
  const name = s?.name ?? p.faceit?.nickname ?? p.leetify?.name ?? p.ids.steam64;
  const avatar = s?.avatar || p.faceit?.avatar || "";
  const age = years(s?.createdAt);
  const links: [string, string][] = [
    ["Steam", p.ids.profileUrl],
    ...(p.faceit ? ([["FACEIT", p.faceit.url]] as [string, string][]) : []),
    ["Leetify", `https://leetify.com/app/profile/${p.ids.steam64}`],
    ["csstats.gg", `https://csstats.gg/player/${p.ids.steam64}`],
  ];
  return (
    <Card inner="relative overflow-hidden p-5 sm:p-6">
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-br from-accent/10 via-transparent to-accent-2/10" />
      <div className="relative flex flex-col gap-5 lg:flex-row lg:items-start">
        <div className="flex min-w-0 flex-1 items-start gap-4 sm:gap-5">
        <div className="relative shrink-0">
          {avatar ? <img src={avatar} alt="" referrerPolicy="no-referrer" className="h-16 w-16 rounded-2xl object-cover ring-1 ring-line sm:h-24 sm:w-24 sm:rounded-3xl" /> : <div className="h-16 w-16 rounded-2xl bg-sunken sm:h-24 sm:w-24" />}
          {s?.online && <span className="absolute -bottom-1 -right-1 h-5 w-5 rounded-full bg-ok ring-4 ring-bg-raised" title={t("lk.online")} />}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="min-w-0 break-words font-hero text-[26px] font-semibold leading-tight sm:text-[34px]">{name}</h1>
            {s?.country && <span className="rounded-full bg-ink/[0.06] px-2 py-0.5 font-mono text-[11px]">{s.country}</span>}
            {s?.visibility === "private" && <Chip tone="warn">{t("lk.private")}</Chip>}
            {s?.visibility === "friends" && <Chip tone="warn">{t("lk.friendsOnly")}</Chip>}
            {s?.limited && <Chip tone="warn">{t("lk.limited")}</Chip>}
          </div>
          {s?.realName && <div className="mt-0.5 text-[13px] text-ink-muted">{s.realName}</div>}
          <div className="mt-4 flex flex-wrap gap-x-6 gap-y-4 sm:gap-x-8">
            <Fact label={t("lk.age")} value={age !== undefined ? t("lk.years", { n: age }) : "—"} sub={s?.createdAt ? `${t("lk.created")} ${fmtDate(s.createdAt, lang)}` : undefined} />
            <Fact label={t("lk.level")} value={s?.level ?? "—"} />
            <Fact label={t("lk.hours")} value={s?.cs2Hours !== undefined ? s.cs2Hours.toLocaleString(lang) : <span className="text-ink-faint">{t("lk.hidden")}</span>} sub={s?.cs2Hours2w ? `${s.cs2Hours2w} ${t("lk.hours2w")}` : undefined} />
            {s?.friends !== undefined && <Fact label={t("lk.friends")} value={s.friends} />}
          </div>
        </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 lg:flex-col lg:items-end">
          <Button size="sm" onClick={onRefresh} disabled={refreshing}>
            <RefreshCw size={14} className={cn(refreshing && "animate-spin")} /> {t("lk.refresh")}
          </Button>
          <div className="flex flex-wrap gap-1.5 lg:justify-end">
            {links.map(([label, url]) => (
              <button key={label} onClick={() => openExternal(url)} className="flex h-8 items-center gap-1.5 rounded-full px-3 text-[12px] font-medium text-ink-muted ring-1 ring-inset ring-line transition hover:bg-ink/[0.05] hover:text-ink">
                {label} <ExternalLink size={11} />
              </button>
            ))}
          </div>
        </div>
      </div>
    </Card>
  );
}

function Chip({ children, tone = "neutral" }: { children: ReactNode; tone?: "neutral" | "ok" | "warn" | "bad" }) {
  const tones = { neutral: "bg-ink/[0.06] text-ink-muted ring-line", ok: "bg-ok/10 text-ok ring-ok/30", warn: "bg-warn/10 text-warn ring-warn/30", bad: "bg-bad/10 text-bad ring-bad/30" };
  return <span className={cn("rounded-full px-2.5 py-0.5 text-[11px] font-medium ring-1 ring-inset", tones[tone])}>{children}</span>;
}

function TrustCard({ p }: { p: Player }) {
  const t = useT();
  const { score, level, factors } = p.trust;
  const color = level === "high" ? "rgb(var(--ok))" : level === "normal" ? "rgb(var(--accent))" : level === "low" ? "rgb(var(--warn))" : "rgb(var(--bad))";
  const r = 46;
  const c = 2 * Math.PI * r;
  return (
    <Card className="h-full" inner="flex h-full flex-col p-5">
      <div className="tag-label">{t("lk.trust")}</div>
      <div className="mt-3 flex items-center gap-5">
        <div className="relative grid h-28 w-28 shrink-0 place-items-center">
          <svg viewBox="0 0 110 110" className="absolute inset-0 -rotate-90">
            <circle cx="55" cy="55" r={r} fill="none" stroke="rgb(var(--ink) / 0.08)" strokeWidth="10" />
            <motion.circle cx="55" cy="55" r={r} fill="none" stroke={color} strokeWidth="10" strokeLinecap="round" strokeDasharray={c} initial={{ strokeDashoffset: c }} animate={{ strokeDashoffset: c * (1 - score / 100) }} transition={{ duration: 1.1, ease: [0.2, 0.7, 0.2, 1] }} />
          </svg>
          <span className="font-hero text-[34px] font-semibold tabular-nums">{score}</span>
        </div>
        <div>
          <div className="font-display text-[20px] font-semibold" style={{ color }}>
            {t(`lk.trust.${level}` as UIKey)}
          </div>
          <div className="mt-1 text-[12px] leading-snug text-ink-faint">/ 100</div>
        </div>
      </div>
      <ul className="mt-4 space-y-1.5">
        {factors.slice(0, 8).map((f) => (
          <li key={f.key} className="flex items-center gap-2 text-[13px]">
            <span className={cn("w-9 shrink-0 text-right font-mono text-[12px] font-semibold tabular-nums", f.impact > 0 ? "text-ok" : "text-bad")}>
              {f.impact > 0 ? "+" : ""}
              {f.impact}
            </span>
            <span className="text-ink-muted">{t(`tf.${f.key}` as UIKey, { v: f.value ?? "" })}</span>
          </li>
        ))}
      </ul>
      <p className="mt-auto pt-4 text-[11px] leading-relaxed text-ink-faint">{t("lk.trustNote")}</p>
    </Card>
  );
}

function RanksCard({ p }: { p: Player }) {
  const t = useT();
  const premier = p.leetify?.ranks.premier;
  const fl = p.faceit?.level ?? p.leetify?.ranks.faceit;
  const elo = p.faceit?.elo ?? p.leetify?.ranks.faceitElo;
  return (
    <Card className="h-full" inner="flex h-full flex-col gap-4 p-5">
      <div>
        <div className="tag-label">{t("lk.premier")}</div>
        <div className="mt-2 flex items-center gap-3">
          <span className="rounded-xl px-3 py-1.5 font-hero text-[30px] font-semibold leading-none tabular-nums text-white" style={{ background: premierColor(premier), opacity: premier ? 1 : 0.5 }}>
            {fmtPremier(premier)}
          </span>
        </div>
      </div>
      <div>
        <div className="tag-label">FACEIT</div>
        <div className="mt-2 flex items-center gap-3">
          <span className="grid h-14 w-14 place-items-center rounded-full font-hero text-[22px] font-semibold" style={{ boxShadow: `inset 0 0 0 4px ${faceitLevelColor(fl)}`, color: faceitLevelColor(fl) }}>
            {fl ?? "—"}
          </span>
          <div>
            <div className="font-hero text-[26px] font-semibold leading-none tabular-nums">{elo ?? "—"}</div>
            <div className="mt-1 text-[11px] text-ink-faint">{t("lk.elo")}</div>
          </div>
        </div>
      </div>
      {(p.leetify?.ranks.wingman || p.leetify?.ranks.competitive?.length) && (
        <div>
          <div className="tag-label">{t("lk.mapRanks")}</div>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {p.leetify?.ranks.competitive
              ?.filter((c) => c.rank)
              .slice(0, 8)
              .map((c) => (
                <span key={c.map} className="rounded-full bg-ink/[0.05] px-2.5 py-1 text-[11px]">
                  <b className="font-semibold">{mapName(c.map)}</b> · {compRankName(c.rank)}
                </span>
              ))}
            {p.leetify?.ranks.wingman ? (
              <span className="rounded-full bg-ink/[0.05] px-2.5 py-1 text-[11px]">
                <b className="font-semibold">{t("lk.wingman")}</b> · {compRankName(p.leetify.ranks.wingman)}
              </span>
            ) : null}
          </div>
        </div>
      )}
    </Card>
  );
}

function BanRow({ label, bad, value }: { label: string; bad: boolean; value: ReactNode }) {
  return (
    <li className="flex items-center justify-between gap-3 rounded-xl bg-ink/[0.03] px-3 py-2.5 text-[13px]">
      <span className="flex items-center gap-2">
        {bad ? <ShieldX size={15} className="text-bad" /> : <ShieldCheck size={15} className="text-ok" />}
        {label}
      </span>
      <span className={cn("font-medium", bad ? "text-bad" : "text-ink-muted")}>{value}</span>
    </li>
  );
}

function BansCard({ p }: { p: Player }) {
  const t = useT();
  const b = p.bans;
  const activeFaceit = p.faceit?.bans?.filter((x) => x.active) ?? [];
  const ago = b?.daysSinceLast ? ` · ${t("lk.daysAgo", { n: b.daysSinceLast })}` : "";
  return (
    <Card className="h-full" inner="p-5">
      <div className="tag-label">{t("lk.bans")}</div>
      <ul className="mt-3 space-y-1.5">
        <BanRow label={t("lk.vac")} bad={!!b?.vacCount} value={b?.vacCount ? `${b.vacCount}${ago}` : t("lk.clean")} />
        <BanRow label={t("lk.gameBans")} bad={!!b?.gameBans} value={b?.gameBans ? `${b.gameBans}${ago}` : p.steam?.source === "xml" ? "—" : t("lk.clean")} />
        <BanRow label={t("lk.community")} bad={!!b?.community} value={b?.community ? "!" : t("lk.clean")} />
        <BanRow label={t("lk.trade")} bad={!!b && b.economy !== "none"} value={b && b.economy !== "none" ? b.economy : t("lk.clean")} />
        {p.faceitEnabled && (
          <BanRow
            label={t("lk.faceitBans")}
            bad={!!p.faceit?.bans?.length}
            value={p.faceit?.bans?.length ? `${p.faceit.bans.length}${activeFaceit.length ? ` · ${t("lk.active")}` : ""}` : p.faceit ? t("lk.clean") : "—"}
          />
        )}
      </ul>
      {p.faceit?.bans?.length ? (
        <ul className="mt-3 space-y-1 text-[12px] text-ink-muted">
          {p.faceit.bans.slice(0, 4).map((x, i) => (
            <li key={i} className="flex items-center gap-2">
              <ShieldAlert size={12} className={x.active ? "text-bad" : "text-ink-faint"} />
              {x.reason} · {x.startsAt?.slice(0, 10)}
              {x.endsAt ? ` → ${x.endsAt.slice(0, 10)}` : ""}
            </li>
          ))}
        </ul>
      ) : null}
      {p.steam?.source === "xml" && <p className="mt-3 text-[11px] text-ink-faint">{t("lk.noGameBanData")}</p>}
    </Card>
  );
}

function Stat({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="rounded-2xl bg-ink/[0.03] p-3">
      <div className="tag-label !text-[10px]">{label}</div>
      <div className="mt-1.5 font-hero text-[22px] font-semibold leading-none tabular-nums">{value}</div>
    </div>
  );
}

function FaceitCard({ p }: { p: Player }) {
  const t = useT();
  const lang = useLang();
  const f = p.faceit;
  if (!f)
    return (
      <Card className="h-full" inner="p-5">
        <CardHeader className="!p-0" title="FACEIT" />
        <p className="mt-3 text-[13px] text-ink-faint">{p.faceitEnabled ? t("lk.noFaceit") : t("lk.faceitOff")}</p>
      </Card>
    );
  const L = f.lifetime;
  return (
    <Card className="h-full" inner="p-5">
      <div className="flex flex-wrap items-center gap-3">
        {f.avatar && <img src={f.avatar} alt="" referrerPolicy="no-referrer" className="h-9 w-9 rounded-xl object-cover" />}
        <div className="min-w-0">
          <div className="tag-label !text-[10px]">FACEIT</div>
          <button onClick={() => openExternal(f.url)} className="flex items-center gap-1.5 font-display text-[17px] font-semibold hover:text-accent">
            {f.nickname} <ExternalLink size={13} />
          </button>
        </div>
        {f.region && <span className="ml-auto rounded-full bg-ink/[0.05] px-2.5 py-1 font-mono text-[11px]">{f.region}</span>}
      </div>
      <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-5">
        <Stat label={t("lk.matches")} value={L.matches?.toLocaleString(lang) ?? "—"} />
        <Stat label={t("lk.winrate")} value={L.winRate !== undefined ? `${L.winRate}%` : "—"} />
        <Stat label={t("lk.kd")} value={fmtNum(L.kd)} />
        <Stat label={t("lk.hs")} value={L.hs !== undefined ? `${L.hs}%` : "—"} />
        <Stat label={t("lk.adr")} value={L.adr !== undefined ? fmtNum(L.adr, 0) : "—"} />
      </div>
      {L.recentResults?.length > 0 && (
        <div className="mt-4 flex items-center gap-1">
          {L.recentResults.map((w, i) => (
            <span key={i} className={cn("grid h-6 w-6 place-items-center rounded-md text-[10px] font-bold", w ? "bg-ok/15 text-ok" : "bg-bad/15 text-bad")}>
              {w ? t("lk.win") : t("lk.loss")}
            </span>
          ))}
        </div>
      )}
      {f.matches.length > 0 && (
        <div className="mt-5 overflow-x-auto">
          <div className="tag-label mb-2">{t("lk.lastMatches")}</div>
          <table className="w-full min-w-[520px] text-[13px]">
            <thead>
              <tr className="text-left text-[11px] text-ink-faint">
                <th className="py-1.5 font-medium">{t("lk.map")}</th>
                <th className="py-1.5 font-medium">{t("lk.score")}</th>
                <th className="py-1.5 font-medium">K / D / A</th>
                <th className="py-1.5 font-medium">{t("lk.kd")}</th>
                <th className="py-1.5 font-medium">{t("lk.adr")}</th>
                <th className="py-1.5 font-medium">{t("lk.hs")}</th>
                <th className="py-1.5 text-right font-medium">{t("lk.when")}</th>
              </tr>
            </thead>
            <tbody>
              {f.matches.slice(0, 10).map((m) => (
                <tr key={m.id} className="border-t border-line">
                  <td className="py-2">
                    <span className={cn("mr-2 inline-block h-2 w-2 rounded-full", m.win ? "bg-ok" : "bg-bad")} />
                    {mapName(m.map)}
                  </td>
                  <td className="py-2 font-mono text-[12px]">{m.score}</td>
                  <td className="py-2 font-mono text-[12px]">
                    {m.kills ?? "—"} / {m.deaths ?? "—"} / {m.assists ?? "—"}
                  </td>
                  <td className={cn("py-2 font-mono text-[12px]", (m.kd ?? 0) >= 1 ? "text-ok" : "text-bad")}>{fmtNum(m.kd)}</td>
                  <td className="py-2 font-mono text-[12px]">{fmtNum(m.adr, 0)}</td>
                  <td className="py-2 font-mono text-[12px]">{m.hs ?? "—"}%</td>
                  <td className="py-2 text-right text-[12px] text-ink-faint">{m.at ? fmtDate(m.at, lang) : ""}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}

function FaceitMaps({ p }: { p: Player }) {
  const t = useT();
  const maps = p.faceit?.maps ?? [];
  if (!maps.length) return null;
  return (
    <Card className="h-full" inner="p-5">
      <div className="tag-label">FACEIT · {t("lk.byMap")}</div>
      <ul className="mt-3 space-y-2.5">
        {maps.slice(0, 9).map((m) => (
          <li key={m.map}>
            <div className="flex items-baseline justify-between text-[13px]">
              <span className="font-medium">{mapName(m.map)}</span>
              <span className="font-mono text-[11px] text-ink-faint">
                {m.matches} · {m.winRate ?? "—"}% · K/D {fmtNum(m.kd)}
              </span>
            </div>
            <ProgressBar className="mt-1" value={(m.winRate ?? 0) / 100} tone={(m.winRate ?? 0) >= 50 ? "ok" : "t"} />
          </li>
        ))}
      </ul>
    </Card>
  );
}

function LeetifyCard({ p }: { p: Player }) {
  const t = useT();
  const lang = useLang();
  const l = p.leetify;
  if (!l)
    return (
      <Card inner="p-5">
        <div className="tag-label">{t("lk.leetify")}</div>
        <p className="mt-3 text-[13px] text-ink-faint">{t("lk.noLeetify")}</p>
      </Card>
    );
  const bars: [UIKey, number | undefined][] = [
    ["lk.r.aim", l.rating.aim],
    ["lk.r.utility", l.rating.utility],
    ["lk.r.positioning", l.rating.positioning],
  ];
  const signed: [UIKey, number | undefined][] = [
    ["lk.r.clutch", l.rating.clutch],
    ["lk.r.opening", l.rating.opening],
    ["lk.r.ct", l.rating.ct],
    ["lk.r.t", l.rating.t],
  ];
  const stats: [UIKey, string][] = [
    ["lk.s.reaction", l.stats.reactionMs ? `${Math.round(l.stats.reactionMs)} ms` : "—"],
    ["lk.s.head", fmtPct(l.stats.headAccuracy)],
    ["lk.s.preaim", l.stats.preaim !== undefined ? `${l.stats.preaim.toFixed(1)}°` : "—"],
    ["lk.s.spray", fmtPct(l.stats.sprayAccuracy)],
    ["lk.s.strafe", fmtPct(l.stats.counterStrafe)],
    ["lk.s.flashKill", fmtNum(l.stats.flashLeadingToKill)],
    ["lk.s.he", fmtNum(l.stats.heDamage, 1)],
  ];
  return (
    <Card inner="p-5">
      <div className="flex flex-wrap items-center gap-3">
        <div className="tag-label">{t("lk.leetify")}</div>
        <span className="text-[12px] text-ink-faint">
          {l.totalMatches?.toLocaleString(lang)} {t("lk.matches").toLowerCase()} · {t("lk.winrate").toLowerCase()} {fmtPct(l.winRate)}
        </span>
        <button onClick={() => openExternal(l.url)} className="ml-auto flex items-center gap-1 text-[12px] text-ink-muted hover:text-accent">
          {t("lk.open", { site: "Leetify" })} <ExternalLink size={11} />
        </button>
      </div>
      <div className="mt-4 grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="space-y-3">
          {bars.map(([k, v]) => (
            <div key={k}>
              <div className="flex items-baseline justify-between text-[13px]">
                <span>{t(k)}</span>
                <span className="font-hero text-[18px] font-semibold tabular-nums">{v !== undefined ? Math.round(v) : "—"}</span>
              </div>
              <ProgressBar className="mt-1" value={(v ?? 0) / 100} />
            </div>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-2">
          {signed.map(([k, v]) => (
            <div key={k} className="rounded-2xl bg-ink/[0.03] p-3">
              <div className="text-[11px] text-ink-faint">{t(k)}</div>
              <div className={cn("mt-1 font-hero text-[20px] font-semibold tabular-nums", (v ?? 0) >= 0 ? "text-ok" : "text-bad")}>{fmtLeetRating(v)}</div>
            </div>
          ))}
        </div>
        <ul className="space-y-1.5">
          {stats.map(([k, v]) => (
            <li key={k} className="flex items-center justify-between rounded-xl bg-ink/[0.03] px-3 py-2 text-[13px]">
              <span className="text-ink-muted">{t(k)}</span>
              <span className="font-mono font-medium">{v}</span>
            </li>
          ))}
        </ul>
      </div>
      {l.recent.length > 0 && (
        <div className="mt-5 flex flex-wrap gap-2">
          {l.recent.map((m) => (
            <span key={m.id} className={cn("rounded-xl px-3 py-1.5 text-[12px] ring-1 ring-inset", m.outcome === "win" ? "bg-ok/10 ring-ok/25" : m.outcome === "loss" ? "bg-bad/10 ring-bad/25" : "bg-ink/[0.04] ring-line")}>
              <b className="font-semibold">{mapName(m.map)}</b> {Array.isArray(m.score) ? m.score.join(":") : ""} · {fmtLeetRating(m.rating)}
            </span>
          ))}
        </div>
      )}
    </Card>
  );
}

function CopyRow({ label, value }: { label: string; value: string }) {
  const t = useT();
  const [ok, setOk] = useState(false);
  return (
    <li className="flex items-center justify-between gap-3 rounded-xl bg-ink/[0.03] px-3 py-2">
      <span className="w-20 shrink-0 text-[12px] text-ink-faint">{label}</span>
      <span className="min-w-0 flex-1 truncate font-mono text-[12px]">{value}</span>
      <button
        onClick={() => {
          void navigator.clipboard?.writeText(value);
          setOk(true);
          setTimeout(() => setOk(false), 1200);
        }}
        className="grid h-7 w-7 place-items-center rounded-full text-ink-faint transition hover:bg-ink/[0.06] hover:text-ink"
        aria-label={ok ? t("lk.copied") : t("lk.copy")}
      >
        {ok ? <Check size={13} className="text-ok" /> : <Copy size={13} />}
      </button>
    </li>
  );
}

function IdsCard({ p }: { p: Player }) {
  const t = useT();
  return (
    <Card inner="p-5">
      <div className="tag-label">{t("lk.ids")}</div>
      <ul className="mt-3 space-y-1.5">
        <CopyRow label="SteamID64" value={p.ids.steam64} />
        <CopyRow label="SteamID3" value={p.ids.steam3} />
        <CopyRow label="SteamID" value={p.ids.steam2} />
        <CopyRow label="URL" value={p.ids.profileUrl} />
      </ul>
    </Card>
  );
}
