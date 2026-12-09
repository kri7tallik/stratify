// GET /functions/v1/player-lookup?q=<steam url | steam64 | [U:1:x] | STEAM_0:x:y | custom url | faceit nick/url>
// Optional: &fresh=1 to bypass the 10-minute cache. Public (no JWT required).
import { createClient } from "npm:@supabase/supabase-js@2";
import { LookupError, lookupPlayer, resolveSteam64, type Keys } from "../_shared/lookup.ts";
import { adminKey, corsFor, json } from "../_shared/http.ts";

const keys: Keys = {
  steam: Deno.env.get("STEAM_API_KEY") || undefined,
  faceit: Deno.env.get("FACEIT_API_KEY") || undefined,
  leetify: Deno.env.get("LEETIFY_API_KEY") || undefined,
};
const admin = createClient(Deno.env.get("SUPABASE_URL")!, adminKey(), { auth: { persistSession: false } });
const TTL_MS = 10 * 60 * 1000;

// Best-effort per-instance rate limit: 40 lookups / minute / IP.
const hits = new Map<string, number[]>();
function limited(ip: string) {
  const now = Date.now();
  const arr = (hits.get(ip) ?? []).filter((t) => now - t < 60_000);
  arr.push(now);
  hits.set(ip, arr);
  if (hits.size > 5000) hits.clear();
  return arr.length > 40;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsFor(req) });
  const url = new URL(req.url);
  const body = req.method === "POST" ? await req.json().catch(() => ({})) : {};
  const q = url.searchParams.get("q") ?? body?.q ?? null;
  const bodyFresh = body?.fresh === true;
  if (!q) return json(req, { error: "bad_query", message: "q is required" }, 400);

  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "?";
  if (limited(ip)) return json(req, { error: "rate_limited", message: "too many lookups, wait a minute" }, 429);

  try {
    const steam64 = await resolveSteam64(String(q), keys);
    const fresh = url.searchParams.get("fresh") === "1" || bodyFresh;

    if (!fresh) {
      const { data } = await admin.from("lookup_cache").select("payload, fetched_at").eq("steam64", steam64).maybeSingle();
      if (data && Date.now() - Date.parse(data.fetched_at) < TTL_MS) return json(req, { ...data.payload, cached: true });
    }

    const result = await lookupPlayer(steam64, keys);
    await admin.from("lookup_cache").upsert({ steam64, payload: result, fetched_at: result.fetchedAt });
    return json(req, { ...result, cached: false });
  } catch (e) {
    if (e instanceof LookupError) return json(req, { error: e.code, message: e.message }, e.code === "bad_query" ? 400 : 404);
    console.error(e);
    return json(req, { error: "upstream", message: e instanceof Error ? e.message : String(e) }, 502);
  }
});
