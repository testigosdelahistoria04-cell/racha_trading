import { ArrowUpRight, BookOpenText } from "lucide-react";
import Link from "next/link";
import { TradeRowActions } from "@/components/trades/QuickTradeControls";
import { QuickTradeButton } from "@/components/trades/QuickTradeControls";
import { cn, formatDateShort, formatR, formatRR } from "@/lib/format";
import type { Trade } from "@/types/trading";

type RecentTradesCardProps = {
  trades: Trade[];
  /** Enlace al historial completo; conserva la cuenta activa. */
  historyHref?: string;
};

/** Últimas cinco operaciones reales de la cuenta. Si no hay, estado vacío honesto. */
export function RecentTradesCard({ trades, historyHref }: RecentTradesCardProps) {
  const recent = trades.slice(-5).reverse();
  const hasTrades = trades.length > 0;

  return (
    <section
      className="surface-card flex h-full flex-col overflow-hidden"
      aria-labelledby="recent-trades-title"
    >
      <div className="flex items-start justify-between gap-4 px-5 pb-3 pt-5 sm:px-6 sm:pt-6">
        <div>
          <p className="eyebrow text-mint/75">Diario</p>
          <h2
            id="recent-trades-title"
            className="mt-2 text-[19px] font-semibold tracking-[-0.03em] text-ink"
          >
            Últimas operaciones
          </h2>
          <p className="mt-1.5 text-[13px] leading-relaxed text-mist">
            Solo operaciones reales, registradas por ti.
          </p>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-2">
          <span className="mt-0.5 rounded-full border border-line bg-white/[0.02] px-2.5 py-1 font-mono text-[9px] font-medium uppercase tracking-[0.13em] text-dim">
            {trades.length} {trades.length === 1 ? "registro" : "registros"}
          </span>
          {hasTrades && historyHref ? (
            <Link
              href={historyHref}
              prefetch={true}
              className="group inline-flex min-h-8 items-center gap-1 text-[11px] font-semibold text-mint/80 transition-colors hover:text-mint focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mint/55"
            >
              Historial completo
              <ArrowUpRight
                className="size-3.5 transition-transform duration-200 group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
                strokeWidth={1.9}
                aria-hidden="true"
              />
            </Link>
          ) : null}
        </div>
      </div>

      {!hasTrades ? (
        <div className="flex flex-1 flex-col items-center justify-center px-6 pb-9 pt-3 text-center">
          <span className="flex size-13 items-center justify-center rounded-2xl border border-line bg-white/[0.022] text-mint/75">
            <BookOpenText className="size-[22px]" strokeWidth={1.6} aria-hidden="true" />
          </span>
          <h3 className="mt-4 text-[16px] font-semibold tracking-[-0.02em] text-ink">
            Sin operaciones todavía
          </h3>
          <p className="mt-2 max-w-[275px] text-[12.5px] leading-[1.72] text-mist">
            La base arranca limpia. Tu primera operación real aparecerá aquí; nunca datos de
            prueba ni backtests.
          </p>
          <span className="mt-4 inline-flex items-center gap-2 rounded-full border border-line bg-mint/[0.035] px-3 py-1.5 font-mono text-[9px] font-medium uppercase tracking-[0.13em] text-mint/75">
            <span className="size-1.5 rounded-full bg-mint/80" aria-hidden="true" />
            0 operaciones
          </span>
          <QuickTradeButton className="mt-4" label="Registrar primera operación" />
        </div>
      ) : (
        <>
          <ul className="mt-1 px-5 sm:px-6">
            {recent.map((trade) => {
              const result = Number(trade.resultado_r);
              const symbol = trade.asset?.simbolo ?? "—";
              const label = trade.etiqueta_ejecucion?.trim();

              return (
                <li
                  key={trade.id}
                  className="flex items-center justify-between gap-2 border-t border-line py-[0.8rem] first:border-t-0"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="flex size-9 shrink-0 items-center justify-center rounded-[11px] border border-line bg-white/[0.02] font-mono text-[9px] font-semibold text-mint/75">
                      {symbol.slice(0, 3)}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate font-mono text-[12.5px] font-semibold tracking-[0.005em] text-ink">
                        {symbol}
                      </p>
                      <p className="mt-0.5 truncate text-[10.5px] text-dim">
                        {formatDateShort(trade.fecha_operativa)}
                        {label ? ` · ${label}` : ""}
                      </p>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-1">
                    <div className="text-right">
                      <p
                        className={cn(
                          "font-mono text-[12.5px] font-semibold tabular-nums",
                          result > 0 ? "text-mint" : result < 0 ? "text-coral" : "text-mist",
                        )}
                      >
                        {formatR(result)}
                      </p>
                      <p className="mt-0.5 text-[10px] text-dim">
                        Plan {formatRR(trade.rr_planificado)}
                      </p>
                    </div>
                    <TradeRowActions trade={trade} assetSymbol={symbol} />
                  </div>
                </li>
              );
            })}
          </ul>

          {trades.length > 5 ? (
            <div className="mt-auto border-t border-line bg-white/[0.012] px-5 py-3 text-[11px] text-dim sm:px-6">
              Mostrando las últimas 5 de {trades.length} operaciones.
            </div>
          ) : null}
        </>
      )}
    </section>
  );
}
