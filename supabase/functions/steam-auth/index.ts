// "Sign in with Steam" via Steam OpenID 2.0.
//   GET /functions/v1/steam-auth            → redirects the browser to Steam
//   GET /functions/v1/steam-auth?callback=1 → Steam returns here; we verify the assertion
//       with Steam, create or find the Supabase user for that Steam64 ID, mint a one-time
//       login token and redirect back to the site: <SITE_URL>?steam_login=<token_hash>
// The site then calls supabase.auth.verifyOtp({ type: "magiclink", token_hash }).
import { createClient } from "npm:@supabase/supabase-js@2";
import { SITE_URL } from "../_shared/http.ts";
import { fetchSteam, type Keys } from "../_shared/lookup.ts";

const OPENID = "https://steamcommunity.com/openid/login";
const SELF = `${Deno.env.get("SUPABASE_URL")}/functions/v1/steam-auth`;
const keys: Keys = { steam: Deno.env.get("STEAM_API_KEY") || undefined };
const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });

const back = (params: Record<string, string>) => {
  const u = new URL(SITE_URL);
  for (const [k, v] of Object.entries(params)) u.searchParams.set(k, v);
  return Response.redirect(u.toString(), 302);
};

Deno.serve(async (req) => {
  const url = new URL(req.url);

  if (!url.searchParams.has("callback")) {
    const p = new URLSearchParams({
      "openid.ns": "http://specs.openid.net/auth/2.0",
      "openid.mode": "checkid_setup",
      "openid.return_to": `${SELF}?callback=1`,
      "openid.realm": new URL(SELF).origin,
      "openid.identity": "http://specs.openid.net/auth/2.0/identifier_select",
      "openid.claimed_id": "http://specs.openid.net/auth/2.0/identifier_select",
    });
    return Response.redirect(`${OPENID}?${p}`, 302);
  }

  try {
    const q = url.searchParams;
    if (q.get("openid.mode") !== "id_res") return back({ steam_error: "cancelled" });
    if (q.get("openid.op_endpoint") !== OPENID) return back({ steam_error: "invalid" });
    if (!(q.get("openid.return_to") ?? "").startsWith(`${SELF}?callback=1`)) return back({ steam_error: "invalid" });
    const claimed = q.get("openid.claimed_id") ?? "";
    const m = claimed.match(/^https:\/\/steamcommunity\.com\/openid\/id\/(7656119\d{10})$/);
    if (!m) return back({ steam_error: "invalid" });

    // Ask Steam to confirm the signed assertion.
    const body = new URLSearchParams();
    for (const [k, v] of q.entries()) if (k.startsWith("openid.")) body.set(k, v);
    body.set("openid.mode", "check_authentication");
    const vr = await fetch(OPENID, { method: "POST", body, headers: { "Content-Type": "application/x-www-form-urlencoded" } });
    if (!/is_valid\s*:\s*true/.test(await vr.text())) return back({ steam_error: "invalid" });

    const steam64 = m[1];
    const email = `steam-${steam64}@steam.stratify.invalid`;
    const s = await fetchSteam(steam64, keys).catch(() => null);
    const meta = {
      username: (s?.steam.name ?? "").replace(/[^A-Za-z0-9_.-]/g, "") || `steam${steam64.slice(-6)}`,
      display_name: s?.steam.name ?? `Steam ${steam64.slice(-6)}`,
      avatar_url: s?.steam.avatar ?? "",
    };

    // Create the user on first sign-in (ignore "already registered").
    const created = await admin.auth.admin.createUser({ email, email_confirm: true, user_metadata: meta, app_metadata: { steam_id: steam64 } });
    if (created.error && !/already|registered|exists/i.test(created.error.message)) throw created.error;

    const link = await admin.auth.admin.generateLink({ type: "magiclink", email });
    if (link.error) throw link.error;
    const user = link.data.user;
    if (user?.app_metadata?.steam_id !== steam64) return back({ steam_error: "invalid" });

    // Returning user: keep the verified Steam link and avatar fresh (this account only).
    if (!created.data.user) {
      await admin.from("profiles").update({ steam_id: steam64, steam_verified: true, ...(meta.avatar_url ? { avatar_url: meta.avatar_url } : {}) }).eq("id", user.id);
    }
    return back({ steam_login: link.data.properties.hashed_token });
  } catch (e) {
    console.error(e);
    return back({ steam_error: "server" });
  }
});
