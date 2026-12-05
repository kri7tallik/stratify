export const SITE_URL = Deno.env.get("SITE_URL") ?? "https://kri7tallik.github.io/stratify/";

export const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};

export function json(body: unknown, status = 200, extra: Record<string, string> = {}) {
  return new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json; charset=utf-8", ...extra } });
}

/** Server-side key: legacy service_role JWT, or the default key from the new SUPABASE_SECRET_KEYS JSON dictionary. */
export function adminKey(): string {
  const legacy = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (legacy) return legacy;
  try {
    const dict = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") ?? "{}") as Record<string, string>;
    return dict.default ?? Object.values(dict)[0] ?? "";
  } catch {
    return "";
  }
}
