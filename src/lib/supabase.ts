import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/** Public project config, baked in at build time from .env.production (URL + publishable/anon key are public by design). */
export const SUPABASE_URL = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.replace(/\/$/, "");
const ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

let client: SupabaseClient | null | undefined;

export function getSupabase(): SupabaseClient | null {
  if (client !== undefined) return client;
  client =
    SUPABASE_URL && ANON_KEY
      ? createClient(SUPABASE_URL, ANON_KEY, {
          auth: { persistSession: true, storageKey: "stratify.auth", flowType: "pkce", detectSessionInUrl: true, autoRefreshToken: true },
        })
      : null;
  return client;
}

export const STEAM_SIGNIN_URL = SUPABASE_URL ? `${SUPABASE_URL}/functions/v1/steam-auth` : null;
