import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { KeyRound, Loader2, ShieldAlert, ShieldCheck } from "lucide-react";
import { Page, Card, Button, Input, EmptyState, Skeleton } from "@/components/ui";
import { getSupabase } from "@/lib/supabase";
import { useT } from "@/i18n";
import { useAuth } from "@/features/auth/AuthProvider";

type Stage = { kind: "loading" } | { kind: "enroll"; factorId: string; qr: string; secret: string } | { kind: "verify"; factorId: string } | { kind: "ok" };

/**
 * Admin gate: signed in → in public.admins → session upgraded to aal2 with TOTP.
 * The database enforces the same rules (is_admin_mfa) — this component only guides the user.
 */
export function AdminGate({ children }: { children: ReactNode }) {
  const t = useT();
  const { enabled, ready, user, isAdmin } = useAuth();
  const [stage, setStage] = useState<Stage>({ kind: "loading" });
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const prepare = useCallback(async () => {
    const sb = getSupabase();
    if (!sb) return;
    const aal = await sb.auth.mfa.getAuthenticatorAssuranceLevel();
    if (aal.data?.currentLevel === "aal2") return setStage({ kind: "ok" });
    const { data: f } = await sb.auth.mfa.listFactors();
    const verified = f?.totp?.find((x) => x.status === "verified");
    if (verified) return setStage({ kind: "verify", factorId: verified.id });
    // Remove half-finished enrolments, then start a fresh one.
    for (const x of f?.all ?? []) if (x.status !== "verified") await sb.auth.mfa.unenroll({ factorId: x.id });
    const { data, error } = await sb.auth.mfa.enroll({ factorType: "totp", friendlyName: `STRATIFY ${new Date().toISOString().slice(0, 16)}` });
    if (error || !data) return setErr(error?.message ?? "enroll failed");
    setStage({ kind: "enroll", factorId: data.id, qr: data.totp.qr_code, secret: data.totp.secret });
  }, []);

  useEffect(() => {
    if (ready && user && isAdmin) void prepare();
  }, [ready, user, isAdmin, prepare]);

  if (!enabled || (ready && !user))
    return (
      <Page className="max-w-xl">
        <EmptyState icon={<ShieldAlert size={22} />} title={t("adm.noAccess")} text={t("adm.signInFirst")} action={<Link to="/login"><Button variant="primary">{t("nav.signin")}</Button></Link>} />
      </Page>
    );
  if (!ready || (isAdmin && stage.kind === "loading"))
    return (
      <Page className="max-w-xl">
        <Skeleton className="h-64" />
      </Page>
    );
  if (!isAdmin)
    return (
      <Page className="max-w-xl">
        <EmptyState icon={<ShieldAlert size={22} />} title={t("adm.noAccess")} text={t("adm.noAccessText")} />
      </Page>
    );
  if (stage.kind === "ok") return <>{children}</>;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (stage.kind !== "enroll" && stage.kind !== "verify") return;
    setBusy(true);
    setErr(null);
    const { error } = await getSupabase()!.auth.mfa.challengeAndVerify({ factorId: stage.factorId, code: code.trim() });
    setBusy(false);
    if (error) {
      setErr(t("adm.mfaBad"));
      setCode("");
      return;
    }
    setStage({ kind: "ok" });
  };

  return (
    <Page className="max-w-md">
      <h1 className="mb-6 mt-4 flex items-center gap-3 font-hero text-[30px] font-semibold">
        <ShieldCheck className="text-accent" /> {t("adm.mfaTitle")}
      </h1>
      <Card inner="p-6">
        <p className="text-[14px] leading-relaxed text-ink-muted">{stage.kind === "enroll" ? t("adm.mfaEnrollText") : t("adm.mfaVerifyText")}</p>
        {stage.kind === "enroll" && (
          <div className="mt-5 flex flex-col items-center gap-3">
            <img src={stage.qr} alt="QR" className="h-48 w-48 rounded-2xl bg-white p-2" />
            <details className="w-full text-[12px] text-ink-faint">
              <summary className="cursor-pointer">{t("adm.mfaSecret")}</summary>
              <code className="mt-2 block select-all break-all rounded-xl bg-ink/[0.05] p-3 font-mono text-[12px] text-ink">{stage.secret}</code>
            </details>
          </div>
        )}
        <form onSubmit={submit} className="mt-5 flex gap-2">
          <div className="relative flex-1">
            <KeyRound size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-faint" />
            <Input
              autoFocus
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9]{6}"
              maxLength={6}
              placeholder="123456"
              aria-label={t("adm.code")}
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
              className="pl-9 font-mono tracking-[0.3em]"
            />
          </div>
          <Button type="submit" variant="primary" disabled={busy || code.length !== 6}>
            {busy ? <Loader2 size={15} className="animate-spin" /> : t("adm.verify")}
          </Button>
        </form>
        {err && <p className="mt-3 text-[13px] text-bad">{err}</p>}
      </Card>
    </Page>
  );
}
