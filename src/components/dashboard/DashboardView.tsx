"use client";

import { WalletCards } from "lucide-react";
import Link from "next/link";
import { HealthSection } from "@/components/analytics/AnalyticsView";
import { AccountAssetsCard } from "@/components/dashboard/AccountAssetsCard";
import { AccountDnaCard } from "@/components/dashboard/AccountDnaCard";
import { AccountSwitcher } from "@/components/dashboard/AccountSwitcher";
import { EquityCurveChart } from "@/components/dashboard/EquityCurveChart";
import { MetricsGrid } from "@/components/dashboard/MetricsGrid";
import { RecentTradesCard } from "@/components/dashboard/RecentTradesCard";
import { useWorkspace } from "@/components/providers/WorkspaceProvider";
import { SimulationAssetChips } from "@/components/simulation/SimulationAssetChips";
import { QuickTradeButton } from "@/components/trades/QuickTradeControls";
import { PageHeader } from "@/components/ui/PageHeader";
import { calculateTradingMetrics, toMetricTrades } from "@/lib/trading/metrics";
import {
  calculateTradingAnalytics,
  simulationAssetsFromLinks,
} from "@/lib/tradingAnalytics";

export function DashboardView() {
  const { links, trades, activePortfolio: selected } = useWorkspace();

  const accountLinks = selected
    ? links
        .filter((link) => link.portfolio_id === selected.id)
        .sort((a, b) => a.asset.orden_intradia - b.asset.orden_intradia)
    : [];

  const portfolioTrades = selected
    ? trades.filter((trade) => trade.portfolio_id === selected.id)
    : [];

  const activeLinks = accountLinks.filter((link) => link.activo_en_simulacion);
  const activeAssetIds = new Set(activeLinks.map((link) => link.asset_id));
  const simulationAssets = simulationAssetsFromLinks(activeLinks);

  // KPIs y curva del panel: solo operaciones de los activos que están DENTRO
  // de la simulación. El historial de la tarjeta inferior muestra todo el diario.
  const simulationTrades = portfolioTrades.filter((trade) => activeAssetIds.has(trade.asset_id));
  const metrics = calculateTradingMetrics(toMetricTrades(simulationTrades));

  const analytics = selected
    ? calculateTradingAnalytics({
        trades: portfolioTrades,
        portfolio: selected,
        assets: simulationAssets,
        now: new Date(),
      })
    : null;

  return (
    <div className="pb-1">
      <PageHeader
        eyebrow="Panel general"
        title={
          <>
            Tu proceso, <span className="text-mint">en claro.</span>
          </>
        }
        description="Una lectura honesta de tu diario: solo lo que registras, sin ruido ni datos de ejemplo."
        action={
          <div className="flex w-full flex-col gap-2.5 sm:w-auto sm:flex-row sm:items-center">
            <QuickTradeButton />
            <AccountSwitcher />
          </div>
        }
      />

      {selected ? <SimulationAssetChips key={selected.id} /> : null}

      {!selected || !analytics ? (
        <section className="surface-card rise-late mt-7 overflow-hidden" aria-labelledby="no-account-title">
          <div className="hairline-top" aria-hidden="true" />
          <div className="flex flex-col items-start gap-5 p-6 sm:p-8">
            <span className="flex size-12 items-center justify-center rounded-2xl border border-mint/15 bg-mint/[0.05] text-mint/85">
              <WalletCards className="size-5" strokeWidth={1.7} aria-hidden="true" />
            </span>
            <div>
              <p className="eyebrow text-mint/75">Cuenta pendiente</p>
              <h2
                id="no-account-title"
                className="mt-2.5 text-[22px] font-semibold tracking-[-0.035em] text-ink"
              >
                Aún no hay una cuenta en este espacio
              </h2>
              <p className="mt-2 max-w-xl text-sm leading-relaxed text-mist">
                Crea tu primera cuenta desde{" "}
                <Link href="/cuentas" className="text-mint underline decoration-mint/30 underline-offset-2 hover:text-mint-bright">
                  Cuentas
                </Link>{" "}
                o vuelve a ejecutar{" "}
                <code className="rounded bg-white/[0.04] px-1.5 py-0.5 font-mono text-[12px] text-mist">
                  schema_supabase.sql
                </code>{" "}
                en el SQL Editor de Supabase y recarga la página.
              </p>
            </div>
            <Link href="/cuentas" className="btn-ghost px-4">
              Ir a Cuentas
            </Link>
          </div>
        </section>
      ) : (
        <div className="mt-4 space-y-4 sm:mt-5 sm:space-y-5">
          <MetricsGrid metrics={metrics} />

          <HealthSection analytics={analytics} />

          <div className="grid gap-4 xl:grid-cols-[minmax(0,1.62fr)_minmax(310px,0.88fr)] xl:gap-5">
            <EquityCurveChart points={metrics.equityCurve} />
            <AccountDnaCard portfolio={selected} />
          </div>

          <div className="grid gap-4 xl:grid-cols-2 xl:gap-5">
            <AccountAssetsCard links={accountLinks} />
            <RecentTradesCard
              trades={portfolioTrades}
              historyHref={`/historial?cuenta=${encodeURIComponent(selected.id)}`}
            />
          </div>
        </div>
      )}
    </div>
  );
}
