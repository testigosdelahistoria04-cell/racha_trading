import { AssetsManager } from "@/components/assets/AssetsManager";

export const metadata = {
  title: "Activos",
  description:
    "Catálogo editable de activos de Racha: R:R objetivo, desplazamiento de jornada y orden intradía.",
};

export default function AssetsPage() {
  return <AssetsManager />;
}
