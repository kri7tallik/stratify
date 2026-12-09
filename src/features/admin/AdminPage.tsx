import { NavLink, Outlet } from "react-router-dom";
import { Bomb, History, Library, Users } from "lucide-react";
import { Page } from "@/components/ui";
import { cn } from "@/lib/cn";
import { useT, type UIKey } from "@/i18n";
import { AdminGate } from "./MfaGate";

const TABS: { to: string; key: UIKey; icon: typeof Bomb; end?: boolean }[] = [
  { to: "/admin", key: "adm.tab.nades", icon: Bomb, end: true },
  { to: "/admin/sources", key: "adm.tab.sources", icon: Library },
  { to: "/admin/admins", key: "adm.tab.admins", icon: Users },
  { to: "/admin/audit", key: "adm.tab.audit", icon: History },
];

export function AdminPage() {
  const t = useT();
  return (
    <AdminGate>
      <Page>
        <div className="mb-6 flex flex-wrap items-center gap-4">
          <h1 className="font-hero text-[30px] font-semibold">{t("adm.title")}</h1>
          <nav className="flex flex-wrap gap-1 rounded-full bg-ink/[0.04] p-1 ring-1 ring-inset ring-line">
            {TABS.map(({ to, key, icon: Icon, end }) => (
              <NavLink key={to} to={to} end={end} className={({ isActive }) => cn("flex h-9 items-center gap-1.5 rounded-full px-4 text-[13px] font-medium transition", isActive ? "bg-ink text-bg" : "text-ink-muted hover:text-ink")}>
                <Icon size={15} /> {t(key)}
              </NavLink>
            ))}
          </nav>
        </div>
        <Outlet />
      </Page>
    </AdminGate>
  );
}
