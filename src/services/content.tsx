import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { CsMap, Exercise, Grenade, MapId, PlaybookEntry, Source, Tactic, TrainingProgram, WorkshopMap } from "@/types/content";
import { MAPS } from "@/data/maps";
import { GRENADES } from "@/data/grenades";
import { TACTICS } from "@/data/tactics";
import { EXERCISES, PROGRAMS, WORKSHOP_MAPS } from "@/data/training";
import { PLAYBOOK } from "@/data/playbook";
import { SOURCES } from "@/data/sources";
import { SOURCE_DESC } from "@/i18n/content/sources";
import { useAppStore } from "@/store/useAppStore";
import { getSupabase } from "@/lib/supabase";
import { useLang } from "@/i18n";
import { localizer } from "@/i18n/content";
import { fetchCatalog, rowToGrenade, rowToSource, type GrenadeRow, type SourceRow } from "./catalog";

/**
 * Content repository.
 *
 * Lineups and sources come from the database (`grenades`, `sources` — edited in the admin panel).
 * The built-in data (src/data/*) is used only until the database answers, or when it can't be reached.
 * Local user content (Library) is layered on top.
 */
export interface ContentState {
  maps: CsMap[];
  grenades: Grenade[];
  tactics: Tactic[];
  exercises: Exercise[];
  programs: TrainingProgram[];
  playbook: PlaybookEntry[];
  sources: Source[];
  workshopMaps: WorkshopMap[];
  remote: { enabled: boolean; loading: boolean; error: string | null; count: number; lastSync: string | null };
  refresh(): Promise<void>;
  sourceById(id: string): Source | undefined;
  mapById(id: MapId): CsMap | undefined;
}


const Ctx = createContext<ContentState | null>(null);

function mergeById<T extends { id: string }>(...layers: T[][]): T[] {
  const map = new Map<string, T>();
  for (const layer of layers) for (const item of layer) map.set(item.id, item);
  return [...map.values()];
}

export function ContentProvider({ children }: { children: ReactNode }) {
  const user = useAppStore((s) => s.user);
  const lang = useLang();
  const [catalog, setCatalog] = useState<{ grenades: GrenadeRow[]; sources: SourceRow[] } | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastSync, setLastSync] = useState<string | null>(null);
  const enabled = !!getSupabase();

  const refresh = useCallback(async () => {
    if (!getSupabase()) return;
    setLoading(true);
    setError(null);
    try {
      const data = await fetchCatalog();
      // An empty catalog means the seed hasn't run yet — keep the built-in data.
      setCatalog(data && data.grenades.length > 0 ? data : null);
      setLastSync(new Date().toISOString());
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const value = useMemo<ContentState>(() => {
    const L = localizer(lang);
    const timingsFor = (m: CsMap) => [...m.timings, ...(user.timings[m.id] ?? [])];
    const maps = MAPS.map((m) => L.map({ ...m, timings: timingsFor(m) }));
    const builtinSources = SOURCES.map((x) => ({ ...x, description: SOURCE_DESC[x.id]?.[lang] ?? x.description }));
    const sources = mergeById<Source>(builtinSources, (catalog?.sources ?? []).map((r) => rowToSource(r, lang)), user.sources);
    const baseGrenades = catalog ? catalog.grenades.map((r) => rowToGrenade(r, lang)) : GRENADES.map(L.grenade);

    return {
      maps,
      grenades: mergeById<Grenade>(baseGrenades, user.grenades.map(L.grenade)),
      tactics: mergeById(TACTICS, user.tactics).map(L.tactic),
      exercises: EXERCISES.map(L.exercise),
      programs: PROGRAMS.map(L.program),
      playbook: mergeById(PLAYBOOK, user.playbook).map(L.playbook),
      sources,
      workshopMaps: WORKSHOP_MAPS.map(L.workshop),
      remote: { enabled, loading, error, count: catalog?.grenades.length ?? 0, lastSync },
      refresh,
      sourceById: (id) => sources.find((s) => s.id === id),
      mapById: (id) => maps.find((m) => m.id === id),
    };
  }, [catalog, user, enabled, loading, error, lastSync, refresh, lang]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useContent(): ContentState {
  const v = useContext(Ctx);
  if (!v) throw new Error("useContent must be used inside <ContentProvider>");
  return v;
}

/** Set of ids that came from the user (for delete buttons / badges) */
export function useUserIds() {
  const user = useAppStore((s) => s.user);
  return useMemo(
    () => new Set([...user.grenades, ...user.tactics, ...user.playbook, ...user.sources].map((x) => x.id)),
    [user],
  );
}
