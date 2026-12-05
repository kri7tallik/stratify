/** Visual helpers for CS2 / FACEIT ranks. Colours follow the in-game tiers. */

export function faceitLevelColor(level?: number) {
  if (!level) return "#8a8f98";
  if (level === 1) return "#eeeeee";
  if (level <= 3) return "#1ce400";
  if (level <= 7) return "#ffc800";
  if (level <= 9) return "#ff6309";
  return "#fe1f00";
}

export function premierColor(rating?: number) {
  if (!rating) return "#8a8f98";
  if (rating < 5000) return "#b0c3d9";
  if (rating < 10000) return "#5e98d9";
  if (rating < 15000) return "#4b69ff";
  if (rating < 20000) return "#8847ff";
  if (rating < 25000) return "#d32ce6";
  if (rating < 30000) return "#eb4b4b";
  return "#e4ae39";
}

const COMP = [
  "Unranked", "Silver I", "Silver II", "Silver III", "Silver IV", "Silver Elite", "Silver Elite Master",
  "Gold Nova I", "Gold Nova II", "Gold Nova III", "Gold Nova Master",
  "Master Guardian I", "Master Guardian II", "Master Guardian Elite", "Distinguished Master Guardian",
  "Legendary Eagle", "Legendary Eagle Master", "Supreme Master First Class", "Global Elite",
];
export const compRankName = (n?: number) => (n && n > 0 && n < COMP.length ? COMP[n] : COMP[0]);

export const fmtPremier = (n?: number) => (n ? n.toLocaleString("en-US") : "—");

/** Leetify sometimes returns fractions (0.0179) and sometimes points (+1.79); show as signed points. */
export function fmtLeetRating(v?: number) {
  if (v === undefined) return "—";
  const p = Math.abs(v) < 1 && v !== 0 ? v * 100 : v;
  return `${p > 0 ? "+" : ""}${p.toFixed(2)}`;
}
/** Percent-like values: 0.42 → 42 %, 42 → 42 %. */
export function fmtPct(v?: number, digits = 0) {
  if (v === undefined) return "—";
  const p = v <= 1 ? v * 100 : v;
  return `${p.toFixed(digits)}%`;
}
export const fmtNum = (v?: number, digits = 2) => (v === undefined ? "—" : v.toFixed(digits));
