import { WalletCards } from "lucide-react";
import Link from "next/link";
import { AnalyticsView } from "@/components/analytics/AnalyticsView";
import { AccountSwitcher } from "@/components/dashboard/AccountSwitcher";
import { SimulationAssetChips } from "@/components/simulation/SimulationAssetChips";
import { PageHeader } from "@/components/ui/PageHeader";
import { WorkspaceErrorState } from "@/components/ui/WorkspaceErrorState";
import {
  getAnalyticsTradesForPortfolio,
  firstError,
  getPortfolioAssetLinks,
  getPortfolios,
  type AnalyticsTradeRecord,
} from "@/lib/data/workspace";
import { resolveActivePortfolio } from "@/lib/portfolio/active.server";
import {
  calculateTradingAnalytics,
  simulationAssetsFromLinks,
} from "@/lib/tradingAnalytics";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Análisis",
  description:
    "Motor estadístico de Racha: salud de cuenta, edge por operación, riesgo diario, desgloses, rachas y análisis de día siguiente.",
};

type AnalyticsPageProps = {
  searchParams: Promise<{ cuenta?: string | string[] }>;
};

export default async function AnalyticsPage({ searchParams }: AnalyticsPageProps) {
  const params = await searchParams;
  const requestedId = Array.isArray(params.cuenta) ? params.cuenta[0] : params.cuenta;

  const [portfoliosResult, linksResult] = await Promise.all([
    getPortfolios(),
    getPortfolioAssetLinks(),
  ]);

  const portfolios = portfoliosResult.data ?? [];
  const selected = await resolveActivePortfolio(portfolios, requestedId);

  let trades: AnalyticsTradeRecord[] = [];
  let tradesError = null;

  if (selected) {
    const tradesResult = await getAnalyticsTradesForPortfolio(selected.id);
    trades = tradesResult.data ?? [];
    tradesError = tradesResult.error;
  }

  const error = firstError(portfoliosResult, linksResult) ?? tradesError;

  const activeLinks = selected
    ? (linksResult.data ?? []).filter(
        (link) => link.portfolio_id === selected.id && link.activo_en_simulacion,
      )
    : [];
  const simulationAssets = simulationAssetsFromLinks(activeLinks);

  const analytics = selected
    ? calculateTradingAnalytics({
        trades,
        portfolio: selected,
        assets: simulationAssets,
        now: new Date(),
      })
    : null;

  const switcherPortfolios = portfolios.map(({ id, nombre }) => ({ id, nombre }));
  const portfolioLinks = selected
    ? (linksResult.data ?? [])
        .filter((link) => link.portfolio_id === selected.id)
        .sort((a, b) => a.asset.orden_intradia - b.asset.orden_intradia)
    : [];

  return (
    <div className="pb-1">
      <PageHeader
        eyebrow="Motor estadístico"
        title={
          <>
            Tu ventaja, <span className="text-mint">en números.</span>
          </>
        }
        description="Salud de prop firm, edge por operación, riesgo diario y patrones. Calculado en vivo con tus operaciones reales y los activos activos de la simulación."
        action={
          portfolios.length > 0 ? (
            <AccountSwitcher
              portfolios={switcherPortfolios}
              selectedId={selected?.id ?? ""}
              basePath="/analitica"
            />
          ) : undefined
        }
      />

      {error ? (
        <div className="mt-7">
          <WorkspaceErrorState error={error} />
        </div>
      ) : !selected || !analytics ? (
        <section className="surface-card rise-late mt-7 overflow-hidden" aria-labelledby="analytics-no-account-title">
          <div className="hairline-top" aria-hidden="true" />
          <div className="flex flex-col items-start gap-5 p-6 sm:p-8">
            <span className="flex size-12 items-center justify-center rounded-2xl border border-mint/15 bg-mint/[0.05] text-mint/85">
              <WalletCards className="size-5" strokeWidth={1.7} aria-hidden="true" />
            </span>
            <div>
              <p className="eyebrow text-mint/75">Cuenta pendiente</p>
              <h2
                id="analytics-no-account-title"
                className="mt-2.5 text-[22px] font-semibold tracking-[-0.035em] text-ink"
              >
                El motor necesita una cuenta activa
              </h2>
              <p className="mt-2 max-w-xl text-sm leading-relaxed text-mist">
                No encontramos un portafolio para tu usuario. Vuelve a ejecutar{" "}
                <code className="rounded bg-white/[0.04] px-1.5 py-0.5 font-mono text-[12px] text-mist">
                  schema_supabase.sql
                </code>{" "}
                en el SQL Editor de Supabase y recarga la página.
              </p>
            </div>
            <Link href="/" className="btn-ghost px-4">
              Volver al panel
            </Link>
          </div>
        </section>
      ) : (
        <>
          <SimulationAssetChips
            key={selected.id}
            portfolioId={selected.id}
            links={portfolioLinks.map((link) => ({
              id: link.id,
              portfolio_id: link.portfolio_id,
              asset_id: link.asset_id,
              activo_en_simulacion: link.activo_en_simulacion,
              asset: {
                simbolo: link.asset.simbolo,
                orden_intradia: link.asset.orden_intradia,
              },
            }))}
          />
          <AnalyticsView analytics={analytics} />
        </>
      )}
    </div>
  );
}
