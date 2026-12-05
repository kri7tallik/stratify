import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowRight, Search } from "lucide-react";
import { cn } from "@/lib/cn";
import { useT } from "@/i18n";

/** Big search field: accepts any Steam / FACEIT identifier and opens the player page. */
export function LookupSearch({ className, autoFocus, initial = "" }: { className?: string; autoFocus?: boolean; initial?: string }) {
  const [q, setQ] = useState(initial);
  const nav = useNavigate();
  const t = useT();
  const go = () => {
    const v = q.trim();
    if (v) nav(`/player/${encodeURIComponent(v)}`);
  };
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        go();
      }}
      className={cn("group flex h-16 items-center gap-2 rounded-full bg-bg-raised p-2 pl-5 shadow-float ring-1 ring-inset ring-line transition focus-within:ring-2 focus-within:ring-accent", className)}
    >
      <Search size={20} className="shrink-0 text-ink-faint transition group-focus-within:text-accent" />
      <input
        value={q}
        onChange={(e) => setQ(e.target.value)}
        autoFocus={autoFocus}
        spellCheck={false}
        autoComplete="off"
        placeholder={t("home.placeholder")}
        aria-label={t("lk.title")}
        className="h-full min-w-0 flex-1 bg-transparent text-[15px] text-ink outline-none placeholder:text-ink-faint"
      />
      <button type="submit" disabled={!q.trim()} className="flex h-12 shrink-0 items-center gap-2 rounded-full bg-accent px-5 font-display text-[14px] font-semibold text-on-accent transition hover:bg-accent-soft disabled:opacity-40">
        <span className="hidden sm:inline">{t("home.search")}</span>
        <ArrowRight size={18} />
      </button>
    </form>
  );
}
