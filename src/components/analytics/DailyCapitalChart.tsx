"use client";

import { useId, useState } from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { cn, formatCurrency, formatDateLong, formatDateShort, formatNumber, formatR } from "@/lib/format";
import type { DailyEquityPoint } from "@/lib/tradingAnalytics";
import type { DrawdownType } from "@/types/trading";

type ChartMode = "R" | "USD";

type DailyCapitalChartProps = {
  series: DailyEquityPoint[];
  currency: string;
  /** Equity exacto en el que se viola el límite de drawdown total; null si no hay límite. */
  violationLevelUsd: number | null;
  totalLimitPct: number | null;
  drawdownType: DrawdownType;
};

type ChartPoint = {
  date: string;
  value: number;
};

function compactCurrencyTick(value: number, currency: string): string {
  const safe = Number.isFinite(value) ? value : 0;
  try {
    return new Intl.NumberFormat("es-CO", {
      style: "currency",
      currency,
      currencyDisplay: "narrowSymbol",
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }).format(safe);
  } catch {
    return `$${Math.round(safe).toLocaleString("es-CO")}`;
  }
}

function compactRTick(value: number): string {
  const n = Number.isFinite(value) ? value : 0;
  const abs = Math.abs(n);
  const decimals = abs >= 10 ? 1 : 2;
  const text = formatNumber(n, decimals);
  return `${n > 0 ? "+" : ""}${text}R`;
}

/**
 * Curva diaria del motor estadístico. Alterna entre R acumulado y equity en $.
 * No se anima: así el trazo no desaparece al redimensionar la tarjeta.
 */
