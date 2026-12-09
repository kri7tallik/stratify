import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { ArrowDown, ArrowLeft, ArrowUp, Check, ImagePlus, Link2, Loader2, Trash2, Upload } from "lucide-react";
import { Card, Button, Field, Input, Select, Textarea, Segmented, ErrorNotice, Skeleton } from "@/components/ui";
import { MapSchematic } from "@/components/map/MapSchematic";
import { GrenadeCard } from "@/features/grenades/GrenadeCard";
import { useContent } from "@/services/content";
import { rowToGrenade, type GrenadeRow, type LangBlock } from "@/services/catalog";
import { DIFFICULTIES, STATUS_LIST, THROW_TYPES, useLabels } from "@/lib/labels";
import { useLang, useT } from "@/i18n";
import { cn } from "@/lib/cn";
import type { LineupImage, MapId } from "@/types/content";
import { errText, getGrenade, listSources, saveGrenade, uploadShot } from "./api";
import { HTTPS_RE, problems, slug } from "./validate";
import type { SourceRow } from "@/services/catalog";

type EdLang = "en" | "ru" | "uk";
const EMPTY_BLOCK: LangBlock = { title: "", position: "", aim: "", purpose: "", instructions: [] };
const today = () => new Date().toISOString().slice(0, 10);

function blank(map: MapId = "mirage"): GrenadeRow {
  return {
    id: "",
    map,
    side: "T",
    type: "smoke",
    from_id: "",
    to_id: "",
    throw_type: "left-click",
    difficulty: "medium",
    tags: [],
    video_url: null,
    images: [],
    content: { en: { ...EMPTY_BLOCK }, ru: { ...EMPTY_BLOCK }, uk: { ...EMPTY_BLOCK } },
    meta: { sourceId: "", status: "partial", checkedAt: today() },
    published: false,
    deleted_at: null,
    sort: 1000,
  };
}

function Section({ title, children, aside }: { title: string; children: ReactNode; aside?: ReactNode }) {
  return (
    <Card inner="p-5">
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 className="font-display text-[17px] font-semibold">{title}</h2>
        {aside}
      </div>
      <div className="space-y-4">{children}</div>
    </Card>
  );
}

