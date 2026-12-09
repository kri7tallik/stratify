/**
 * Catalog stored in Supabase (editable in the admin panel).
 *
 *   grenades — one row per lineup; texts per language in `content.{en,ru,uk}`
 *   sources  — provenance registry
 *
 * The built-in data in src/data/* is the seed for these tables (scripts/gen-seed.ts)
 * and the offline fallback when the database can't be reached.
 */
import type { Grenade, GrenadeType, LineupImage, MapId, Side, Source, SourceKind, SourceMeta, ThrowType, Difficulty } from "@/types/content";
import type { Lang } from "@/i18n";
import { getSupabase } from "@/lib/supabase";

export interface LangBlock {
  title: string;
  position: string;
  aim: string;
  purpose: string;
  instructions: string[];
  note?: string;
}

export interface GrenadeRow {
  id: string;
  map: MapId;
  side: Side;
  type: GrenadeType;
  from_id: string;
  to_id: string;
  throw_type: ThrowType;
  difficulty: Difficulty;
  tags: string[];
  video_url: string | null;
  images: LineupImage[];
  content: { en: LangBlock; ru?: Partial<LangBlock>; uk?: Partial<LangBlock> };
  meta: Omit<SourceMeta, "note">;
  published: boolean;
  deleted_at: string | null;
  sort: number;
  updated_at?: string;
}

export interface SourceRow {
  id: string;
  name: string;
  kind: SourceKind;
  url: string;
  author: string | null;
  publisher: string | null;
  description: string | null;
  description_ru: string | null;
  description_uk: string | null;
}

export const GRENADE_COLUMNS =
  "id, map, side, type, from_id, to_id, throw_type, difficulty, tags, video_url, images, content, meta, published, deleted_at, sort, updated_at";

/** Row → app model in the requested language (falls back to English field by field). */
export function rowToGrenade(r: GrenadeRow, lang: Lang): Grenade {
  const en = r.content.en;
  const tr = lang === "en" ? undefined : r.content[lang];
  const pick = <K extends keyof LangBlock>(k: K): LangBlock[K] => {
    const v = tr?.[k];
    if (Array.isArray(v) ? v.length > 0 : typeof v === "string" && v.trim()) return v as LangBlock[K];
    return en[k];
  };
  const note = pick("note");
  return {
    id: r.id,
    map: r.map,
    side: r.side,
    type: r.type,
    fromId: r.from_id,
    toId: r.to_id,
    throwType: r.throw_type,
    difficulty: r.difficulty,
    tags: r.tags ?? [],
    videoUrl: r.video_url ?? undefined,
    images: r.images ?? [],
    title: pick("title"),
    position: pick("position"),
    aim: pick("aim"),
    purpose: pick("purpose"),
    instructions: pick("instructions"),
    meta: { ...r.meta, ...(note ? { note } : {}) },
  };
}

export function rowToSource(r: SourceRow, lang: Lang): Source {
  const desc = (lang === "ru" && r.description_ru) || (lang === "uk" && r.description_uk) || r.description || undefined;
  return { id: r.id, name: r.name, kind: r.kind, url: r.url, author: r.author ?? undefined, publisher: r.publisher ?? undefined, description: desc };
}

export async function fetchCatalog(): Promise<{ grenades: GrenadeRow[]; sources: SourceRow[] } | null> {
  const sb = getSupabase();
  if (!sb) return null;
  const [g, s] = await Promise.all([
    sb.from("grenades").select(GRENADE_COLUMNS).is("deleted_at", null).eq("published", true).order("sort").limit(5000),
    sb.from("sources").select("id, name, kind, url, author, publisher, description, description_ru, description_uk").limit(1000),
  ]);
  if (g.error) throw g.error;
  if (s.error) throw s.error;
  return { grenades: (g.data ?? []) as GrenadeRow[], sources: (s.data ?? []) as SourceRow[] };
}
