import { PortfoliosManager } from "@/components/portfolios/PortfoliosManager";
import {
  firstError,
  getAssets,
  getPortfolioAssetLinks,
  getPortfolios,
} from "@/lib/data/workspace";
import { resolveActivePortfolio } from "@/lib/portfolio/active.server";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Cuentas",
  description:
    "Gestión completa de portafolios de Racha: capital, riesgo, drawdowns, interés compuesto y activos vinculados.",
};

export default async function AccountsPage() {
  const [portfoliosResult, assetsResult, linksResult] = await Promise.all([
    getPortfolios(),
    getAssets(),
    getPortfolioAssetLinks(),
  ]);

  const portfolios = portfoliosResult.data ?? [];
  const activePortfolio = await resolveActivePortfolio(portfolios);

  return (
    <PortfoliosManager
      portfolios={portfolios}
      assets={assetsResult.data ?? []}
      links={linksResult.data ?? []}
      activePortfolioId={activePortfolio?.id ?? null}
      loadError={firstError(portfoliosResult, assetsResult, linksResult)}
    />
  );
}
