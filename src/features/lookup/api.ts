import type { LookupResult } from "../../../supabase/functions/_shared/lookup";
import { getSupabase } from "@/lib/supabase";

export type { LookupResult };
export type Player = LookupResult & { cached?: boolean };

export class LookupFail extends Error {
  constructor(public code: "offline" | "bad_query" | "not_found" | "rate_limited" | "upstream", message: string = code) {
    super(message);
  }
}

export async function lookupPlayer(q: string, fresh = false): Promise<Player> {
  const sb = getSupabase();
  if (!sb) throw new LookupFail("offline");
  const { data, error } = await sb.functions.invoke("player-lookup", { body: { q, fresh } });
  if (error) {
    const ctx = (error as { context?: Response }).context;
    let body: { error?: string; message?: string } | null = null;
    try {
      body = ctx ? await ctx.json() : null;
    } catch {
      /* not json */
    }
    const raw = body?.error ?? (ctx?.status === 404 ? "not_found" : "upstream");
    const code: LookupFail["code"] = raw === "bad_query" || raw === "not_found" || raw === "rate_limited" ? raw : "upstream";
    throw new LookupFail(code, body?.message ?? error.message);
  }
  return data as Player;
}

// Recent lookups (local, for guests too)
const KEY = "stratify.lookups";
export interface Recent {
  steam64: string;
  name: string;
  avatar: string;
  at: string;
}
export function readRecent(): Recent[] {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "[]") as Recent[];
  } catch {
    return [];
  }
}
export function pushRecent(r: Recent) {
  const list = [r, ...readRecent().filter((x) => x.steam64 !== r.steam64)].slice(0, 12);
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    /* storage full / disabled */
  }
}
export function clearRecent() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
}

/** Saves to the signed-in user's server-side history (no-op for guests). */
export async function saveHistory(userId: string | undefined, r: Recent) {
  const sb = getSupabase();
  if (!sb || !userId) return;
  await sb.from("lookup_history").upsert({ user_id: userId, steam64: r.steam64, name: r.name, avatar: r.avatar, looked_at: r.at });
}
