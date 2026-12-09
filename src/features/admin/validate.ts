import type { GrenadeRow } from "@/services/catalog";

export const ID_RE = /^[a-z0-9][a-z0-9-]{2,63}$/;
export const HTTPS_RE = /^https:\/\/[^\s"'<>]+$/;
export const YT_RE = /^https:\/\/(www\.)?(youtube\.com\/watch\?v=|youtu\.be\/)[A-Za-z0-9_-]{11}([&?#][A-Za-z0-9_=&%.-]*)?$/;
export const TAG_RE = /^[a-z0-9 -]{1,32}$/;

/** Same rules as the database trigger, checked before sending so errors are friendly. Returns i18n-ready problems. */
export function problems(r: GrenadeRow): { required: string[]; https: boolean; youtube: boolean; id: boolean; tags: boolean } {
  const en = r.content.en;
  const required: string[] = [];
  if (!en.title.trim()) required.push("EN title");
  if (!en.position.trim()) required.push("EN position");
  if (!en.aim.trim()) required.push("EN aim");
  if (!en.purpose.trim()) required.push("EN purpose");
  if (!en.instructions.filter((s) => s.trim()).length) required.push("EN steps");
  if (!r.from_id) required.push("from");
  if (!r.to_id) required.push("to");
  if (!r.meta.sourceId) required.push("source");
  const https = r.images.every((i) => HTTPS_RE.test(i.src)) && (!r.meta.url || HTTPS_RE.test(r.meta.url));
  return { required, https, youtube: !r.video_url || YT_RE.test(r.video_url), id: ID_RE.test(r.id), tags: r.tags.every((t) => TAG_RE.test(t)) };
}

export const slug = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
