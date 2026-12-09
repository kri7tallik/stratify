import { useEffect, useState, type FormEvent } from "react";
import { ShieldCheck, UserPlus, UserX } from "lucide-react";
import { Button, Input, ErrorNotice, Skeleton } from "@/components/ui";
import { useAuth } from "@/features/auth/AuthProvider";
import { useLang, useT } from "@/i18n";
import { fmtDate } from "@/lib/format";
import { errText, grantAdmin, listAdmins, revokeAdmin, type AdminUser } from "./api";

export function AdminsAdmin() {
  const t = useT();
  const lang = useLang();
  const { user } = useAuth();
  const [rows, setRows] = useState<AdminUser[] | null>(null);
  const [name, setName] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const load = () => listAdmins().then(setRows).catch((e) => setErr(errText(e)));
  useEffect(() => {
    void load();
  }, []);

  const add = async (e: FormEvent) => {
    e.preventDefault();
    setErr(null);
    try {
      await grantAdmin(name.trim());
      setName("");
      await load();
    } catch (e2) {
      setErr(errText(e2));
    }
  };

  return (
    <div className="max-w-2xl">
      <form onSubmit={add} className="mb-2 flex gap-2">
        <Input value={name} onChange={(e) => setName(e.target.value)} placeholder={t("adm.adm.add")} maxLength={20} />
        <Button type="submit" variant="primary" disabled={!name.trim()}>
          <UserPlus size={15} /> {t("adm.adm.addBtn")}
        </Button>
      </form>
      <p className="mb-5 text-[12px] text-ink-faint">{t("adm.adm.note")}</p>
      {err && <div className="mb-4"><ErrorNotice message={err} /></div>}
      {!rows ? (
        <Skeleton className="h-40" />
      ) : (
        <div className="overflow-hidden rounded-3xl ring-1 ring-inset ring-line">
          {rows.map((a) => (
            <div key={a.user_id} className="flex items-center gap-3 border-b border-line px-4 py-3 last:border-0">
              {a.avatar_url ? <img src={a.avatar_url} alt="" referrerPolicy="no-referrer" className="h-9 w-9 rounded-xl object-cover" /> : <ShieldCheck size={20} className="text-accent" />}
              <div className="min-w-0 flex-1">
                <div className="text-[14px] font-medium">
                  {a.display_name || a.username} {a.user_id === user?.id && <span className="text-[12px] text-ink-faint">({t("adm.adm.you")})</span>}
                </div>
                <div className="text-[12px] text-ink-faint">@{a.username} · {fmtDate(a.created_at, lang)}</div>
              </div>
              {rows.length > 1 && (
                <Button size="sm" variant="ghost" onClick={async () => { try { await revokeAdmin(a.user_id); await load(); } catch (e) { setErr(errText(e)); } }}>
                  <UserX size={14} /> {t("adm.adm.remove")}
                </Button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
