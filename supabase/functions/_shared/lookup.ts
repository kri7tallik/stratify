// Player lookup core: resolve any Steam / FACEIT identifier → Steam64, then gather
// public data from the Steam Web API (or the public XML profile when no key is set),
// the FACEIT Data API and the Leetify public API, and compute a trust *estimate*.
// Pure TypeScript with global fetch — runs on Deno (Edge Functions) and Node (tests).

export interface Keys {
  steam?: string;
  faceit?: string;
  leetify?: string;
}

const STEAM64_BASE = 76561197960265728n;
const STEAM64_RE = /^7656119\d{10}$/;
const TIMEOUT = 8000;

export class LookupError extends Error {
  constructor(public code: "bad_query" | "not_found" | "upstream", message: string) {
    super(message);
  }
}

async function get(url: string, init: RequestInit = {}): Promise<Response> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), TIMEOUT);
  try {
    return await fetch(url, { ...init, signal: ctrl.signal, headers: { "User-Agent": "STRATIFY/1.0 (+https://kri7tallik.github.io/stratify/)", ...(init.headers ?? {}) } });
  } finally {
    clearTimeout(t);
  }
}

async function getJson<T = any>(url: string, init: RequestInit = {}): Promise<T | null> {
  const r = await get(url, init);
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`HTTP ${r.status} ${new URL(url).host}`);
  return (await r.json()) as T;
}

// ── ID parsing ─────────────────────────────────────────────────────────────────────

export type ParsedQuery =
  | { kind: "steam64"; value: string }
  | { kind: "vanity"; value: string }
  | { kind: "faceit"; value: string }
  | { kind: "word"; value: string };

