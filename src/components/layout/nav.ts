import { House, Map, Bomb, ScanSearch, Puzzle, Library, Heart, Settings } from "lucide-react";
import type { UIKey } from "@/i18n";

export const NAV_MAIN: { to: string; key: UIKey; icon: typeof Map; end?: boolean; mobile?: boolean }[] = [
  { to: "/", key: "nav.home", icon: House, end: true, mobile: true },
  { to: "/lookup", key: "nav.lookup", icon: ScanSearch, mobile: true },
  { to: "/grenades", key: "nav.grenades", icon: Bomb, mobile: true },
  { to: "/maps", key: "nav.maps", icon: Map, mobile: true },
  { to: "/pulse", key: "nav.pulse", icon: Puzzle },
];

export const NAV_SECONDARY: { to: string; key: UIKey; icon: typeof Map }[] = [
  { to: "/favorites", key: "nav.favorites", icon: Heart },
  { to: "/library", key: "nav.sources", icon: Library },
  { to: "/settings", key: "nav.settings", icon: Settings },
];
