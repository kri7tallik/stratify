import { Monitor, Moon, Sun } from "lucide-react";
import { Page, PageHeader, Card, CardHeader } from "@/components/ui";
import { useAppStore } from "@/store/useAppStore";
import { LANGS, useLang, useT } from "@/i18n";
import { switchTheme } from "@/lib/theme";
import type { ThemePref } from "@/store/useAppStore";
import { cn } from "@/lib/cn";

export function SettingsPage() {
  const setLang = useAppStore((s) => s.setLang);
  const lang = useLang();
  const t = useT();
  return (
    <Page className="max-w-4xl">
      <PageHeader title={t("set.title")} />

      <Card className="mb-4">
        <CardHeader title={t("set.language")} />
        <div className="grid grid-cols-1 gap-2 p-5 sm:grid-cols-3">
          {LANGS.map((l) => (
            <button
              key={l.id}
              onClick={() => setLang(l.id)}
              data-active={lang === l.id ? "true" : undefined}
              className={cn("flex items-center gap-3 rounded-2xl px-4 py-3 text-left ring-1 ring-inset transition", lang === l.id ? "bg-ink text-bg ring-ink" : "bg-sunken ring-line hover:ring-line-strong")}
            >
              <span className={cn("font-hero text-xl font-semibold", lang === l.id ? "text-bg" : "text-ink-faint")}>{l.short}</span>
              <span className="text-[13px] font-medium">{l.label}</span>
            </button>
          ))}
        </div>
      </Card>

      <ThemeCard />
    </Page>
  );
}

const THEMES: { id: ThemePref; icon: typeof Sun; key: "theme.light" | "theme.dark" | "theme.system" }[] = [
  { id: "light", icon: Sun, key: "theme.light" },
  { id: "dark", icon: Moon, key: "theme.dark" },
  { id: "system", icon: Monitor, key: "theme.system" },
];

function ThemeCard() {
  const t = useT();
  const theme = useAppStore((s) => s.theme);
  return (
    <Card className="mb-4">
      <CardHeader title={t("theme.title")} />
      <div className="grid grid-cols-1 gap-2 p-5 sm:grid-cols-3">
        {THEMES.map(({ id, icon: Icon, key }) => (
          <button
            key={id}
            onClick={() => switchTheme(id)}
            className={cn("flex items-center gap-3 rounded-2xl px-4 py-3 text-left ring-1 ring-inset transition", theme === id ? "bg-ink text-bg ring-ink" : "bg-sunken ring-line hover:ring-line-strong")}
          >
            <Icon size={18} />
            <span className="text-[13px] font-medium">{t(key)}</span>
          </button>
        ))}
      </div>
    </Card>
  );
}
