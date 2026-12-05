import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { Link, Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { Check, Loader2, X } from "lucide-react";
import { Page, Card, Field, Input, Button, ErrorNotice } from "@/components/ui";
import { getSupabase, STEAM_SIGNIN_URL } from "@/lib/supabase";
import { useT } from "@/i18n";
import { useAuth } from "./AuthProvider";

const SITE = "https://kri7tallik.github.io/stratify/";
const redirectBase = () => (window.location.hostname.endsWith("github.io") ? SITE : `${window.location.origin}${import.meta.env.BASE_URL}`);

function SteamIcon() {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden fill="currentColor">
      <path d="M12 2a10 10 0 0 0-9.96 9.17l5.36 2.22a2.83 2.83 0 0 1 1.6-.5h.16l2.39-3.46v-.05a3.78 3.78 0 1 1 3.78 3.78h-.09l-3.4 2.43v.13a2.84 2.84 0 0 1-5.63.55L2.4 14.6A10 10 0 1 0 12 2Zm-4.72 15.18-1.23-.5a2.13 2.13 0 1 0 1.17-2.9l1.27.52a1.57 1.57 0 1 1-1.2 2.9Zm9.29-7.92a2.52 2.52 0 1 0-2.52 2.52 2.52 2.52 0 0 0 2.52-2.52Zm-4.4 0a1.89 1.89 0 1 1 1.89 1.89 1.89 1.89 0 0 1-1.9-1.89Z" />
    </svg>
  );
}

function Shell({ title, children, foot }: { title: string; children: ReactNode; foot?: ReactNode }) {
  const t = useT();
  const { enabled } = useAuth();
  return (
    <Page className="max-w-md">
      <h1 className="mb-6 mt-4 font-hero text-[34px] font-semibold leading-tight">{title}</h1>
      <Card inner="p-6">
        {!enabled ? <p className="text-[14px] text-ink-muted">{t("auth.offline")}</p> : children}
      </Card>
      {foot && <div className="mt-5 text-center text-[13px] text-ink-muted">{foot}</div>}
    </Page>
  );
}

function SteamButton() {
  const t = useT();
  if (!STEAM_SIGNIN_URL) return null;
  return (
    <>
      <a href={STEAM_SIGNIN_URL} className="flex h-12 w-full items-center justify-center gap-2.5 rounded-full bg-[#171a21] font-display text-[15px] font-semibold text-white transition hover:bg-[#2a475e]">
        <SteamIcon /> {t("auth.steam")}
      </a>
      <div className="my-5 flex items-center gap-3 text-[12px] text-ink-faint">
        <span className="h-px flex-1 bg-line" />
        {t("auth.or")}
        <span className="h-px flex-1 bg-line" />
      </div>
    </>
  );
}

function useBusy() {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setErr(null);
    try {
      await fn();
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };
  return { busy, err, run, setErr };
}

export function LoginPage() {
  const t = useT();
  const nav = useNavigate();
  const { user, notice, clearNotice } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const { busy, err, run } = useBusy();
  if (user) return <Navigate to="/me" replace />;
  const submit = (e: FormEvent) => {
    e.preventDefault();
    void run(async () => {
      const { error } = await getSupabase()!.auth.signInWithPassword({ email: email.trim(), password });
      if (error) throw error;
      nav("/me");
    });
  };
  return (
    <Shell
      title={t("auth.signinTitle")}
      foot={
        <>
          {t("auth.noAccount")}{" "}
          <Link to="/register" className="font-semibold text-accent">
            {t("auth.signup")}
          </Link>
        </>
      }
    >
      {notice?.kind === "steam_error" && (
        <div className="mb-4">
          <ErrorNotice title={t("auth.steamFailed")} message={notice.detail ?? ""} onRetry={clearNotice} />
        </div>
      )}
      <SteamButton />
      <form onSubmit={submit} className="space-y-3">
        <Field label={t("auth.email")}>
          <Input type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </Field>
        <Field label={t("auth.password")}>
          <Input type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
        </Field>
        {err && <p className="text-[13px] text-bad">{err}</p>}
        <Button type="submit" variant="primary" size="lg" className="w-full" disabled={busy}>
          {busy && <Loader2 size={16} className="animate-spin" />} {t("auth.signin")}
        </Button>
        <Link to="/reset" className="block pt-1 text-center text-[13px] text-ink-muted hover:text-ink">
          {t("auth.forgot")}
        </Link>
      </form>
    </Shell>
  );
}

