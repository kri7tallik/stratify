import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Copy, Eye, EyeOff, Pencil, Plus, RotateCcw, Search, Trash2 } from "lucide-react";
import { Button, Input, Select, ErrorNotice, Skeleton, EmptyState, Modal } from "@/components/ui";
import { NadeDot } from "@/features/grenades/GrenadeCard";
import { useContent } from "@/services/content";
import { useLabels } from "@/lib/labels";
import { useLang, useT } from "@/i18n";
import { fmtDate } from "@/lib/format";
import { cn } from "@/lib/cn";
import type { GrenadeRow } from "@/services/catalog";
import { deleteGrenadeForever, errText, listGrenades, patchGrenade } from "./api";

type Status = "all" | "published" | "draft" | "deleted";
const statusOf = (r: GrenadeRow): Exclude<Status, "all"> => (r.deleted_at ? "deleted" : r.published ? "published" : "draft");

export function GrenadesAdmin() {
  const t = useT();
  const lang = useLang();
  const L = useLabels();
  const nav = useNavigate();
  const { maps, refresh } = useContent();
  const [rows, setRows] = useState<GrenadeRow[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [map, setMap] = useState("all");
  const [type, setType] = useState("all");
  const [status, setStatus] = useState<Status>("all");
  const [confirm, setConfirm] = useState<GrenadeRow | null>(null);

  const load = () => listGrenades().then(setRows).catch((e) => setErr(errText(e)));
  useEffect(() => {
    void load();
  }, []);

  const list = useMemo(() => {
    if (!rows) return [];
    const needle = q.trim().toLowerCase();
    return rows.filter(
      (r) =>
        (map === "all" || r.map === map) &&
        (type === "all" || r.type === type) &&
        (status === "all" ? statusOf(r) !== "deleted" : statusOf(r) === status) &&
        (!needle || r.id.includes(needle) || Object.values(r.content).some((b) => b?.title?.toLowerCase().includes(needle))),
    );
  }, [rows, q, map, type, status]);

  const act = async (fn: () => Promise<void>) => {
    setErr(null);
    try {
      await fn();
      await load();
      await refresh();
    } catch (e) {
      setErr(errText(e));
    }
  };
  const title = (r: GrenadeRow) => (lang !== "en" && r.content[lang]?.title) || r.content.en.title;

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="relative min-w-[220px] flex-1">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-faint" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("adm.search")} className="pl-9" />
        </div>
        <Select value={map} onChange={(e) => setMap(e.target.value)} className="w-40">
          <option value="all">{t("c.allMaps")}</option>
          {maps.map((m) => (
            <option key={m.id} value={m.id}>{m.name}</option>
          ))}
        </Select>
        <Select value={type} onChange={(e) => setType(e.target.value)} className="w-36">
          <option value="all">{t("adm.all")}</option>
          {(["smoke", "flash", "molotov", "he"] as const).map((x) => (
            <option key={x} value={x}>{L.nades[x]}</option>
          ))}
        </Select>
        <Select value={status} onChange={(e) => setStatus(e.target.value as Status)} className="w-40">
          <option value="all">{t("adm.all")}</option>
          <option value="published">{t("adm.st.published")}</option>
          <option value="draft">{t("adm.st.draft")}</option>
          <option value="deleted">{t("adm.st.deleted")}</option>
        </Select>
        <Button variant="primary" onClick={() => nav("/admin/grenade/new")}>
          <Plus size={16} /> {t("adm.new")}
        </Button>
      </div>

      {err && <div className="mb-4"><ErrorNotice message={err} onRetry={() => void load()} /></div>}
      {!rows ? (
        <Skeleton className="h-96" />
      ) : list.length === 0 ? (
        <EmptyState title={t("c.nothingFound")} />
      ) : (
        <>
          <div className="mb-2 text-[12px] text-ink-faint">{t("adm.count", { n: list.length })}</div>
          <div className="overflow-x-auto rounded-3xl ring-1 ring-inset ring-line">
            <table className="w-full min-w-[760px] text-[13px]">
              <tbody>
                {list.map((r) => {
                  const st = statusOf(r);
                  return (
                    <tr key={r.id} className="border-b border-line last:border-0 hover:bg-ink/[0.03]">
                      <td className="py-2.5 pl-4">
                        <Link to={`/admin/grenade/${r.id}`} className="flex items-center gap-2.5 font-medium hover:text-accent">
                          <NadeDot type={r.type} /> {title(r)}
                        </Link>
                        <div className="mt-0.5 pl-[18px] font-mono text-[11px] text-ink-faint">{r.id}</div>
                      </td>
                      <td className="text-ink-muted">{maps.find((m) => m.id === r.map)?.name ?? r.map}</td>
                      <td className={cn("font-mono text-[12px]", r.side === "T" ? "text-tside" : "text-ctside")}>{r.side}</td>
                      <td>
                        <span className={cn("rounded-full px-2.5 py-0.5 text-[11px] font-medium ring-1 ring-inset", st === "published" ? "bg-ok/10 text-ok ring-ok/30" : st === "draft" ? "bg-warn/10 text-warn ring-warn/30" : "bg-bad/10 text-bad ring-bad/30")}>
                          {t(`adm.st.${st}`)}
                        </span>
                      </td>
                      <td className="text-[12px] text-ink-faint">{r.updated_at ? fmtDate(r.updated_at, lang) : ""}</td>
                      <td className="py-2 pr-3">
                        <div className="flex justify-end gap-1">
                          {st !== "deleted" ? (
                            <>
                              <IconBtn label={t("adm.edit")} onClick={() => nav(`/admin/grenade/${r.id}`)}><Pencil size={14} /></IconBtn>
                              <IconBtn label={t("adm.duplicate")} onClick={() => nav(`/admin/grenade/new?from=${r.id}`)}><Copy size={14} /></IconBtn>
                              <IconBtn label={r.published ? t("adm.unpublish") : t("adm.publish")} onClick={() => act(() => patchGrenade(r.id, { published: !r.published }))}>
                                {r.published ? <EyeOff size={14} /> : <Eye size={14} />}
                              </IconBtn>
                              <IconBtn label={t("adm.delete")} danger onClick={() => act(() => patchGrenade(r.id, { deleted_at: new Date().toISOString() }))}><Trash2 size={14} /></IconBtn>
                            </>
                          ) : (
                            <>
                              <IconBtn label={t("adm.restore")} onClick={() => act(() => patchGrenade(r.id, { deleted_at: null }))}><RotateCcw size={14} /></IconBtn>
                              <IconBtn
                                label={t("adm.deleteForever")}
                                danger
                                onClick={() => setConfirm(r)}
                              >
                                <Trash2 size={14} />
                              </IconBtn>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
      <Modal open={!!confirm} onClose={() => setConfirm(null)} title={t("adm.deleteForever")}>
        {confirm && (
          <div className="p-5">
            <p className="text-[14px]">{t("adm.confirmDelete", { name: title(confirm) })}</p>
            <div className="mt-5 flex justify-end gap-2">
              <Button onClick={() => setConfirm(null)}>{t("c.cancel")}</Button>
              <Button
                variant="danger"
                onClick={() => {
                  const id = confirm.id;
                  setConfirm(null);
                  void act(() => deleteGrenadeForever(id));
                }}
              >
                <Trash2 size={14} /> {t("adm.deleteForever")}
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

export function IconBtn({ children, label, onClick, danger }: { children: React.ReactNode; label: string; onClick(): void; danger?: boolean }) {
  return (
    <button onClick={onClick} title={label} aria-label={label} className={cn("grid h-8 w-8 place-items-center rounded-full text-ink-faint transition hover:bg-ink/[0.06]", danger ? "hover:text-bad" : "hover:text-ink")}>
      {children}
    </button>
  );
}