export function parseQuery(raw: string): ParsedQuery {
  const q = raw.trim().replace(/^<|>$/g, "");
  if (!q || q.length > 200) throw new LookupError("bad_query", "empty or too long query");

  let m = q.match(/7656119\d{10}/);
  if (m) return { kind: "steam64", value: m[0] };

  m = q.match(/\[?U:1:(\d+)\]?/i);
  if (m) return { kind: "steam64", value: (STEAM64_BASE + BigInt(m[1])).toString() };

  m = q.match(/STEAM_[0-5]:([01]):(\d+)/i);
  if (m) return { kind: "steam64", value: (STEAM64_BASE + BigInt(m[2]) * 2n + BigInt(m[1])).toString() };

  m = q.match(/steamcommunity\.com\/id\/([^/?#\s]+)/i);
  if (m) return { kind: "vanity", value: decodeURIComponent(m[1]) };

  m = q.match(/faceit\.com\/(?:[a-z]{2}(?:-[a-z]{2})?\/)?players?\/([^/?#\s]+)/i);
  if (m) return { kind: "faceit", value: decodeURIComponent(m[1]) };

  if (/^\d+$/.test(q) && q.length <= 10) return { kind: "steam64", value: (STEAM64_BASE + BigInt(q)).toString() }; // account id
  if (/^[\w.\-]{2,64}$/.test(q)) return { kind: "word", value: q };
  throw new LookupError("bad_query", "unrecognised identifier");
}

export function steamIds(steam64: string) {
  const acc = BigInt(steam64) - STEAM64_BASE;
  return {
    steam64,
    steam3: `[U:1:${acc}]`,
    steam2: `STEAM_1:${acc % 2n}:${acc / 2n}`,
    accountId: acc.toString(),
    profileUrl: `https://steamcommunity.com/profiles/${steam64}`,
  };
}

// ── Steam ──────────────────────────────────────────────────────────────────────────

function xmlTag(xml: string, tag: string): string | undefined {
  const m = xml.match(new RegExp(`<${tag}>(?:<!\\[CDATA\\[)?([\\s\\S]*?)(?:\\]\\]>)?</${tag}>`));
  return m ? m[1].trim() : undefined;
}

async function steamXml(path: string): Promise<string | null> {
  const r = await get(`https://steamcommunity.com/${path}/?xml=1`);
  if (!r.ok) return null;
  const t = await r.text();
  if (t.includes("<error>")) return null;
  return t;
}

export async function resolveVanity(vanity: string, keys: Keys): Promise<string | null> {
  if (keys.steam) {
    const j = await getJson<any>(`https://api.steampowered.com/ISteamUser/ResolveVanityURL/v1/?key=${keys.steam}&vanityurl=${encodeURIComponent(vanity)}`);
    if (j?.response?.success === 1) return j.response.steamid;
    return null;
  }
  const xml = await steamXml(`id/${encodeURIComponent(vanity)}`);
  return xml ? xmlTag(xml, "steamID64") ?? null : null;
}

export interface SteamData {
  name: string;
  avatar: string;
  profileUrl: string;
  country?: string;
  realName?: string;
  createdAt?: string; // ISO
  visibility: "public" | "private" | "friends" | "unknown";
  limited?: boolean;
  level?: number;
  cs2Hours?: number;
  cs2Hours2w?: number;
  friends?: number;
  lastSeen?: string;
  online?: boolean;
  source: "api" | "xml";
}

export interface BanData {
  vac: boolean;
  vacCount: number;
  gameBans: number;
  daysSinceLast: number;
  community: boolean;
  economy: string;
}

async function steamViaApi(steam64: string, key: string): Promise<{ steam: SteamData; bans: BanData } | null> {
  const base = "https://api.steampowered.com";
  const [sum, bans, level, games, friends] = await Promise.allSettled([
    getJson<any>(`${base}/ISteamUser/GetPlayerSummaries/v2/?key=${key}&steamids=${steam64}`),
    getJson<any>(`${base}/ISteamUser/GetPlayerBans/v1/?key=${key}&steamids=${steam64}`),
    getJson<any>(`${base}/IPlayerService/GetSteamLevel/v1/?key=${key}&steamid=${steam64}`),
    getJson<any>(`${base}/IPlayerService/GetOwnedGames/v1/?key=${key}&steamid=${steam64}&include_played_free_games=1&appids_filter[0]=730`),
    getJson<any>(`${base}/ISteamUser/GetFriendList/v1/?key=${key}&steamid=${steam64}&relationship=friend`),
  ]);
  const p = sum.status === "fulfilled" ? sum.value?.response?.players?.[0] : undefined;
  if (!p) {
    if (sum.status === "rejected") throw sum.reason;
    return null;
  }
  const b = bans.status === "fulfilled" ? bans.value?.players?.[0] : undefined;
  const g = games.status === "fulfilled" ? games.value?.response?.games?.find((x: any) => x.appid === 730) : undefined;
  const vis = p.communityvisibilitystate === 3 ? "public" : p.communityvisibilitystate === 1 ? "private" : "friends";
  return {
    steam: {
      name: p.personaname,
      avatar: p.avatarfull,
      profileUrl: p.profileurl,
      country: p.loccountrycode,
      realName: p.realname,
      createdAt: p.timecreated ? new Date(p.timecreated * 1000).toISOString() : undefined,
      visibility: vis,
      level: level.status === "fulfilled" ? level.value?.response?.player_level : undefined,
      cs2Hours: g ? Math.round(g.playtime_forever / 60) : undefined,
      cs2Hours2w: g?.playtime_2weeks !== undefined ? Math.round(g.playtime_2weeks / 60) : g ? 0 : undefined,
      friends: friends.status === "fulfilled" ? friends.value?.friendslist?.friends?.length : undefined,
      lastSeen: p.lastlogoff ? new Date(p.lastlogoff * 1000).toISOString() : undefined,
      online: p.personastate > 0,
      source: "api",
    },
    bans: {
      vac: !!b?.VACBanned,
      vacCount: b?.NumberOfVACBans ?? 0,
      gameBans: b?.NumberOfGameBans ?? 0,
      daysSinceLast: b?.DaysSinceLastBan ?? 0,
      community: !!b?.CommunityBanned,
      economy: b?.EconomyBan ?? "none",
    },
  };
}

const MONTHS: Record<string, number> = { january: 0, february: 1, march: 2, april: 3, may: 4, june: 5, july: 6, august: 7, september: 8, october: 9, november: 10, december: 11 };

function parseMemberSince(s?: string): string | undefined {
  // "October 15, 2012" or "15 October 2012"
  if (!s) return;
  const m = s.match(/([A-Za-z]+)\s+(\d{1,2}),\s*(\d{4})/) || s.match(/(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})/);
  if (!m) return;
  const [mon, day] = /\d/.test(m[1]) ? [m[2], m[1]] : [m[1], m[2]];
  const mi = MONTHS[mon.toLowerCase()];
  if (mi === undefined) return;
  return new Date(Date.UTC(+m[3], mi, +day)).toISOString();
}

async function steamViaXml(steam64: string): Promise<{ steam: SteamData; bans: BanData } | null> {
  const xml = await steamXml(`profiles/${steam64}`);
  if (!xml) return null;
  const priv = xmlTag(xml, "privacyState");
  const games = [...xml.matchAll(/<mostPlayedGame>([\s\S]*?)<\/mostPlayedGame>/g)].map((m) => m[1]);
  const cs = games.find((g) => /Counter-Strike 2|Counter-Strike: Global Offensive/i.test(xmlTag(g, "gameName") ?? ""));
  const hours = cs ? Number((xmlTag(cs, "hoursOnRecord") ?? "").replace(/,/g, "")) : undefined;
  return {
    steam: {
      name: xmlTag(xml, "steamID") ?? steam64,
      avatar: xmlTag(xml, "avatarFull") ?? "",
      profileUrl: `https://steamcommunity.com/profiles/${steam64}`,
      realName: xmlTag(xml, "realname") || undefined,
      createdAt: parseMemberSince(xmlTag(xml, "memberSince")),
      visibility: priv === "public" ? "public" : priv === "private" ? "private" : priv === "friendsonly" ? "friends" : "unknown",
      limited: xmlTag(xml, "isLimitedAccount") === "1",
      cs2Hours: Number.isFinite(hours) ? Math.round(hours!) : undefined,
      online: xmlTag(xml, "onlineState") === "online" || xmlTag(xml, "onlineState") === "in-game",
      source: "xml",
    },
    bans: {
      vac: xmlTag(xml, "vacBanned") === "1",
      vacCount: xmlTag(xml, "vacBanned") === "1" ? 1 : 0,
      gameBans: 0,
      daysSinceLast: 0,
      community: false,
      economy: (xmlTag(xml, "tradeBanState") ?? "None").toLowerCase(),
    },
  };
}

export async function fetchSteam(steam64: string, keys: Keys) {
  if (keys.steam) {
    try {
      const r = await steamViaApi(steam64, keys.steam);
      if (r) return r;
    } catch {
      /* fall back to XML */
    }
  }
  return steamViaXml(steam64);
}

export interface FaceitMap { map: string; matches: number; winRate?: number; kd?: number; adr?: number }
export interface FaceitMatch { id: string; map: string; win: boolean; score?: string; kills?: number; deaths?: number; assists?: number; kd?: number; adr?: number; hs?: number; at?: string }
export interface FaceitBan { reason: string; startsAt?: string; endsAt: string | null; active: boolean }
export interface LeetComp { map: string; rank?: number }
export interface LeetRecent { id: string; at?: string; source?: string; outcome?: string; map: string; rating?: number; score?: number[]; rank?: number }
export interface LeetBan { platform: string; nickname?: string; since?: string }

// ── FACEIT ─────────────────────────────────────────────────────────────────────────

const FACEIT = "https://open.faceit.com/data/v4";

function num(v: unknown): number | undefined {
  if (v === undefined || v === null || v === "") return;
  const n = typeof v === "number" ? v : Number(String(v).replace(",", "."));
  return Number.isFinite(n) ? n : undefined;
}

export async function faceitByNickname(nick: string, keys: Keys): Promise<any | null> {
  if (!keys.faceit) return null;
  return getJson(`${FACEIT}/players?nickname=${encodeURIComponent(nick)}`, { headers: { Authorization: `Bearer ${keys.faceit}` } });
}

export async function fetchFaceit(steam64: string, keys: Keys) {
  if (!keys.faceit) return { disabled: true as const };
  const h = { headers: { Authorization: `Bearer ${keys.faceit}` } };
  let p = await getJson<any>(`${FACEIT}/players?game=cs2&game_player_id=${steam64}`, h);
  if (!p) p = await getJson<any>(`${FACEIT}/players?game=csgo&game_player_id=${steam64}`, h);
  if (!p) return null;
  const id = p.player_id;
  const [life, recent, bans] = await Promise.allSettled([
    getJson<any>(`${FACEIT}/players/${id}/stats/cs2`, h),
    getJson<any>(`${FACEIT}/players/${id}/games/cs2/stats?limit=20`, h),
    getJson<any>(`${FACEIT}/players/${id}/bans?limit=20`, h),
  ]);
  const g = p.games?.cs2 ?? {};
  const L = life.status === "fulfilled" ? life.value?.lifetime ?? {} : {};
  const segments = life.status === "fulfilled" ? life.value?.segments ?? [] : [];
  const maps = segments
    .filter((s: any) => s.type === "Map" && (!s.mode || s.mode === "5v5"))
    .map((s: any) => ({
      map: String(s.label).replace(/^de_/, ""),
      matches: num(s.stats?.Matches) ?? 0,
      winRate: num(s.stats?.["Win Rate %"]),
      kd: num(s.stats?.["Average K/D Ratio"]),
      adr: num(s.stats?.ADR),
    }))
    .filter((m: any) => m.matches > 0)
    .sort((a: any, b: any) => b.matches - a.matches)
    .slice(0, 12) as FaceitMap[];
  const matches = recent.status === "fulfilled"
    ? (recent.value?.items ?? []).map((it: any) => {
        const s = it.stats ?? {};
        return {
          id: s["Match Id"],
          map: String(s.Map ?? "").replace(/^de_/, ""),
          win: String(s.Result) === "1",
          score: s.Score,
          kills: num(s.Kills),
          deaths: num(s.Deaths),
          assists: num(s.Assists),
          kd: num(s["K/D Ratio"]),
          adr: num(s.ADR),
          hs: num(s["Headshots %"]),
          at: num(s["Match Finished At"]) ? new Date(num(s["Match Finished At"])!).toISOString() : s["Created At"],
        };
      }) as FaceitMatch[]
    : [];
  const now = Date.now();
  const banList = bans.status === "fulfilled"
    ? (bans.value?.items ?? []).map((b: any) => ({
        reason: b.reason ?? b.type ?? "ban",
        startsAt: b.starts_at,
        endsAt: b.ends_at ?? null,
        active: !b.ends_at || Date.parse(b.ends_at) > now,
      })) as FaceitBan[]
    : [];
  return {
    id,
    nickname: p.nickname as string,
    avatar: p.avatar as string,
    country: p.country as string,
    url: `https://www.faceit.com/en/players/${encodeURIComponent(p.nickname)}`,
    level: num(g.skill_level),
    elo: num(g.faceit_elo),
    region: g.region as string | undefined,
    verified: !!p.verified,
    memberSince: p.activated_at as string | undefined,
    lifetime: {
      matches: num(L.Matches),
      winRate: num(L["Win Rate %"]),
      kd: num(L["Average K/D Ratio"]),
      hs: num(L["Average Headshots %"]),
      adr: num(L.ADR),
      longestStreak: num(L["Longest Win Streak"]),
      recentResults: (L["Recent Results"] ?? []).map((r: unknown) => String(r) === "1") as boolean[],
    },
    maps,
    matches,
    bans: banList,
  };
}

// ── Leetify ────────────────────────────────────────────────────────────────────────

export async function fetchLeetify(steam64: string, keys: Keys) {
  const headers: Record<string, string> = {};
  if (keys.leetify) headers._leetify_key = keys.leetify;
  const p = await getJson<any>(`https://api-public.cs-prod.leetify.com/v3/profile?steam64_id=${steam64}`, { headers });
  if (!p) return null;
  const st = p.stats ?? {};
  return {
    name: p.name as string,
    url: `https://leetify.com/app/profile/${steam64}`,
    winRate: num(p.winrate),
    totalMatches: num(p.total_matches),
    firstMatch: p.first_match_date as string | undefined,
    ranks: {
      premier: num(p.ranks?.premier),
      leetify: num(p.ranks?.leetify),
      faceit: num(p.ranks?.faceit),
      faceitElo: num(p.ranks?.faceit_elo),
      wingman: num(p.ranks?.wingman),
      renown: num(p.ranks?.renown),
      competitive: (p.ranks?.competitive ?? []).map((c: any) => ({ map: String(c.map_name).replace(/^de_/, ""), rank: num(c.rank) })) as LeetComp[],
    },
    rating: {
      aim: num(p.rating?.aim),
      positioning: num(p.rating?.positioning),
      utility: num(p.rating?.utility),
      clutch: num(p.rating?.clutch),
      opening: num(p.rating?.opening),
      ct: num(p.rating?.ct_leetify),
      t: num(p.rating?.t_leetify),
    },
    stats: {
      headAccuracy: num(st.accuracy_head),
      spottedAccuracy: num(st.accuracy_enemy_spotted),
      sprayAccuracy: num(st.spray_accuracy),
      reactionMs: num(st.reaction_time_ms),
      preaim: num(st.preaim),
      counterStrafe: num(st.counter_strafing_good_shots_ratio),
      flashLeadingToKill: num(st.flashbang_leading_to_kill),
      flashHitFoeAvgDuration: num(st.flashbang_hit_foe_avg_duration),
      heDamage: num(st.he_foes_damage_avg),
      utilityOnDeath: num(st.utility_on_death_avg),
      tradeKillSuccess: num(st.trade_kills_success_percentage),
    },
    recent: (p.recent_matches ?? []).slice(0, 10).map((m: any) => ({
      id: m.id,
      at: m.finished_at,
      source: m.data_source,
      outcome: m.outcome,
      map: String(m.map_name).replace(/^de_/, ""),
      rating: num(m.leetify_rating),
      score: m.score,
      rank: num(m.rank),
    })) as LeetRecent[],
    bans: (p.bans ?? []).map((b: any) => ({ platform: b.platform, nickname: b.platform_nickname, since: b.banned_since })) as LeetBan[],
  };
}

// ── Trust estimate ─────────────────────────────────────────────────────────────────

export interface TrustFactor {
  key: string; // i18n key on the client, e.g. "vac", "age_old"
  impact: number; // points added (+) or removed (−)
  value?: string | number;
}

export function trustEstimate(d: {
  steam?: SteamData | null;
  bans?: BanData | null;
  faceit?: any;
  leetify?: any;
}) {
  const f: TrustFactor[] = [];
  const add = (key: string, impact: number, value?: string | number) => f.push({ key, impact, value });
  const { steam, bans, faceit, leetify } = d;

  if (bans) {
    if (bans.vacCount > 0) add("vac", bans.daysSinceLast && bans.daysSinceLast > 1825 ? -30 : -45, bans.vacCount);
    if (bans.gameBans > 0) add("game_ban", bans.daysSinceLast && bans.daysSinceLast > 1825 ? -25 : -35, bans.gameBans);
    if (bans.community) add("community_ban", -10);
    if (bans.economy && bans.economy !== "none") add("trade_ban", -8, bans.economy);
    if (!bans.vacCount && !bans.gameBans && !bans.community) add(steam?.source === "xml" ? "no_vac" : "no_bans", steam?.source === "xml" ? 4 : 6);
  }
  const activeFaceitBan = faceit && !("disabled" in faceit) && faceit.bans?.some((b: any) => b.active);
  if (activeFaceitBan) add("faceit_ban_active", -30);
  else if (faceit && !("disabled" in faceit) && faceit.bans?.length) add("faceit_ban_past", -10, faceit.bans.length);
  if (leetify?.bans?.length) add("leetify_ban", -15, leetify.bans.length);

  if (steam) {
    if (steam.createdAt) {
      const years = (Date.now() - Date.parse(steam.createdAt)) / (365.25 * 864e5);
      const y = Math.round(years * 10) / 10;
      if (years < 0.1) add("age_new", -15, y);
      else if (years < 1) add("age_young", -8, y);
      else if (years >= 10) add("age_veteran", 12, y);
      else if (years >= 5) add("age_old", 8, y);
      else if (years >= 2) add("age_ok", 3, y);
    }
    if (steam.level !== undefined) {
      if (steam.level === 0) add("level_zero", -6, 0);
      else if (steam.level >= 30) add("level_high", 6, steam.level);
      else if (steam.level >= 10) add("level_mid", 3, steam.level);
    }
    if (steam.cs2Hours !== undefined) {
      if (steam.cs2Hours < 100) add("hours_low", -8, steam.cs2Hours);
      else if (steam.cs2Hours >= 3000) add("hours_high", 8, steam.cs2Hours);
      else if (steam.cs2Hours >= 1000) add("hours_mid", 5, steam.cs2Hours);
    } else if (steam.visibility === "public") add("hours_hidden", -3);
    if (steam.visibility === "private") add("private", -8);
    if (steam.limited) add("limited", -10);
    if (steam.friends !== undefined && steam.friends < 5) add("few_friends", -4, steam.friends);
  }

  if (faceit && !("disabled" in faceit)) {
    const m = faceit.lifetime?.matches ?? 0;
    if (m >= 500) add("faceit_veteran", 6, m);
    else if (m >= 100) add("faceit_active", 3, m);
    if (faceit.verified) add("faceit_verified", 4);
  }
  if (leetify?.totalMatches >= 300) add("leetify_history", 3, leetify.totalMatches);

  // Smurf-style signal: new or low-hours account with a high skill level
  const young = steam?.createdAt && Date.now() - Date.parse(steam.createdAt) < 365 * 864e5;
  const lowHours = steam?.cs2Hours !== undefined && steam.cs2Hours < 300;
  const highSkill = (faceit && !("disabled" in faceit) && (faceit.level ?? 0) >= 8) || (leetify?.ranks?.premier ?? 0) >= 20000;
  if ((young || lowHours) && highSkill) add("smurf_signal", -10);

  const score = Math.max(1, Math.min(99, Math.round(60 + f.reduce((a, x) => a + x.impact, 0))));
  const level = score >= 80 ? "high" : score >= 60 ? "normal" : score >= 40 ? "low" : "very_low";
  f.sort((a, b) => Math.abs(b.impact) - Math.abs(a.impact));
  return { score, level, factors: f };
}

// ── Orchestration ──────────────────────────────────────────────────────────────────

export async function resolveSteam64(raw: string, keys: Keys): Promise<string> {
  const q = parseQuery(raw);
  if (q.kind === "steam64") return q.value;
  if (q.kind === "vanity") {
    const id = await resolveVanity(q.value, keys);
    if (id) return id;
    throw new LookupError("not_found", "steam profile not found");
  }
  if (q.kind === "faceit") {
    const p = await faceitByNickname(q.value, keys);
    const id = p?.games?.cs2?.game_player_id ?? p?.games?.csgo?.game_player_id;
    if (id && STEAM64_RE.test(id)) return id;
    throw new LookupError("not_found", "faceit player not found");
  }
  // plain word: Steam custom URL first, then FACEIT nickname
  const v = await resolveVanity(q.value, keys).catch(() => null);
  if (v) return v;
  const p = await faceitByNickname(q.value, keys).catch(() => null);
  const id = p?.games?.cs2?.game_player_id ?? p?.games?.csgo?.game_player_id;
  if (id && STEAM64_RE.test(id)) return id;
  throw new LookupError("not_found", "player not found");
}

function errMsg(e: unknown) {
  return e instanceof Error ? e.message : String(e);
}

export async function lookupPlayer(steam64: string, keys: Keys) {
  const [steamR, faceitR, leetR] = await Promise.allSettled([fetchSteam(steam64, keys), fetchFaceit(steam64, keys), fetchLeetify(steam64, keys)]);
  const steam = steamR.status === "fulfilled" ? steamR.value : null;
  const faceit = faceitR.status === "fulfilled" ? faceitR.value : null;
  const leetify = leetR.status === "fulfilled" ? leetR.value : null;
  if (!steam && !faceit && !leetify && steamR.status === "fulfilled") throw new LookupError("not_found", "steam profile not found");
  const errors: Record<string, string> = {};
  if (steamR.status === "rejected") errors.steam = errMsg(steamR.reason);
  if (faceitR.status === "rejected") errors.faceit = errMsg(faceitR.reason);
  if (leetR.status === "rejected") errors.leetify = errMsg(leetR.reason);
  const faceitData = faceit && "disabled" in faceit ? null : faceit;
  return {
    ids: steamIds(steam64),
    steam: steam?.steam ?? null,
    bans: steam?.bans ?? null,
    faceit: faceitData,
    faceitEnabled: !!keys.faceit,
    leetify,
    trust: trustEstimate({ steam: steam?.steam, bans: steam?.bans, faceit: faceitData, leetify }),
    errors,
    fetchedAt: new Date().toISOString(),
  };
}

export type LookupResult = Awaited<ReturnType<typeof lookupPlayer>>;
