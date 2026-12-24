import { AssetsManager } from "@/components/assets/AssetsManager";
import { getAssets } from "@/lib/data/workspace";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Activos",
  description:
    "Catálogo editable de activos de Racha: R:R objetivo, desplazamiento de jornada y orden intradía.",
};

export default async function AssetsPage() {
  const assetsResult = await getAssets();

  return (
    <AssetsManager
      initialAssets={assetsResult.data ?? []}
      loadError={assetsResult.error}
    />
  );
}
