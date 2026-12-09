import { getSupabase } from "@/lib/supabase";
import { translate } from "@/i18n";
import { useAppStore } from "@/store/useAppStore";
import { GRENADE_COLUMNS, type GrenadeRow, type SourceRow } from "@/services/catalog";

const sb = () => {
  const c = getSupabase();
  if (!c) throw new Error("Supabase is not configured");
  return c;
};

/** Turns PostgREST/Postgres errors into short readable messages. */
export function errText(e: unknown): string {
  const m = e instanceof Error ? e.message : typeof e === "object" && e && "message" in e ? String((e as { message: unknown }).message) : String(e);
  const lang = useAppStore.getState().lang;
  if (/row-level security|permission denied|forbidden/i.test(m)) return translate(lang, "adm.err.rls");
  if (/duplicate key/i.test(m)) return translate(lang, "adm.err.idTaken");
  return m;
}

export async function listGrenades(): Promise<GrenadeRow[]> {
  const { data, error } = await sb().from("grenades").select(GRENADE_COLUMNS).order("map").order("sort").limit(5000);
  if (error) throw error;
  return (data ?? []) as GrenadeRow[];
}

export async function getGrenade(id: string): Promise<GrenadeRow | null> {
  const { data, error } = await sb().from("grenades").select(GRENADE_COLUMNS).eq("id", id).maybeSingle();
  if (error) throw error;
  return data as GrenadeRow | null;
}

export async function saveGrenade(row: GrenadeRow, isNew: boolean) {
  const { updated_at: _u, ...payload } = row;
  void _u;
  const q = isNew ? sb().from("grenades").insert(payload) : sb().from("grenades").update(payload).eq("id", row.id);
  const { error } = await q;
  if (error) throw error;
}

export async function patchGrenade(id: string, patch: Partial<GrenadeRow>) {
  const { error } = await sb().from("grenades").update(patch).eq("id", id);
  if (error) throw error;
}

export async function deleteGrenadeForever(id: string) {
  const { error } = await sb().from("grenades").delete().eq("id", id);
  if (error) throw error;
}

const ALLOWED = ["image/jpeg", "image/png", "image/webp", "image/gif"];
export async function uploadShot(grenadeId: string, file: File): Promise<string> {
  if (!ALLOWED.includes(file.type) || file.size > 5 * 1024 * 1024) throw new Error("file");
  const ext = file.type.split("/")[1].replace("jpeg", "jpg");
  const path = `${grenadeId}/${crypto.randomUUID()}.${ext}`;
  const { error } = await sb().storage.from("lineups").upload(path, file, { contentType: file.type, cacheControl: "31536000", upsert: false });
  if (error) throw error;
  return sb().storage.from("lineups").getPublicUrl(path).data.publicUrl;
}

export async function listSources(): Promise<SourceRow[]> {
  const { data, error } = await sb().from("sources").select("id, name, kind, url, author, publisher, description, description_ru, description_uk").order("name");
  if (error) throw error;
  return (data ?? []) as SourceRow[];
}

export async function saveSource(row: SourceRow, isNew: boolean) {
  const q = isNew ? sb().from("sources").insert(row) : sb().from("sources").update(row).eq("id", row.id);
  const { error } = await q;
  if (error) throw error;
}

export async function deleteSource(id: string) {
  const { error } = await sb().from("sources").delete().eq("id", id);
  if (error) throw error;
}

export interface AdminUser {
  user_id: string;
  username: string | null;
  display_name: string | null;
  avatar_url: string | null;
  created_at: string;
}
export async function listAdmins(): Promise<AdminUser[]> {
  const { data, error } = await sb().rpc("admin_list");
  if (error) throw error;
  return (data ?? []) as AdminUser[];
}
export async function grantAdmin(username: string) {
  const { error } = await sb().rpc("admin_grant", { name: username });
  if (error) throw error;
}
export async function revokeAdmin(userId: string) {
  const { error } = await sb().from("admins").delete().eq("user_id", userId);
  if (error) throw error;
}

export interface AuditRow {
  id: number;
  at: string;
  actor: string | null;
  action: "insert" | "update" | "delete";
  entity: string;
  entity_id: string | null;
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
}
export async function listAudit(limit = 150): Promise<AuditRow[]> {
  const { data, error } = await sb().from("admin_audit").select("*").order("at", { ascending: false }).limit(limit);
  if (error) throw error;
  return (data ?? []) as AuditRow[];
}