export function RegisterPage() {
  const t = useT();
  const nav = useNavigate();
  const { user } = useAuth();
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [avail, setAvail] = useState<null | boolean>(null);
  const [sent, setSent] = useState(false);
  const { busy, err, run } = useBusy();
  const valid = /^[A-Za-z0-9_.-]{3,20}$/.test(username);

  useEffect(() => {
    setAvail(null);
    if (!valid) return;
    const id = setTimeout(async () => {
      const { data } = await getSupabase()!.rpc("username_available", { name: username });
      setAvail(data === true);
    }, 350);
    return () => clearTimeout(id);
  }, [username, valid]);

  if (user) return <Navigate to="/me" replace />;
  const submit = (e: FormEvent) => {
    e.preventDefault();
    void run(async () => {
      const { data, error } = await getSupabase()!.auth.signUp({
        email: email.trim(),
        password,
        options: { data: { username, display_name: username }, emailRedirectTo: redirectBase() },
      });
      if (error) throw error;
      if (data.session) nav("/me");
      else setSent(true);
    });
  };
  return (
    <Shell
      title={t("auth.signupTitle")}
      foot={
        <>
          {t("auth.haveAccount")}{" "}
          <Link to="/login" className="font-semibold text-accent">
            {t("auth.signin")}
          </Link>
        </>
      }
    >
      {sent ? (
        <p className="text-[14px] text-ink">{t("auth.checkEmail")}</p>
      ) : (
        <>
          <SteamButton />
          <form onSubmit={submit} className="space-y-3">
            <Field label={t("auth.username")} hint={t("auth.usernameHint")}>
              <div className="relative">
                <Input autoComplete="username" required value={username} onChange={(e) => setUsername(e.target.value.trim())} maxLength={20} />
                {valid && avail !== null && (
                  <span className={`absolute right-3 top-1/2 flex -translate-y-1/2 items-center gap-1 text-[12px] ${avail ? "text-ok" : "text-bad"}`}>
                    {avail ? <Check size={14} /> : <X size={14} />} {avail ? t("auth.usernameOk") : t("auth.usernameTaken")}
                  </span>
                )}
              </div>
            </Field>
            <Field label={t("auth.email")}>
              <Input type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
            </Field>
            <Field label={t("auth.password")} hint={t("auth.passwordHint")}>
              <Input type="password" autoComplete="new-password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} />
            </Field>
            {err && <p className="text-[13px] text-bad">{err}</p>}
            <Button type="submit" variant="primary" size="lg" className="w-full" disabled={busy || !valid || avail === false || password.length < 8}>
              {busy && <Loader2 size={16} className="animate-spin" />} {t("auth.signup")}
            </Button>
            <p className="text-[11px] leading-relaxed text-ink-faint">{t("auth.terms")}</p>
          </form>
        </>
      )}
    </Shell>
  );
}

export function ResetPage() {
  const t = useT();
  const nav = useNavigate();
  const [qp] = useSearchParams();
  const { user } = useAuth();
  const update = qp.get("mode") === "update" && !!user;
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [done, setDone] = useState(false);
  const { busy, err, run } = useBusy();
  return (
    <Shell title={t("auth.resetTitle")}>
      {done ? (
        <p className="text-[14px]">{update ? t("auth.passwordSaved") : t("auth.resetSent")}</p>
      ) : update ? (
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            void run(async () => {
              const { error } = await getSupabase()!.auth.updateUser({ password });
              if (error) throw error;
              setDone(true);
              setTimeout(() => nav("/me"), 1200);
            });
          }}
        >
          <Field label={t("auth.newPassword")} hint={t("auth.passwordHint")}>
            <Input type="password" autoComplete="new-password" minLength={8} required value={password} onChange={(e) => setPassword(e.target.value)} />
          </Field>
          {err && <p className="text-[13px] text-bad">{err}</p>}
          <Button type="submit" variant="primary" size="lg" className="w-full" disabled={busy || password.length < 8}>
            {t("auth.savePassword")}
          </Button>
        </form>
      ) : (
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            void run(async () => {
              const { error } = await getSupabase()!.auth.resetPasswordForEmail(email.trim(), { redirectTo: redirectBase() });
              if (error) throw error;
              setDone(true);
            });
          }}
        >
          <Field label={t("auth.email")}>
            <Input type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          </Field>
          {err && <p className="text-[13px] text-bad">{err}</p>}
          <Button type="submit" variant="primary" size="lg" className="w-full" disabled={busy}>
            {t("auth.resetSend")}
          </Button>
        </form>
      )}
    </Shell>
  );
}
