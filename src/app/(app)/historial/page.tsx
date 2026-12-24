import { BookOpenText, WalletCards } from "lucide-react";
import Link from "next/link";
import { AccountSwitcher } from "@/components/dashboard/AccountSwitcher";
import { QuickTradeButton, TradeRowActions } from "@/components/trades/QuickTradeControls";
import { PageHeader } from "@/components/ui/PageHeader";
import { WorkspaceErrorState } from "@/components/ui/WorkspaceErrorState";
import { getPortfolios, getTradesForPortfolio } from "@/lib/data/workspace";
import {
  cn,
  formatDateShort,
  formatPercent,
  formatR,
  formatRR,
} from "@/lib/format";
import { resolveActivePortfolio } from "@/lib/portfolio/active.server";
import { calculateTradingMetrics, toMetricTrades } from "@/lib/trading/metrics";
import type { Trade } from "@/types/trading";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Historial",
  description: "Historial completo de operaciones reales de Racha, con edición y borrado.",
};

type HistoryPageProps = {
  searchParams: Promise<{ cuenta?: string | string[] }>;
};

function dateYear(value: string): string {
  return value.slice(0, 4);
}

export default async function HistoryPage({ searchParams }: HistoryPageProps) {
  const params = await searchParams;
  const requestedId = Array.isArray(params.cuenta) ? params.cuenta[0] : params.cuenta;

  const portfoliosResult = await getPortfolios();
  const portfolios = portfoliosResult.data ?? [];
  const selected = await resolveActivePortfolio(portfolios, requestedId);

  let trades: Trade[] = [];
  let tradesError = null;

  if (selected) {
    const tradesResult = await getTradesForPortfolio(selected.id);
    trades = tradesResult.data ?? [];
    tradesError = tradesResult.error;
  }

  const error = portfoliosResult.error ?? tradesError;
  const ordered = [...trades].sort(
    (a, b) =>
      b.fecha_operativa.localeCompare(a.fecha_operativa) ||
      (b.created_at ?? "").localeCompare(a.created_at ?? "") ||
      b.id.localeCompare(a.id),
  );
  const summary = calculateTradingMetrics(toMetricTrades(trades));
  const switcherPortfolios = portfolios.map(({ id, nombre }) => ({ id, nombre }));

  return (
    <div className="pb-1">
      <PageHeader
        eyebrow="Diario completo"
        title={
          <>
            Todo tu historial, <span className="text-mint">en orden.</span>
          </>
        }
        description="Cada operación real de la cuenta activa. Edita un registro o elimínalo con confirmación; el análisis se recalcula al instante."
        action={
          <div className="flex w-full flex-col gap-2.5 sm:w-auto sm:flex-row sm:items-center">
            <QuickTradeButton />
            <AccountSwitcher
              portfolios={switcherPortfolios}
              selectedId={selected?.id ?? ""}
              basePath="/historial"
            />
          </div>
        }
      />

      {error ? (
        <div className="mt-7">
          <WorkspaceErrorState error={error} />
        </div>
      ) : !selected ? (
        <section className="surface-card mt-7 p-6 sm:p-8" aria-labelledby="history-no-account-title">
          <span className="flex size-12 items-center justify-center rounded-2xl border border-mint/15 bg-mint/[0.05] text-mint/85">
            <WalletCards className="size-5" strokeWidth={1.7} aria-hidden="true" />
          </span>
          <h2
            id="history-no-account-title"
            className="mt-5 text-[21px] font-semibold tracking-[-0.035em] text-ink"
          >
            Necesitas una cuenta para ver tu historial
          </h2>
          <p className="mt-2 max-w-xl text-sm leading-relaxed text-mist">
            Crea tu primera cuenta en Cuentas y empieza a registrar operaciones reales.
          </p>
          <Link href="/cuentas" className="btn-ghost mt-5 px-4">
            Ir a Cuentas
          </Link>
        </section>
      ) : trades.length === 0 ? (
        <section className="surface-card mt-7 p-6 sm:p-8" aria-labelledby="history-empty-title">
          <div className="flex flex-col items-start gap-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-4">
              <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl border border-mint/15 bg-mint/[0.05] text-mint/85">
                <BookOpenText className="size-5" strokeWidth={1.7} aria-hidden="true" />
              </span>
              <div>
                <p className="eyebrow text-mint/75">Sin operaciones todavía</p>
                <h2
                  id="history-empty-title"
                  className="mt-2 text-[21px] font-semibold tracking-[-0.035em] text-ink"
                >
                  Tu historial empieza con la primera operación
                </h2>
                <p className="mt-2 max-w-xl text-sm leading-relaxed text-mist">
                  No hay datos de prueba ni backtests: solo aparecerán aquí las operaciones que
                  registres. Usa «Registrar trade» para anotar la primera.
                </p>
              </div>
            </div>
            <QuickTradeButton className="shrink-0" />
          </div>
        </section>
      ) : (
        <>
          <section
            aria-label="Resumen del historial"
            className="surface-card rise-late mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 px-5 py-4 text-[12px] sm:mt-7 sm:px-6"
          >
            <span className="inline-flex items-center gap-2 text-mist">
              <span className="size-1.5 rounded-full bg-mint" aria-hidden="true" />
              <strong className="font-semibold text-ink">{summary.totalTrades}</strong>{" "}
              {summary.totalTrades === 1 ? "operación" : "operaciones"}
            </span>
            <span className="text-faint" aria-hidden="true">
              /
            </span>
            <span className="text-mist">
              R acumulado{" "}
              <strong
                className={cn(
                  "font-mono font-semibold",
                  summary.totalR > 0 ? "text-mint" : summary.totalR < 0 ? "text-coral" : "text-ink",
                )}
              >
                {formatR(summary.totalR)}
              </strong>
            </span>
            <span className="text-faint" aria-hidden="true">
              /
            </span>
            <span className="text-mist">
              Acierto{" "}
              <strong className="font-mono font-semibold text-ink">
                {summary.winRate === null ? "—" : formatPercent(summary.winRate, { decimals: 1 })}
              </strong>
            </span>
            <span className="ml-auto hidden text-[10.5px] text-dim sm:inline">
              Ordenadas de la más reciente a la más antigua
            </span>
          </section>

          {/* Tabla de escritorio */}
          <section
            aria-label="Historial de operaciones"
            className="surface-card mt-4 hidden overflow-hidden md:block"
          >
            <div className="grid grid-cols-[84px_minmax(0,0.8fr)_78px_84px_minmax(0,1fr)_88px] items-center gap-3 border-b border-line bg-white/[0.015] px-5 py-3.5">
              {["Fecha", "Activo", "Resultado", "Plan", "Etiqueta y notas", "Acciones"].map(
                (heading, index) => (
                  <p
                    key={heading}
                    className={cn(
                      "font-mono text-[9px] font-medium uppercase tracking-[0.14em] text-faint",
                      index === 5 && "text-right",
                    )}
                  >
                    {heading}
                  </p>
                ),
              )}
            </div>

            <ul>
              {ordered.map((trade) => {
                const result = Number(trade.resultado_r);
                const symbol = trade.asset?.simbolo ?? "—";
                const label = trade.etiqueta_ejecucion?.trim();
                const notes = trade.notas?.trim();

                return (
                  <li
                    key={trade.id}
                    className="grid grid-cols-[84px_minmax(0,0.8fr)_78px_84px_minmax(0,1fr)_88px] items-center gap-3 border-b border-line px-5 py-3.5 transition-colors duration-150 last:border-b-0 hover:bg-white/[0.012]"
                  >
                    <div>
                      <p className="font-mono text-[11.5px] font-medium text-ink">
                        {formatDateShort(trade.fecha_operativa)}
                      </p>
                      <p className="mt-0.5 font-mono text-[9.5px] text-faint">
                        {dateYear(trade.fecha_operativa)}
                      </p>
                    </div>

                    <div className="flex min-w-0 items-center gap-2.5">
                      <span className="flex size-8 shrink-0 items-center justify-center rounded-[10px] border border-line bg-white/[0.02] font-mono text-[8.5px] font-semibold text-mint/75">
                        {symbol.slice(0, 3)}
                      </span>
                      <p className="truncate font-mono text-[12px] font-semibold tracking-[0.005em] text-ink">
                        {symbol}
                      </p>
                    </div>

                    <p
                      className={cn(
                        "font-mono text-[12px] font-semibold tabular-nums",
                        result > 0 ? "text-mint" : result < 0 ? "text-coral" : "text-mist",
                      )}
                    >
                      {formatR(result)}
                    </p>

                    <p className="font-mono text-[11.5px] text-mist">
                      {formatRR(trade.rr_planificado)}
                    </p>

                    <div className="min-w-0">
                      {label ? (
                        <span className="inline-flex max-w-full truncate rounded-full border border-line bg-white/[0.022] px-2 py-0.5 text-[9.5px] font-medium text-mist">
                          {label}
                        </span>
                      ) : (
                        <span className="text-[10.5px] text-faint">Sin etiqueta</span>
                      )}
                      {notes ? (
                        <p
                          className="mt-1 line-clamp-1 text-[10.5px] leading-relaxed text-dim"
                          title={notes}
                        >
                          {notes}
                        </p>
                      ) : null}
                    </div>

                    <div className="flex justify-end">
                      <TradeRowActions trade={trade} assetSymbol={symbol} />
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>

          {/* Tarjetas móviles */}
          <div className="mt-4 grid gap-3 sm:grid-cols-2 md:hidden">
            {ordered.map((trade) => {
              const result = Number(trade.resultado_r);
              const symbol = trade.asset?.simbolo ?? "—";
              const label = trade.etiqueta_ejecucion?.trim();
              const notes = trade.notas?.trim();

              return (
                <article key={trade.id} className="surface-card p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="flex size-9 shrink-0 items-center justify-center rounded-[11px] border border-line bg-white/[0.02] font-mono text-[9px] font-semibold text-mint/75">
                        {symbol.slice(0, 3)}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate font-mono text-[13px] font-semibold tracking-[0.005em] text-ink">
                          {symbol}
                        </p>
                        <p className="mt-0.5 text-[10.5px] text-dim">
                          {formatDateShort(trade.fecha_operativa)} · plan{" "}
                          {formatRR(trade.rr_planificado)}
                        </p>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-1">
                      <p
                        className={cn(
                          "font-mono text-[13px] font-semibold tabular-nums",
                          result > 0 ? "text-mint" : result < 0 ? "text-coral" : "text-mist",
                        )}
                      >
                        {formatR(result)}
                      </p>
                      <TradeRowActions trade={trade} assetSymbol={symbol} />
                    </div>
                  </div>

                  {(label || notes) && (
                    <div className="mt-3 border-t border-line pt-3">
                      {label ? (
                        <span className="inline-flex rounded-full border border-line bg-white/[0.022] px-2.5 py-1 text-[10px] font-medium text-mist">
                          {label}
                        </span>
                      ) : null}
                      {notes ? (
                        <p className="mt-2 whitespace-pre-wrap break-words text-[11.5px] leading-relaxed text-mist">
                          {notes}
                        </p>
                      ) : null}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