export function DailyCapitalChart({
  series,
  currency,
  violationLevelUsd,
  totalLimitPct,
  drawdownType,
}: DailyCapitalChartProps) {
  const [mode, setMode] = useState<ChartMode>("R");
  const rawId = useId();
  const gradientId = `daily-capital-${rawId.replace(/[^a-zA-Z0-9_-]/g, "")}`;

  const points: ChartPoint[] = series.map((point) => ({
    date: point.date,
    value: mode === "R" ? point.cumulativeR : point.endEquityUsd,
  }));

  const rValues = series.map((point) => point.cumulativeR);
  const usdValues = series.flatMap((point) => [point.startEquityUsd, point.endEquityUsd]);

  let yDomain: [number, number] = [0, 1];
  if (points.length > 0) {
    const domainValues =
      mode === "R"
        ? [0, ...rValues]
        : violationLevelUsd !== null
          ? [...usdValues, violationLevelUsd]
          : usdValues;
    const min = Math.min(...domainValues);
    const max = Math.max(...domainValues);
    const span = Math.max(max - min, Math.abs(max) * 0.02, 1);
    yDomain = [min - span * 0.1, max + span * 0.14];
  }

  const latest = series[series.length - 1];
  const finalR = latest?.cumulativeR ?? 0;
  const finalEquity = latest?.endEquityUsd ?? 0;
  const stroke = mode === "R" ? "#84efb3" : "#f1ce87";

  const summary =
    mode === "R"
      ? `Evolución diaria del R acumulado. ${series.length} días operativos. R final: ${formatR(finalR)}.`
      : `Evolución diaria del equity en ${currency}. ${series.length} días operativos. Equity final: ${formatCurrency(finalEquity, currency)}.${
          violationLevelUsd !== null
            ? ` Nivel de violación de drawdown total: ${formatCurrency(violationLevelUsd, currency)}.`
            : ""
        }`;

  return (
    <section className="surface-card flex h-full flex-col overflow-hidden" aria-labelledby="daily-capital-title">
      <div className="flex flex-wrap items-start justify-between gap-4 px-5 pb-2 pt-5 sm:px-7 sm:pt-7">
        <div>
          <p className="eyebrow text-mint/75">Curva de capital</p>
          <h2
            id="daily-capital-title"
            className="mt-2 text-[19px] font-semibold tracking-[-0.03em] text-ink"
          >
            Evolución diaria
          </h2>
          <p className="mt-1.5 text-[13px] leading-relaxed text-mist">
            Cierres diarios en R y en dinero, según tu interés compuesto.
          </p>
        </div>

        <div className="flex flex-col items-end gap-3">
          <div
            role="group"
            aria-label="Unidad de la curva de capital"
            className="inline-flex rounded-xl border border-line bg-[#080d0a] p-1"
          >
            {(["R", "USD"] as const).map((option) => {
              const active = mode === option;
              return (
                <button
                  key={option}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setMode(option)}
                  className={cn(
                    "min-h-8 rounded-lg px-3 font-mono text-[10px] font-semibold tracking-[0.08em] transition-colors duration-150",
                    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mint/55",
                    active
                      ? option === "R"
                        ? "bg-mint/[0.12] text-mint"
                        : "bg-gold/[0.12] text-gold"
                      : "text-dim hover:text-ink",
                  )}
                >
                  {option === "R" ? "R" : currency}
                </button>
              );
            })}
          </div>

          <span
            className={cn(
              "rounded-xl border px-3 py-1.5 font-mono text-[12px] font-medium tabular-nums",
              mode === "R"
                ? "border-mint/20 bg-mint/[0.07] text-mint"
                : "border-gold/20 bg-gold/[0.07] text-gold",
            )}
          >
            {mode === "R" ? formatR(finalR) : formatCurrency(finalEquity, currency)}
          </span>
        </div>
      </div>

      {points.length === 0 ? (
        <div className="flex flex-1 items-center justify-center px-6 pb-9 pt-5 text-center">
          <p className="max-w-xs text-[13px] leading-relaxed text-mist">
            Aún no hay cierres diarios para dibujar la curva.
          </p>
        </div>
      ) : (
        <div className="px-2 pb-3 pt-4 sm:px-4 sm:pb-5">
          <div role="img" aria-label={summary} className="h-[280px] w-full sm:h-[330px]">
            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
              <AreaChart data={points} margin={{ top: 12, right: 24, left: 2, bottom: 6 }}>
                <defs>
                  <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={stroke} stopOpacity={0.26} />
                    <stop offset="82%" stopColor={stroke} stopOpacity={0} />
                  </linearGradient>
                </defs>

                <CartesianGrid stroke="#19261f" strokeDasharray="3 7" vertical={false} />

                <XAxis
                  dataKey="date"
                  tickLine={false}
                  axisLine={false}
                  tickMargin={13}
                  minTickGap={30}
                  tickFormatter={(value) => formatDateShort(String(value))}
                  tick={{ fill: "#6d7f74", fontSize: 10, fontFamily: "var(--font-mono)" }}
                />

                <YAxis
                  width={64}
                  domain={yDomain}
                  tickLine={false}
                  axisLine={false}
                  tickCount={5}
                  tickMargin={8}
                  tick={{ fill: "#6d7f74", fontSize: 10, fontFamily: "var(--font-mono)" }}
                  tickFormatter={(value) =>
                    mode === "R"
                      ? compactRTick(Number(value))
                      : compactCurrencyTick(Number(value), currency)
                  }
                />

                {mode === "R" ? (
                  <ReferenceLine y={0} stroke="#2c4336" strokeDasharray="3 5" />
                ) : violationLevelUsd !== null ? (
                  <ReferenceLine
                    y={violationLevelUsd}
                    stroke="#ff8b7b"
                    strokeDasharray="4 5"
                    strokeWidth={1.5}
                  />
                ) : null}

                <Tooltip
                  cursor={{ stroke: "#345041", strokeWidth: 1, strokeDasharray: "3 4" }}
                  isAnimationActive={false}
                  contentStyle={{
                    backgroundColor: "#0b1410",
                    border: "1px solid #263a2e",
                    borderRadius: "14px",
                    padding: "10px 13px",
                    boxShadow: "0 18px 44px -20px rgba(0,0,0,0.95)",
                  }}
                  labelStyle={{
                    color: "#9bada2",
                    fontSize: "9px",
                    marginBottom: "5px",
                    fontFamily: "var(--font-mono)",
                    textTransform: "uppercase",
                    letterSpacing: "0.1em",
                  }}
                  itemStyle={{
                    color: "#f2f6f2",
                    fontSize: "12px",
                    fontWeight: 600,
                    fontFamily: "var(--font-mono)",
                  }}
                  labelFormatter={(label) => formatDateLong(String(label))}
                  formatter={(value) => [
                    mode === "R"
                      ? formatR(Number(value))
                      : formatCurrency(Number(value), currency),
                    mode === "R" ? "R acumulado" : "Equity",
                  ]}
                />

                <Area
                  type="monotone"
                  dataKey="value"
                  stroke={stroke}
                  strokeWidth={2.3}
                  fill={`url(#${gradientId})`}
                  dot={false}
                  activeDot={{
                    r: 4.5,
                    fill: "#07100b",
                    stroke,
                    strokeWidth: 2.2,
                  }}
                  isAnimationActive={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>

          <p className="px-4 pb-1 text-[10.5px] leading-relaxed text-dim">
            {series.length} {series.length === 1 ? "día operativo" : "días operativos"} · un punto
            por fecha con operaciones ·{" "}
            {mode === "R"
              ? "R acumulado (suma de resultado_r)."
              : "equity al cierre; 1R se recalcula con el interés compuesto."}
          </p>
          {mode === "USD" && violationLevelUsd !== null ? (
            <p className="mt-2 flex items-start gap-2 px-4 text-[10.5px] leading-relaxed text-coral/90">
              <span
                className="mt-[6px] h-px w-4 shrink-0 border-t border-dashed border-coral"
                aria-hidden="true"
              />
              <span>
                Línea roja punteada: nivel de violación del drawdown total{" "}
                {drawdownType === "trailing" ? "trailing" : "estático"}
                {totalLimitPct !== null
                  ? ` (${formatNumber(totalLimitPct, totalLimitPct % 1 === 0 ? 0 : 2)} %)`
                  : ""}{" "}
                en{" "}
                <span className="font-mono text-coral">
                  {formatCurrency(violationLevelUsd, currency)}
                </span>
                .
              </span>
            </p>
          ) : null}
        </div>
      )}
    </section>
  );
}
