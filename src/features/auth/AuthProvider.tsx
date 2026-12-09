import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { Session, User } from "@supabase/supabase-js";
import { getSupabase } from "@/lib/supabase";
import { useAppStore } from "@/store/useAppStore";

export interface Profile {
  id: string;
  username: string;
  display_name: string | null;
  avatar_url: string | null;
  steam_id: string | null;
  steam_verified: boolean;
  created_at: string;
}

interface AuthState {
  enabled: boolean;
  ready: boolean;
  session: Session | null;
  user: User | null;
  profile: Profile | null;
  /** true when the signed-in user is in public.admins (writes additionally need 2FA) */
  isAdmin: boolean;
  /** "steam" when the account was created by Steam sign-in */
  provider: "steam" | "email" | null;
  notice: { kind: "steam_error" | "recovery" | "welcome"; detail?: string } | null;
  clearNotice(): void;
  refreshProfile(): Promise<void>;
  signOut(): Promise<void>;
}

const Ctx = createContext<AuthState | null>(null);

/** Reads ?steam_login= / ?steam_error= that the steam-auth function appends, then strips them from the URL. */
function takeSteamParams() {
  const u = new URL(window.location.href);
  const token = u.searchParams.get("steam_login");
  const error = u.searchParams.get("steam_error");
  if (token || error) {
    u.searchParams.delete("steam_login");
    u.searchParams.delete("steam_error");
    window.history.replaceState(null, "", u.toString());
  }
  return { token, error };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const sb = getSupabase();
  const [ready, setReady] = useState(!sb);
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [notice, setNotice] = useState<AuthState["notice"]>(null);
  const steamHandled = useRef(false);

  const loadProfile = useCallback(
    async (uid: string | undefined) => {
      if (!sb || !uid) {
        setProfile(null);
        setIsAdmin(false);
        return;
      }
      const [{ data }, adm] = await Promise.all([sb.from("profiles").select("*").eq("id", uid).maybeSingle(), sb.rpc("is_admin", { uid })]);
      setProfile((data as Profile) ?? null);
      setIsAdmin(adm.data === true);
    },
    [sb],
  );

  useEffect(() => {
    if (!sb) return;
    let alive = true;
    (async () => {
      if (!steamHandled.current) {
        steamHandled.current = true;
        const { token, error } = takeSteamParams();
        if (error) setNotice({ kind: "steam_error", detail: error });
        if (token) {
          const { error: e } = await sb.auth.verifyOtp({ type: "magiclink", token_hash: token });
          if (e) setNotice({ kind: "steam_error", detail: e.message });
          else {
            setNotice({ kind: "welcome" });
            if (!window.location.hash.startsWith("#/me")) window.location.hash = "#/me";
          }
        }
      }
      const { data } = await sb.auth.getSession();
      if (!alive) return;
      setSession(data.session);
      await loadProfile(data.session?.user.id);
      setReady(true);
    })();
    const { data: sub } = sb.auth.onAuthStateChange((event, s) => {
      setSession(s);
      if (event === "PASSWORD_RECOVERY") {
        setNotice({ kind: "recovery" });
        window.location.hash = "#/reset?mode=update";
      }
      if (event === "SIGNED_IN" || event === "USER_UPDATED" || event === "SIGNED_OUT") void loadProfile(s?.user.id);
    });
    return () => {
      alive = false;
      sub.subscription.unsubscribe();
    };
  }, [sb, loadProfile]);

  const value = useMemo<AuthState>(
    () => ({
      enabled: !!sb,
      ready,
      session,
      user: session?.user ?? null,
      profile,
      isAdmin,
      provider: session ? (session.user.app_metadata?.steam_id ? "steam" : "email") : null,
      notice,
      clearNotice: () => setNotice(null),
      refreshProfile: () => loadProfile(session?.user.id),
      signOut: async () => {
        await sb?.auth.signOut();
        setProfile(null);
      },
    }),
    [sb, ready, session, profile, isAdmin, notice, loadProfile],
  );

  return (
    <Ctx.Provider value={value}>
      <ProgressSync userId={session?.user.id ?? null} />
      {children}
    </Ctx.Provider>
  );
}

export function useAuth() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useAuth outside AuthProvider");
  return v;
}

/** Two-way sync of learned lineups + favorites with public.user_progress while signed in. */
function ProgressSync({ userId }: { userId: string | null }) {
  const sb = getSupabase();
  const loaded = useRef<string | null>(null);

  useEffect(() => {
    if (!sb || !userId) {
      loaded.current = null;
      return;
    }
    let cancelled = false;
    (async () => {
      const { data } = await sb.from("user_progress").select("learned_grenades, favorites").eq("user_id", userId).maybeSingle();
      if (cancelled) return;
      const s = useAppStore.getState();
      const remoteLearned = (data?.learned_grenades ?? {}) as Record<string, string>;
      const remoteFavs = (data?.favorites ?? []) as string[];
      const learned: Record<string, string> = { ...remoteLearned };
      for (const [id, at] of Object.entries(s.learnedGrenades)) if (!learned[id] || at < learned[id]) learned[id] = at;
      const favorites = [...new Set([...s.favorites, ...remoteFavs])];
      useAppStore.setState({ learnedGrenades: learned, favorites });
      loaded.current = userId;
      await sb.from("user_progress").upsert({ user_id: userId, learned_grenades: learned, favorites, updated_at: new Date().toISOString() });
    })();
    return () => {
      cancelled = true;
    };
  }, [sb, userId]);

  useEffect(() => {
    if (!sb || !userId) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const unsub = useAppStore.subscribe((s, prev) => {
      if (loaded.current !== userId) return;
      if (s.learnedGrenades === prev.learnedGrenades && s.favorites === prev.favorites) return;
      clearTimeout(timer);
      timer = setTimeout(() => {
        void sb.from("user_progress").upsert({ user_id: userId, learned_grenades: s.learnedGrenades, favorites: s.favorites, updated_at: new Date().toISOString() });
      }, 1200);
    });
    return () => {
      clearTimeout(timer);
      unsub();
    };
  }, [sb, userId]);

  return null;
}
