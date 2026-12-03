import { Download, Code2, Users, Ban, UserRound, BellRing, Palette, KeyRound, Keyboard } from "lucide-react";
import { Page, PageHeader, SectionTitle, Card, Button, Stagger, Rise } from "@/components/ui";
import { openExternal } from "@/lib/open";
import { useT, type UIKey } from "@/i18n";
import manifest from "../../../extensions/pulse-faceit/manifest.json";

const SITE = "https://kri7tallik.github.io/stratify/";
const DOWNLOAD_URL = `${SITE}downloads/pulse-faceit.zip`;
const SOURCE_URL = "https://github.com/kri7tallik/stratify/tree/main/extensions/pulse-faceit";

const FEATURES: { icon: typeof Users; title: UIKey; text: UIKey }[] = [
  { icon: Users, title: "pulse.f.room", text: "pulse.f.roomText" },
  { icon: Ban, title: "pulse.f.veto", text: "pulse.f.vetoText" },
  { icon: UserRound, title: "pulse.f.profile", text: "pulse.f.profileText" },
  { icon: BellRing, title: "pulse.f.qol", text: "pulse.f.qolText" },
  { icon: Palette, title: "pulse.f.theme", text: "pulse.f.themeText" },
];

function Steps({ title, items, note }: { title: string; items: string[]; note?: string }) {
  return (
    <Card className="h-full" inner="p-5">
      <h3 className="font-display text-[16px] font-semibold">{title}</h3>
      <ol className="mt-4 space-y-3">
        {items.map((s, i) => (
          <li key={i} className="flex gap-3 text-[14px] leading-relaxed">
            <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-accent font-mono text-[11px] font-semibold text-on-accent">{i + 1}</span>
            <span className="select-text pt-0.5">{s}</span>
          </li>
        ))}
      </ol>
      {note && <p className="mt-4 text-[12px] text-ink-faint">{note}</p>}
    </Card>
  );
}

export function PulsePage() {
  const t = useT();
  return (
    <Page>
      <PageHeader
        kicker={t("pulse.kicker")}
        title={t("nav.pulse")}
        description={t("pulse.lead")}
        actions={
          <>
            <Button variant="primary" size="lg" onClick={() => openExternal(DOWNLOAD_URL)}>
              <Download size={16} /> {t("pulse.download")} .zip
            </Button>
            <Button size="lg" onClick={() => openExternal(SOURCE_URL)}>
              <Code2 size={16} /> {t("pulse.source")}
            </Button>
          </>
        }
      />
      <div className="-mt-4 mb-2 flex flex-wrap gap-x-4 gap-y-1 font-mono text-[12px] text-ink-faint">
        <span>{t("pulse.version", { v: manifest.version })}</span>
        <span>{t("pulse.browsers")}</span>
      </div>

      <SectionTitle>{t("pulse.features")}</SectionTitle>
      <Stagger className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
        {FEATURES.map(({ icon: Icon, title, text }) => (
          <Rise key={title}>
            <Card className="h-full" inner="p-5">
              <Icon size={20} className="text-accent" />
              <h3 className="mt-3 font-display text-[16px] font-semibold">{t(title)}</h3>
              <p className="mt-1.5 text-[14px] leading-relaxed text-ink-muted">{t(text)}</p>
            </Card>
          </Rise>
        ))}
        <Rise>
          <Card className="h-full" inner="p-5">
            <Keyboard size={20} className="text-accent" />
            <p className="mt-3 text-[14px] leading-relaxed text-ink-muted">{t("pulse.hotkey")}</p>
          </Card>
        </Rise>
      </Stagger>

      <SectionTitle>{t("pulse.install")}</SectionTitle>
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
        <Steps title={t("pulse.chrome")} items={[t("pulse.chrome1"), t("pulse.chrome2"), t("pulse.chrome3")]} />
        <Steps title={t("pulse.ff")} items={[t("pulse.ff1"), t("pulse.ff2")]} note={t("pulse.ff3")} />
        <Card className="h-full" inner="p-5">
          <h3 className="flex items-center gap-2 font-display text-[16px] font-semibold">
            <KeyRound size={18} className="text-accent" /> {t("pulse.key")}
          </h3>
          <ol className="mt-4 space-y-3">
            {(["pulse.key1", "pulse.key2", "pulse.key3"] as const).map((k, i) => (
              <li key={k} className="flex gap-3 text-[14px] leading-relaxed">
                <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-accent font-mono text-[11px] font-semibold text-on-accent">{i + 1}</span>
                <span className="select-text pt-0.5">{t(k)}</span>
              </li>
            ))}
          </ol>
          <p className="mt-4 text-[12px] text-ink-faint">{t("pulse.keyNote")}</p>
        </Card>
      </div>

      <p className="mt-8 text-[12px] text-ink-faint">{t("pulse.disclaimer")}</p>
    </Page>
  );
}
