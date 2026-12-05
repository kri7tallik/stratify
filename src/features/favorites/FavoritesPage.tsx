import { useNavigate } from "react-router-dom";
import { Heart } from "lucide-react";
import { Page, PageHeader, EmptyState } from "@/components/ui";
import { useContent } from "@/services/content";
import { useAppStore } from "@/store/useAppStore";
import { GrenadeCard } from "@/features/grenades/GrenadeCard";
import { useT } from "@/i18n";

export function FavoritesPage() {
  const favs = useAppStore((s) => s.favorites);
  const { grenades } = useContent();
  const nav = useNavigate();
  const tr = useT();
  const g = favs
    .filter((f) => f.startsWith("grenade:"))
    .map((f) => grenades.find((x) => x.id === f.slice(8)))
    .filter((x): x is NonNullable<typeof x> => !!x);
  return (
    <Page>
      <PageHeader title={tr("fav.title")} />
      {g.length === 0 ? (
        <EmptyState icon={<Heart size={20} />} title={tr("fav.empty")} text={tr("fav.emptyText")} />
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
          {g.map((x) => (
            <GrenadeCard key={x.id} g={x} onOpen={() => nav(`/grenades?id=${x.id}`)} />
          ))}
        </div>
      )}
    </Page>
  );
}
