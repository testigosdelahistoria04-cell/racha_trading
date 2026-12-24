import { Activity, Scale, Target, TrendingUp } from "lucide-react";
import { cn, formatNumber, formatPercent, formatR } from "@/lib/format";
import type { TradingMetrics } from "@/lib/trading/metrics";

export function MetricsGrid({ metrics }: { metrics: TradingMetrics }) {
  const hasTrades = metrics.totalTrades > 0;

  const profitFactorHint = !hasTrades
    ? "Aún sin muestra"
    : metrics.profitFactor === null
      ? metrics.wins > 0
        ? "Sin pérdidas brutas"
        : "Sin muestra suficiente"
      : "Ganancia bruta / pérdida bruta";

  const totalRTone = !hasTrades
    ? "text-ink"
    : metrics.totalR > 0
      ? "text-mint"
      : metrics.totalR < 0
        ? "text-coral"
        : "text-ink";

  const cards = [
    {
      label: "Operaciones",
      value: String(metrics.totalTrades),
      hint: !hasTrades
        ? "Diario vacío, sin datos demo"
        : `${metrics.wins} ganadoras · ${metrics.losses} perdedoras`,
      icon: Activity,
      tone: "text-ink",
    },
    {
      label: "R acumulado",
      value: formatR(metrics.totalR),
      hint: hasTrades ? "Resultado neto en múltiplos de R" : "El punto de partida de tu curva",
      icon: TrendingUp,
      tone: totalRTone,
    },
    {
      label: "Tasa de acierto",
      value: metrics.winRate === null ? "—" : formatPercent(metrics.winRate, { decimals: 1 }),
      hint: !hasTrades
        ? "Aún sin muestra"
        : `${metrics.wins} de ${metrics.totalTrades} con R positivo`,
      icon: Target,
      tone: "text-ink",
    },
    {
      label: "Factor de beneficio",
      value: metrics.profitFactor === null ? "—" : `${formatNumber(metrics.profitFactor, 2)}×`,
      hint: profitFactorHint,
      icon: Scale,
      tone: "text-ink",
    },
  ] as const;

  return (
    <section aria-label="Métricas del diario" className="grid grid-cols-2 gap-3 xl:grid-cols-4 xl:gap-4">
      {cards.map((card, index) => {
        const Icon = card.icon;

        return (
          <article
            key={card.label}
            className={cn(
              "surface-card group relative overflow-hidden p-4 sm:p-5",
              index === 0 ? "rise-late" : index === 1 ? "rise-late" : index === 2 ? "rise-later" : "rise-later",
            )}
          >
            <div
              className="pointer-events-none absolute -right-9 -top-9 size-24 rounded-full bg-mint/[0.045] blur-2xl"
              aria-hidden="true"
            />
            <div className="relative flex items-start justify-between gap-2">
              <p className="pt-0.5 text-[11px] font-semibold tracking-[-0.005em] text-mist/85 sm:text-xs">
                {card.label}
              </p>
              <span className="flex size-8 shrink-0 items-center justify-center rounded-[10px] border border-line bg-white/[0.025] text-mint/80">
                <Icon className="size-[15px]" strokeWidth={1.85} aria-hidden="true" />
              </span>
            </div>
            <p
              className={cn(
                "relative mt-4 whitespace-nowrap font-mono text-[1.42rem] font-medium leading-none tracking-[-0.055em] tabular-nums sm:text-[1.68rem]",
                card.tone,
              )}
            >
              {card.value}
            </p>
            <p className="relative mt-2.5 text-[10.5px] leading-snug text-dim sm:text-[11px]">
              {card.hint}
            </p>
          </article>
        );
      })}
    </section>
  );
}