export function GrenadeEditor() {
  const { id = "new" } = useParams();
  const [qp] = useSearchParams();
  const isNew = id === "new";
  const t = useT();
  const lang = useLang();
  const L = useLabels();
  const nav = useNavigate();
  const { maps, refresh } = useContent();

  const [row, setRow] = useState<GrenadeRow | null>(null);
  const [sources, setSources] = useState<SourceRow[]>([]);
  const [edLang, setEdLang] = useState<EdLang>("en");
  const [pick, setPick] = useState<"from" | "to">("from");
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [imgUrl, setImgUrl] = useState("");
  const [tagsText, setTagsText] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const [src, base] = await Promise.all([listSources(), isNew ? (qp.get("from") ? getGrenade(qp.get("from")!) : null) : getGrenade(id)]);
        if (!alive) return;
        setSources(src);
        let r: GrenadeRow;
        if (isNew) {
          r = base ? { ...base, id: "", published: false, deleted_at: null } : blank();
        } else {
          if (!base) throw new Error(`not found: ${id}`);
          r = base;
        }
        r = { ...r, content: { en: { ...EMPTY_BLOCK, ...r.content.en }, ru: { ...EMPTY_BLOCK, ...r.content.ru }, uk: { ...EMPTY_BLOCK, ...r.content.uk } } };
        setRow(r);
        setTagsText(r.tags.join(", "));
      } catch (e) {
        setErr(errText(e));
      }
    })();
    return () => {
      alive = false;
    };
  }, [id, isNew, qp]);

  // Warn before leaving with unsaved changes.
  useEffect(() => {
    if (!dirty) return;
    const h = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [dirty]);

  const map = row ? maps.find((m) => m.id === row.map) : undefined;
  const preview = useMemo(() => (row && row.content.en.title ? rowToGrenade({ ...row, id: row.id || "preview" }, lang) : null), [row, lang]);
  const pr = row ? problems(row) : null;

  if (err && !row) return <ErrorNotice message={err} />;
  if (!row || !map) return <Skeleton className="h-[600px]" />;

  const set = (patch: Partial<GrenadeRow>) => {
    setRow((r) => (r ? { ...r, ...patch } : r));
    setDirty(true);
    setSaved(false);
  };
  const setBlock = (l: EdLang, patch: Partial<LangBlock>) =>
    set({ content: { ...row.content, [l]: { ...EMPTY_BLOCK, ...row.content[l], ...patch } } as GrenadeRow["content"] });
  const setMeta = (patch: Partial<GrenadeRow["meta"]>) => set({ meta: { ...row.meta, ...patch } });
  const setImages = (images: LineupImage[]) => set({ images });

  const block = { ...EMPTY_BLOCK, ...row.content[edLang] };
  const blockRequired = edLang === "en";

  const onCallout = (cid: string) => {
    if (pick === "from") {
      set({ from_id: cid });
      setPick("to");
    } else {
      set({ to_id: cid });
      setPick("from");
    }
  };

  const save = async () => {
    if (!pr) return;
    setErr(null);
    const id2 = isNew && !row.id ? slug(`${row.map.slice(0, 3)}-${row.content.en.title}`) : row.id;
    const clean: GrenadeRow = {
      ...row,
      id: id2,
      tags: tagsText
        .split(",")
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean),
      video_url: row.video_url?.trim() || null,
      content: Object.fromEntries(
        (["en", "ru", "uk"] as const).map((l) => {
          const b = { ...EMPTY_BLOCK, ...row.content[l] };
          const out: Partial<LangBlock> = {};
          for (const k of ["title", "position", "aim", "purpose", "note"] as const) if (b[k]?.trim()) out[k] = b[k]!.trim();
          const steps = b.instructions.map((s) => s.trim()).filter(Boolean);
          if (steps.length) out.instructions = steps;
          return [l, out];
        }),
      ) as GrenadeRow["content"],
      meta: Object.fromEntries(Object.entries(row.meta).filter(([, v]) => v !== "" && v !== undefined)) as GrenadeRow["meta"],
    };
    const p = problems(clean);
    if (p.required.length) return setErr(t("adm.err.required", { fields: p.required.join(", ") }));
    if (!p.id) return setErr(t("adm.err.id"));
    if (!p.https) return setErr(t("adm.err.https"));
    if (!p.youtube) return setErr(t("adm.err.youtube"));
    setBusy(true);
    try {
      await saveGrenade(clean, isNew);
      setSaved(true);
      setDirty(false);
      await refresh();
      if (isNew) nav(`/admin/grenade/${clean.id}`, { replace: true });
      else setRow(clean);
    } catch (e) {
      setErr(errText(e));
    } finally {
      setBusy(false);
    }
  };

  const upload = async (files: FileList | null) => {
    if (!files?.length) return;
    setErr(null);
    setUploading(true);
    try {
      const folder = row.id || slug(`${row.map}-${row.content.en.title}`) || "draft";
      const added: LineupImage[] = [];
      for (const f of Array.from(files).slice(0, 8 - row.images.length)) {
        const src = await uploadShot(folder, f);
        added.push({ src, kind: (["position", "aim", "result"] as const)[Math.min(row.images.length + added.length, 2)], credit: "STRATIFY" });
      }
      setImages([...row.images, ...added]);
    } catch (e) {
      setErr(e instanceof Error && e.message === "file" ? t("adm.err.file") : errText(e));
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <Link to="/admin" className="flex items-center gap-1.5 text-[13px] text-ink-muted hover:text-ink">
          <ArrowLeft size={15} /> {t("adm.back")}
        </Link>
        <h2 className="min-w-0 flex-1 truncate font-display text-[22px] font-semibold">{row.content.en.title || t("adm.new")}</h2>
        {dirty && <span className="text-[12px] text-warn">{t("adm.unsaved")}</span>}
        {saved && !dirty && (
          <span className="flex items-center gap-1 text-[12px] text-ok">
            <Check size={14} /> {t("adm.saved")}
          </span>
        )}
        <Button variant="primary" onClick={save} disabled={busy}>
          {busy ? <Loader2 size={15} className="animate-spin" /> : null} {busy ? t("adm.saving") : t("adm.save")}
        </Button>
      </div>
      {err && (
        <div className="mb-4">
          <ErrorNotice message={err} />
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[1fr_380px]">
        <div className="space-y-4">
          <Section title={t("adm.sec.basic")}>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <Field label={t("adm.f.id")} hint={isNew ? t("adm.f.idHint") : undefined} className="sm:col-span-2">
                <Input value={row.id} disabled={!isNew} onChange={(e) => set({ id: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "") })} placeholder={slug(`${row.map.slice(0, 3)}-${row.content.en.title}`) || "mir-ct-smoke"} maxLength={64} />
              </Field>
              <Field label={t("form.map")}>
                <Select value={row.map} onChange={(e) => set({ map: e.target.value as MapId, from_id: "", to_id: "" })}>
                  {maps.map((m) => (
                    <option key={m.id} value={m.id}>{m.name}</option>
                  ))}
                </Select>
              </Field>
              <Field label={t("form.side")}>
                <Segmented value={row.side} onChange={(v) => set({ side: v })} options={[{ value: "T", label: "T" }, { value: "CT", label: "CT" }]} />
              </Field>
              <Field label={t("form.type")}>
                <Select value={row.type} onChange={(e) => set({ type: e.target.value as GrenadeRow["type"] })}>
                  {(["smoke", "flash", "molotov", "he"] as const).map((x) => (
                    <option key={x} value={x}>{L.nade[x]}</option>
                  ))}
                </Select>
              </Field>
              <Field label={t("form.throw")}>
                <Select value={row.throw_type} onChange={(e) => set({ throw_type: e.target.value as GrenadeRow["throw_type"] })}>
                  {THROW_TYPES.map((x) => (
                    <option key={x} value={x}>{L.throw[x]}</option>
                  ))}
                </Select>
              </Field>
              <Field label={t("form.difficulty")}>
                <Select value={row.difficulty} onChange={(e) => set({ difficulty: e.target.value as GrenadeRow["difficulty"] })}>
                  {DIFFICULTIES.map((x) => (
                    <option key={x} value={x}>{L.diff[x]}</option>
                  ))}
                </Select>
              </Field>
              <Field label={t("adm.f.published")}>
                <button
                  type="button"
                  onClick={() => set({ published: !row.published })}
                  className={cn("flex h-10 w-full items-center gap-2 rounded-xl px-3 text-[13px] ring-1 ring-inset transition", row.published ? "bg-ok/10 text-ok ring-ok/30" : "bg-ink/[0.03] text-ink-muted ring-line")}
                >
                  <span className={cn("h-4 w-7 rounded-full p-0.5 transition", row.published ? "bg-ok" : "bg-ink/20")}>
                    <span className={cn("block h-3 w-3 rounded-full bg-white transition", row.published && "translate-x-3")} />
                  </span>
                  {row.published ? t("adm.st.published") : t("adm.st.draft")}
                </button>
              </Field>
            </div>

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1fr_280px]">
              <div>
                <div className="mb-2 flex flex-wrap items-center gap-2 text-[12px] text-ink-muted">
                  <Segmented size="sm" value={pick} onChange={setPick} options={[{ value: "from", label: t("adm.f.pickFrom") }, { value: "to", label: t("adm.f.pickTo") }]} />
                  <span>{t("adm.f.pick")}</span>
                </div>
                <MapSchematic
                  map={map}
                  labels="all"
                  highlight={[row.from_id, row.to_id].filter(Boolean)}
                  selectedCallout={pick === "from" ? row.from_id : row.to_id}
                  onCalloutClick={(c) => onCallout(c.id)}
                  trajectories={row.from_id && row.to_id ? [{ id: "edit", from: row.from_id, to: row.to_id, type: row.type, active: true }] : []}
                  className="aspect-square"
                />
              </div>
              <div className="space-y-3">
                <Field label={t("adm.f.from")}>
                  <Select value={row.from_id} onChange={(e) => set({ from_id: e.target.value })}>
                    <option value="">—</option>
                    {map.callouts.map((c) => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </Select>
                </Field>
                <Field label={t("adm.f.to")}>
                  <Select value={row.to_id} onChange={(e) => set({ to_id: e.target.value })}>
                    <option value="">—</option>
                    {map.callouts.map((c) => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </Select>
                </Field>
                <Field label={t("adm.f.tags")}>
                  <Input value={tagsText} onChange={(e) => { setTagsText(e.target.value); setDirty(true); }} placeholder="a execute, retake" />
                </Field>
                <Field label={t("adm.f.video")}>
                  <Input value={row.video_url ?? ""} onChange={(e) => set({ video_url: e.target.value })} placeholder="https://www.youtube.com/watch?v=…" />
                </Field>
              </div>
            </div>
          </Section>

          <Section
            title={t("adm.sec.texts")}
            aside={<Segmented size="sm" value={edLang} onChange={setEdLang} options={(["en", "ru", "uk"] as const).map((l) => ({ value: l, label: l.toUpperCase() }))} />}
          >
            <p className="text-[12px] text-ink-faint">{t("adm.f.langHint")}</p>
            {edLang !== "en" && (
              <button type="button" onClick={() => setBlock(edLang, { ...row.content.en })} className="text-[12px] font-medium text-accent">
                {t("adm.f.copyEn")}
              </button>
            )}
            <Field label={`${t("adm.f.title")}${blockRequired ? " *" : ""}`}>
              <Input value={block.title} maxLength={140} onChange={(e) => setBlock(edLang, { title: e.target.value })} />
            </Field>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field label={`${t("adm.f.position")}${blockRequired ? " *" : ""}`}>
                <Textarea value={block.position} maxLength={400} onChange={(e) => setBlock(edLang, { position: e.target.value })} />
              </Field>
              <Field label={`${t("adm.f.aim")}${blockRequired ? " *" : ""}`}>
                <Textarea value={block.aim} maxLength={400} onChange={(e) => setBlock(edLang, { aim: e.target.value })} />
              </Field>
            </div>
            <Field label={`${t("adm.f.purpose")}${blockRequired ? " *" : ""}`}>
              <Textarea value={block.purpose} maxLength={600} onChange={(e) => setBlock(edLang, { purpose: e.target.value })} />
            </Field>
            <Field label={`${t("adm.f.steps")}${blockRequired ? " *" : ""}`}>
              <Textarea value={block.instructions.join("\n")} rows={5} onChange={(e) => setBlock(edLang, { instructions: e.target.value.split("\n").slice(0, 12) })} />
            </Field>
            <Field label={t("adm.f.note")}>
              <Input value={block.note ?? ""} maxLength={600} onChange={(e) => setBlock(edLang, { note: e.target.value })} />
            </Field>
          </Section>

          <Section title={t("adm.sec.images")}>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {row.images.map((img, i) => (
                <div key={i} className="overflow-hidden rounded-2xl ring-1 ring-inset ring-line">
                  <div className="screen aspect-video">
                    {HTTPS_RE.test(img.src) ? <img src={img.src} alt="" referrerPolicy="no-referrer" className="h-full w-full object-cover" /> : null}
                  </div>
                  <div className="space-y-2 p-3">
                    <Select value={img.kind} onChange={(e) => setImages(row.images.map((x, j) => (j === i ? { ...x, kind: e.target.value as LineupImage["kind"] } : x)))}>
                      <option value="position">{t("nade.where")}</option>
                      <option value="aim">{t("nade.aim")}</option>
                      <option value="result">{t("nade.result")}</option>
                    </Select>
                    <Input value={img.credit} maxLength={80} placeholder={t("adm.f.credit")} onChange={(e) => setImages(row.images.map((x, j) => (j === i ? { ...x, credit: e.target.value } : x)))} />
                    <div className="flex justify-between">
                      <div className="flex gap-1">
                        <button type="button" disabled={i === 0} onClick={() => { const a = [...row.images]; [a[i - 1], a[i]] = [a[i], a[i - 1]]; setImages(a); }} className="grid h-8 w-8 place-items-center rounded-full text-ink-faint hover:bg-ink/[0.06] disabled:opacity-30">
                          <ArrowUp size={14} />
                        </button>
                        <button type="button" disabled={i === row.images.length - 1} onClick={() => { const a = [...row.images]; [a[i + 1], a[i]] = [a[i], a[i + 1]]; setImages(a); }} className="grid h-8 w-8 place-items-center rounded-full text-ink-faint hover:bg-ink/[0.06] disabled:opacity-30">
                          <ArrowDown size={14} />
                        </button>
                      </div>
                      <button type="button" onClick={() => setImages(row.images.filter((_, j) => j !== i))} className="grid h-8 w-8 place-items-center rounded-full text-ink-faint hover:bg-ink/[0.06] hover:text-bad" aria-label="remove">
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
            {row.images.length < 8 && (
              <div className="flex flex-wrap items-end gap-2">
                <div className="min-w-[240px] flex-1">
                  <Field label={t("adm.f.imgUrl")}>
                    <Input value={imgUrl} onChange={(e) => setImgUrl(e.target.value)} placeholder="https://…/shot.jpg" />
                  </Field>
                </div>
                <Button
                  type="button"
                  disabled={!HTTPS_RE.test(imgUrl.trim())}
                  onClick={() => {
                    setImages([...row.images, { src: imgUrl.trim(), kind: (["position", "aim", "result"] as const)[Math.min(row.images.length, 2)], credit: "" }]);
                    setImgUrl("");
                  }}
                >
                  <Link2 size={15} /> {t("adm.f.addUrl")}
                </Button>
                <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp,image/gif" multiple hidden onChange={(e) => upload(e.target.files)} />
                <Button type="button" onClick={() => fileRef.current?.click()} disabled={uploading}>
                  {uploading ? <Loader2 size={15} className="animate-spin" /> : <Upload size={15} />} {t("adm.f.upload")}
                </Button>
              </div>
            )}
            <p className="flex items-center gap-1.5 text-[12px] text-ink-faint">
              <ImagePlus size={13} /> {t("adm.f.uploadHint")}
            </p>
          </Section>

          <Section title={t("adm.sec.source")}>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field label={`${t("adm.f.source")} *`}>
                <Select value={row.meta.sourceId} onChange={(e) => setMeta({ sourceId: e.target.value })}>
                  <option value="">—</option>
                  {sources.map((s) => (
                    <option key={s.id} value={s.id}>{s.name}</option>
                  ))}
                </Select>
              </Field>
              <Field label={t("adm.f.status")}>
                <Select value={row.meta.status} onChange={(e) => setMeta({ status: e.target.value as GrenadeRow["meta"]["status"] })}>
                  {STATUS_LIST.map((s) => (
                    <option key={s} value={s}>{L.status[s]}</option>
                  ))}
                </Select>
              </Field>
              <Field label={t("adm.f.srcUrl")}>
                <Input value={row.meta.url ?? ""} onChange={(e) => setMeta({ url: e.target.value })} placeholder="https://…" />
              </Field>
              <Field label={t("adm.f.author")}>
                <Input value={row.meta.author ?? ""} maxLength={120} onChange={(e) => setMeta({ author: e.target.value })} />
              </Field>
              <Field label={t("adm.f.checkedAt")}>
                <Input type="date" value={row.meta.checkedAt} onChange={(e) => setMeta({ checkedAt: e.target.value })} />
              </Field>
            </div>
            <Link to="/admin/sources" className="inline-block text-[12px] font-medium text-accent">
              + {t("adm.src.new")}
            </Link>
          </Section>
        </div>

        <aside className="space-y-3 xl:sticky xl:top-24 xl:self-start">
          <div className="tag-label">{t("adm.sec.preview")}</div>
          {preview ? <GrenadeCard g={preview} onOpen={() => {}} /> : <div className="rounded-3xl bg-ink/[0.03] p-8 text-center text-[13px] text-ink-faint ring-1 ring-inset ring-line">—</div>}
          {pr && (pr.required.length > 0 || !pr.https || !pr.youtube) && (
            <ul className="space-y-1 rounded-2xl bg-warn/10 p-3 text-[12px] text-warn ring-1 ring-inset ring-warn/30">
              {pr.required.length > 0 && <li>{t("adm.err.required", { fields: pr.required.join(", ") })}</li>}
              {!pr.https && <li>{t("adm.err.https")}</li>}
              {!pr.youtube && <li>{t("adm.err.youtube")}</li>}
            </ul>
          )}
        </aside>
      </div>
    </div>
  );
}
