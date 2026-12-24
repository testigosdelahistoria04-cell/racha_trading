"use client";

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
import { cn, formatR } from "@/lib/format";
import type { EquityPoint } from "@/lib/trading/metrics";

type EquityCurveChartProps = {
  points: EquityPoint[];
};

/**
 * Curva de R acumulado construida únicamente con operaciones reales.
 * Con el diario vacío no se pinta ninguna serie: se muestra un estado de espera.
 */
export function EquityCurveChart({ points }: EquityCurveChartProps) {
  const hasTrades = points.length > 1;
  const latest = points[points.length - 1]?.value ?? 0;

  const values = points.map((point) => point.value);
  const min = Math.min(0, ...values);
  const max = Math.max(0, ...values);
  const span = Math.max(max - min, 1);
  const yDomain: [number, number] = [min - span * 0.1, max + span * 0.14];

  return (
    <section className="surface-card overflow-hidden" aria-labelledby="equity-chart-title">
      <div className="flex flex-wrap items-start justify-between gap-4 px-5 pb-2 pt-5 sm:px-7 sm:pt-7">
        <div>
          <p className="eyebrow text-mint/75">Rendimiento</p>
          <h2
            id="equity-chart-title"
            className="mt-2 text-[19px] font-semibold tracking-[-0.03em] text-ink"
          >
            Curva de resultados
          </h2>
          <p className="mt-1.5 text-[13px] leading-relaxed text-mist">
            R acumulado, operación a operación.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <span
            className={cn(
              "rounded-xl border px-3 py-1.5 font-mono text-[12px] font-medium tabular-nums",
              !hasTrades
                ? "border-line bg-[#080d0a] text-dim"
                : latest >= 0
                  ? "border-mint/20 bg-mint/[0.07] text-mint"
                  : "border-coral/20 bg-coral/[0.07] text-coral",
            )}
          >
            {hasTrades ? formatR(latest) : "—"}
          </span>
          <span className="rounded-full border border-line px-2.5 py-1.5 font-mono text-[9px] font-medium uppercase tracking-[0.14em] text-dim">
            En R
          </span>
        </div>
      </div>

      {hasTrades ? (
        <div className="px-1 pb-3 pt-5 sm:px-3 sm:pb-5">
          <div
            role="img"
            aria-label={`Curva de resultados en R. ${points.length - 1} operaciones registradas. R acumulado final: ${formatR(latest)}.`}
            className="h-[268px] w-full sm:h-[318px]"
          >
            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
              <AreaChart data={points} margin={{ top: 12, right: 22, left: -2, bottom: 6 }}>
                <defs>
                  <linearGradient id="equity-area-fill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#84efb3" stopOpacity={0.28} />
                    <stop offset="82%" stopColor="#84efb3" stopOpacity={0} />
                  </linearGradient>
                </defs>

                <CartesianGrid
                  stroke="#19261f"
                  strokeDasharray="3 7"
                  vertical={false}
                />

                <XAxis
                  dataKey="label"
                  tickLine={false}
                  axisLine={false}
                  tickMargin={13}
                  minTickGap={28}
                  tick={{ fill: "#6d7f74", fontSize: 10, fontFamily: "var(--font-mono)" }}
                />

                <YAxis
                  width={62}
                  domain={yDomain}
                  tickLine={false}
                  axisLine={false}
                  tickCount={5}
                  tickMargin={8}
                  tick={{ fill: "#6d7f74", fontSize: 10, fontFamily: "var(--font-mono)" }}
                  tickFormatter={(value) => {
                    const n = Number(value);
                    if (!Number.isFinite(n)) return "";
                    const decimals = Math.abs(n) >= 10 ? 1 : 2;
                    const text = new Intl.NumberFormat("es-CO", {
                      minimumFractionDigits: decimals,
                      maximumFractionDigits: decimals,
                    }).format(n);
                    return `${n > 0 ? "+" : ""}${text}R`;
                  }}
                />

                <ReferenceLine y={0} stroke="#2c4336" strokeDasharray="3 5" />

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
                  labelFormatter={(label) => (label === "Inicio" ? "Origen del diario" : `Operación ${String(label)}`)}
                  formatter={(value) => [`${formatR(Number(value))}`, "Acumulado"]}
                />

                <Area
                  type="monotone"
                  dataKey="value"
                  name="R acumulado"
                  stroke="#84efb3"
                  strokeWidth={2.3}
                  fill="url(#equity-area-fill)"
                  dot={false}
                  activeDot={{
                    r: 4.5,
                    fill: "#07100b",
                    stroke: "#84efb3",
                    strokeWidth: 2.2,
                  }}
                  isAnimationActive={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      ) : (
        <div className="flex min-h-[332px] flex-col items-center justify-center px-6 pb-9 pt-3 text-center sm:min-h-[380px]">
          <div className="w-full max-w-[310px]" aria-hidden="true">
            <svg viewBox="0 0 300 112" className="h-auto w-full" fill="none" focusable="false">
              <defs>
                <linearGradient id="empty-curve-fill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#84efb3" stopOpacity="0.13" />
                  <stop offset="100%" stopColor="#84efb3" stopOpacity="0" />
                </linearGradient>
              </defs>
              <path d="M8 22H292M8 57H292M8 92H292" stroke="#18231d" strokeDasharray="2 6" />
              <path
                d="M12 90 C 58 90, 70 74, 104 78 S 152 60, 184 57 S 235 34, 288 16 L 288 99 L 12 99 Z"
                fill="url(#empty-curve-fill)"
              />
              <path
                d="M12 90 C 58 90, 70 74, 104 78 S 152 60, 184 57 S 235 34, 288 16"
                stroke="#84efb3"
                strokeOpacity="0.4"
                strokeWidth="2"
                strokeDasharray="4 7"
                strokeLinecap="round"
              />
              <circle cx="288" cy="16" r="3.5" fill="#84efb3" fillOpacity="0.55" />
              <circle cx="288" cy="16" r="8" fill="#84efb3" fillOpacity="0.08" />
            </svg>
          </div>

          <h3 className="mt-5 text-[17px] font-semibold tracking-[-0.025em] text-ink">
            Tu curva empieza aquí
          </h3>
          <p className="mt-2 max-w-[315px] text-[13px] leading-[1.7] text-mist">
            Cuando registres tu primera operación, verás aquí cómo evoluciona tu R acumulado.
          </p>
          <span className="mt-4 inline-flex items-center gap-2 rounded-full border border-line bg-white/[0.018] px-3 py-1.5 text-[10.5px] text-dim">
            <span className="size-1.5 rounded-full bg-mint pulse-soft" aria-hidden="true" />
            Esperando la primera operación
          </span>
        </div>
      )}
    </section>
  );
}
