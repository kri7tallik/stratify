import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { ArrowRight, BarChart3, Bomb, Puzzle, ScanSearch, ShieldCheck } from "lucide-react";
import { Page, Card, Button, Stagger, Rise } from "@/components/ui";
import { radarUrl } from "@/components/map/MapSchematic";
import { useContent } from "@/services/content";
import { useT, type UIKey } from "@/i18n";
import { useAuth } from "@/features/auth/AuthProvider";
import { LookupSearch } from "@/features/lookup/LookupSearch";

const ease = [0.2, 0.7, 0.2, 1] as const;

export function HomePage() {
  const t = useT();
  const { maps, grenades } = useContent();
  const { user, profile } = useAuth();
  const mapsWithNades = maps.filter((m) => grenades.some((g) => g.map === m.id));

  const features: { to: string; icon: typeof Bomb; title: UIKey; text: string }[] = [
    { to: "/lookup", icon: ScanSearch, title: "home.f.lookup", text: t("home.f.lookupText") },
    { to: "/grenades", icon: Bomb, title: "home.f.nades", text: t("home.f.nadesText", { n: grenades.length, m: mapsWithNades.length }) },
    { to: "/pulse", icon: Puzzle, title: "home.f.pulse", text: t("home.f.pulseText") },
  ];

  return (
    <Page>
      {/* HERO */}
      <section className="relative mx-auto max-w-5xl pb-14 pt-6 text-center sm:pt-14">
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, ease }} className="tag-label mx-auto mb-5 inline-flex items-center gap-2 rounded-full bg-bg-raised px-3 py-1.5 ring-1 ring-inset ring-line">
          <span className="h-2 w-2 rounded-full bg-accent" /> {t("home.kicker")}
        </motion.div>
        <motion.h1 initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, ease, delay: 0.05 }} className="font-hero text-[36px] font-semibold leading-[1.05] tracking-tight sm:text-[56px]">
          {t("home.title1")}
          <br />
          <span className="text-ink-faint">{t("home.title2")}</span>
        </motion.h1>
        <motion.p initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, ease, delay: 0.12 }} className="mx-auto mt-5 max-w-2xl text-[15px] leading-relaxed text-ink-muted sm:text-[17px]">
          {t("home.lead")}
        </motion.p>
        <motion.div initial={{ opacity: 0, y: 10, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ duration: 0.6, ease, delay: 0.2 }} className="mx-auto mt-8 max-w-2xl">
          <LookupSearch autoFocus />
          <p className="mt-3 text-[12px] text-ink-faint">{t("home.hint")}</p>
          {profile?.steam_id && (
            <Link to={`/player/${profile.steam_id}`} className="mt-4 inline-flex items-center gap-2 rounded-full bg-ink px-4 py-2 text-[13px] font-medium text-bg transition hover:opacity-90">
              <BarChart3 size={15} /> {t("home.myStats")}
            </Link>
          )}
        </motion.div>
      </section>

      {/* FEATURES */}
      <Stagger className="grid grid-cols-1 gap-3 md:grid-cols-3">
        {features.map(({ to, icon: Icon, title, text }) => (
          <Rise key={to}>
            <Link to={to} className="block h-full">
              <Card interactive className="h-full" inner="flex h-full flex-col p-6">
                <span className="grid h-11 w-11 place-items-center rounded-2xl bg-accent text-on-accent">
                  <Icon size={20} />
                </span>
                <h2 className="mt-5 font-display text-[19px] font-semibold">{t(title)}</h2>
                <p className="mt-2 flex-1 text-[14px] leading-relaxed text-ink-muted">{text}</p>
                <span className="mt-5 inline-flex items-center gap-1.5 text-[13px] font-semibold text-accent">
                  {t("home.open")} <ArrowRight size={14} className="transition group-hover/card:translate-x-1" />
                </span>
              </Card>
            </Link>
          </Rise>
        ))}
      </Stagger>

      {/* MAPS STRIP */}
      <section className="mt-14">
        <div className="mb-4 flex items-end justify-between">
          <h2 className="font-display text-[20px] font-semibold">{t("home.maps")}</h2>
          <Link to="/maps" className="text-[13px] font-medium text-ink-muted hover:text-ink">
            {t("home.open")} →
          </Link>
        </div>
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-5 lg:grid-cols-9">
          {maps.map((m, i) => (
            <motion.div key={m.id} initial={{ opacity: 0, y: 10 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ delay: i * 0.04, duration: 0.4, ease }}>
              <Link to={`/maps/${m.id}`} className="screen group block overflow-hidden rounded-2xl ring-1 ring-inset ring-line">
                <div className="aspect-square p-1.5">
                  <img src={radarUrl(m.id)} alt="" loading="lazy" className="h-full w-full object-contain opacity-80 transition duration-500 group-hover:scale-110 group-hover:opacity-100" />
                </div>
                <div className="flex items-center justify-between px-2.5 pb-2 text-[12px] font-medium text-white">
                  {m.name}
                  <span className="font-mono text-[10px] text-white/50">{grenades.filter((g) => g.map === m.id).length}</span>
                </div>
              </Link>
            </motion.div>
          ))}
        </div>
      </section>

      {/* CTA */}
      {!user && (
        <motion.section initial={{ opacity: 0, y: 14 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ duration: 0.5, ease }} className="mt-14">
          <div className="relative overflow-hidden rounded-[28px] bg-ink p-8 text-bg sm:p-10">
            <div className="pointer-events-none absolute -right-20 -top-20 h-72 w-72 rounded-full bg-accent/30 blur-3xl" />
            <div className="relative flex flex-wrap items-center justify-between gap-6">
              <div className="max-w-xl">
                <div className="flex items-center gap-2 text-[13px] opacity-70">
                  <ShieldCheck size={15} /> Steam · Email
                </div>
                <h2 className="mt-2 font-hero text-[28px] font-semibold leading-tight">{t("home.ctaTitle")}</h2>
                <p className="mt-2 text-[14px] leading-relaxed opacity-75">{t("home.ctaText")}</p>
              </div>
              <Link to="/register">
                <Button variant="primary" size="lg">
                  {t("home.ctaBtn")} <ArrowRight size={16} />
                </Button>
              </Link>
            </div>
          </div>
        </motion.section>
      )}

      <p className="mt-12 text-center text-[12px] text-ink-faint">
        {t("home.sources")} {t("lk.disclaimer")}
      </p>
    </Page>
  );
}
