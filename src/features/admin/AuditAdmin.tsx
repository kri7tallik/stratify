import { useEffect, useMemo, useState } from "react";
import { ErrorNotice, Skeleton, EmptyState } from "@/components/ui";
import { useLang, useT, type UIKey } from "@/i18n";
import { cn } from "@/lib/cn";
import { errText, listAdmins, listAudit, type AdminUser, type AuditRow } from "./api";

const IGNORE = new Set(["updated_at", "updated_by"]);
function changed(a: AuditRow) {
  if (!a.before || !a.after) return [];
  return Object.keys(a.after).filter((k) => !IGNORE.has(k) && JSON.stringify(a.after![k]) !== JSON.stringify(a.before![k]));
}

export function AuditAdmin() {
  const t = useT();
  const lang = useLang();
  const [rows, setRows] = useState<AuditRow[] | null>(null);
  const [admins, setAdmins] = useState<AdminUser[]>([]);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    Promise.all([listAudit(), listAdmins()])
      .then(([a, b]) => {
        setRows(a);
        setAdmins(b);
      })
      .catch((e) => setErr(errText(e)));
  }, []);
  const who = useMemo(() => Object.fromEntries(admins.map((a) => [a.user_id, a.display_name || a.username || a.user_id.slice(0, 8)])), [admins]);

  if (err) return <ErrorNotice message={err} />;
  if (!rows) return <Skeleton className="h-96" />;
  if (!rows.length) return <EmptyState title={t("adm.audit.empty")} />;
  return (
    <div className="overflow-hidden rounded-3xl ring-1 ring-inset ring-line">
      {rows.map((a) => {
        const f = changed(a);
        return (
          <div key={a.id} className="flex flex-wrap items-baseline gap-x-3 gap-y-1 border-b border-line px-4 py-3 text-[13px] last:border-0">
            <span className="w-36 shrink-0 font-mono text-[11px] text-ink-faint">{new Date(a.at).toLocaleString(lang)}</span>
            <span className="font-medium">{(a.actor && who[a.actor]) || "—"}</span>
            <span className={cn(a.action === "delete" ? "text-bad" : a.action === "insert" ? "text-ok" : "text-ink-muted")}>{t(`adm.audit.${a.action}` as UIKey)}</span>
            <span className="text-ink-muted">{a.entity}</span>
            <span className="font-mono text-[12px]">{a.entity_id}</span>
            {f.length > 0 && <span className="w-full pl-[156px] text-[12px] text-ink-faint">{t("adm.audit.changed", { f: f.join(", ") })}</span>}
          </div>
        );
      })}
    </div>
  );
}
