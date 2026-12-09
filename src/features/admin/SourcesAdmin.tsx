import { useEffect, useMemo, useState } from "react";
import { ExternalLink, Pencil, Plus, Trash2 } from "lucide-react";
import { Button, Field, Input, Select, Textarea, Modal, ErrorNotice, Skeleton } from "@/components/ui";
import { useContent } from "@/services/content";
import { useT } from "@/i18n";
import type { SourceRow } from "@/services/catalog";
import type { SourceKind } from "@/types/content";
import { deleteSource, errText, listGrenades, listSources, saveSource } from "./api";
import { HTTPS_RE, ID_RE, slug } from "./validate";
import { IconBtn } from "./GrenadesAdmin";

const KINDS: SourceKind[] = ["article", "video", "lineup-db", "official", "workshop", "pro-interview", "match", "user"];
const blank = (): SourceRow => ({ id: "", name: "", kind: "article", url: "", author: null, publisher: null, description: null, description_ru: null, description_uk: null });

export function SourcesAdmin() {
  const t = useT();
  const { refresh } = useContent();
  const [rows, setRows] = useState<SourceRow[] | null>(null);
  const [usage, setUsage] = useState<Record<string, number>>({});
  const [edit, setEdit] = useState<{ row: SourceRow; isNew: boolean } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = async () => {
    try {
      const [s, g] = await Promise.all([listSources(), listGrenades()]);
      setRows(s);
      const u: Record<string, number> = {};
      g.forEach((x) => (u[x.meta.sourceId] = (u[x.meta.sourceId] ?? 0) + 1));
      setUsage(u);
    } catch (e) {
      setErr(errText(e));
    }
  };
  useEffect(() => {
    void load();
  }, []);
  const sorted = useMemo(() => [...(rows ?? [])].sort((a, b) => (usage[b.id] ?? 0) - (usage[a.id] ?? 0) || a.name.localeCompare(b.name)), [rows, usage]);

  const save = async () => {
    if (!edit) return;
    const r = { ...edit.row, id: edit.isNew && !edit.row.id ? slug(edit.row.name) : edit.row.id };
    for (const k of ["author", "publisher", "description", "description_ru", "description_uk"] as const) r[k] = r[k]?.trim() || null;
    if (!r.name.trim()) return setErr(t("adm.err.required", { fields: t("adm.src.name") }));
    if (!ID_RE.test(r.id) && !/^[a-z0-9][a-z0-9-]{1,63}$/.test(r.id)) return setErr(t("adm.err.id"));
    if (r.url && !HTTPS_RE.test(r.url)) return setErr(t("adm.err.https"));
    setBusy(true);
    setErr(null);
    try {
      await saveSource(r, edit.isNew);
      setEdit(null);
      await load();
      await refresh();
    } catch (e) {
      setErr(errText(e));
    } finally {
      setBusy(false);
    }
  };

  const set = (patch: Partial<SourceRow>) => setEdit((e) => (e ? { ...e, row: { ...e.row, ...patch } } : e));

  return (
    <div>
      <div className="mb-4 flex justify-end">
        <Button variant="primary" onClick={() => setEdit({ row: blank(), isNew: true })}>
          <Plus size={16} /> {t("adm.src.new")}
        </Button>
      </div>
      {err && !edit && <div className="mb-4"><ErrorNotice message={err} /></div>}
      {!rows ? (
        <Skeleton className="h-96" />
      ) : (
        <div className="overflow-hidden rounded-3xl ring-1 ring-inset ring-line">
          {sorted.map((s) => (
            <div key={s.id} className="flex items-center gap-3 border-b border-line px-4 py-3 last:border-0 hover:bg-ink/[0.03]">
              <div className="min-w-0 flex-1">
                <div className="truncate text-[14px] font-medium">{s.name}</div>
                <div className="truncate text-[12px] text-ink-faint">
                  <span className="font-mono">{s.id}</span> · {s.kind}
                  {s.publisher ? ` · ${s.publisher}` : ""}
                </div>
              </div>
              <span className="shrink-0 text-[12px] text-ink-faint">{t("adm.src.used", { n: usage[s.id] ?? 0 })}</span>
              {s.url && (
                <a href={s.url} target="_blank" rel="noopener noreferrer" className="grid h-8 w-8 place-items-center rounded-full text-ink-faint hover:bg-ink/[0.06] hover:text-ink" aria-label="open">
                  <ExternalLink size={14} />
                </a>
              )}
              <IconBtn label={t("adm.edit")} onClick={() => setEdit({ row: s, isNew: false })}><Pencil size={14} /></IconBtn>
              {!usage[s.id] && (
                <IconBtn label={t("adm.deleteForever")} danger onClick={async () => { try { await deleteSource(s.id); await load(); } catch (e) { setErr(errText(e)); } }}>
                  <Trash2 size={14} />
                </IconBtn>
              )}
            </div>
          ))}
        </div>
      )}

      <Modal open={!!edit} onClose={() => { setEdit(null); setErr(null); }} title={edit?.isNew ? t("adm.src.new") : edit?.row.name} className="max-w-2xl">
        {edit && (
          <div className="space-y-3 p-5">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field label={`${t("adm.src.name")} *`} className="sm:col-span-2">
                <Input value={edit.row.name} maxLength={160} onChange={(e) => set({ name: e.target.value })} />
              </Field>
              <Field label="ID" hint={edit.isNew ? t("adm.f.idHint") : undefined}>
                <Input value={edit.row.id} disabled={!edit.isNew} placeholder={slug(edit.row.name)} onChange={(e) => set({ id: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "") })} />
              </Field>
              <Field label={t("adm.src.kind")}>
                <Select value={edit.row.kind} onChange={(e) => set({ kind: e.target.value as SourceKind })}>
                  {KINDS.map((k) => (
                    <option key={k} value={k}>{k}</option>
                  ))}
                </Select>
              </Field>
              <Field label="URL" className="sm:col-span-2">
                <Input value={edit.row.url} onChange={(e) => set({ url: e.target.value.trim() })} placeholder="https://…" />
              </Field>
              <Field label={t("adm.f.author")}>
                <Input value={edit.row.author ?? ""} maxLength={120} onChange={(e) => set({ author: e.target.value })} />
              </Field>
              <Field label={t("adm.src.publisher")}>
                <Input value={edit.row.publisher ?? ""} maxLength={120} onChange={(e) => set({ publisher: e.target.value })} />
              </Field>
            </div>
            {(["description", "description_ru", "description_uk"] as const).map((k) => (
              <Field key={k} label={`${t("adm.src.desc")} · ${k === "description" ? "EN" : k.slice(-2).toUpperCase()}`}>
                <Textarea value={edit.row[k] ?? ""} maxLength={600} onChange={(e) => set({ [k]: e.target.value })} />
              </Field>
            ))}
            {err && <p className="text-[13px] text-bad">{err}</p>}
            <div className="flex justify-end gap-2 pt-2">
              <Button onClick={() => setEdit(null)}>{t("c.cancel")}</Button>
              <Button variant="primary" onClick={save} disabled={busy}>{t("adm.save")}</Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
