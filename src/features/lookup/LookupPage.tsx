import { useState } from "react";
import { Link } from "react-router-dom";
import { Page, PageHeader } from "@/components/ui";
import { useT } from "@/i18n";
import { LookupSearch } from "./LookupSearch";
import { clearRecent, readRecent } from "./api";

export function LookupPage() {
  const t = useT();
  const [recent, setRecent] = useState(readRecent);
  return (
    <Page className="max-w-4xl">
      <PageHeader kicker="Steam · FACEIT · Leetify" title={t("lk.title")} description={t("home.lead")} />
      <LookupSearch autoFocus />
      <p className="mt-3 px-5 text-[12px] text-ink-faint">{t("home.hint")}</p>

      {recent.length > 0 && (
        <div className="mt-10">
          <div className="mb-3 flex items-center justify-between">
            <span className="tag-label">{t("lk.recent")}</span>
            <button
              onClick={() => {
                clearRecent();
                setRecent([]);
              }}
              className="text-[12px] text-ink-faint transition hover:text-ink"
            >
              {t("lk.clear")}
            </button>
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {recent.map((r) => (
              <Link key={r.steam64} to={`/player/${r.steam64}`} className="flex items-center gap-3 rounded-2xl bg-bg-raised p-2.5 ring-1 ring-inset ring-line transition hover:ring-line-strong">
                {r.avatar ? <img src={r.avatar} alt="" className="h-10 w-10 rounded-xl object-cover" referrerPolicy="no-referrer" /> : <span className="h-10 w-10 rounded-xl bg-sunken" />}
                <div className="min-w-0">
                  <div className="truncate text-[14px] font-medium">{r.name}</div>
                  <div className="font-mono text-[11px] text-ink-faint">{r.steam64}</div>
                </div>
              </Link>
            ))}
          </div>
        </div>
      )}
    </Page>
  );
}
