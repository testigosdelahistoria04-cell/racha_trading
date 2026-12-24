import type { Trade } from "@/types/trading";

/** Datos mínimos de una operación para calcular métricas del diario. */
export type MetricTrade = Pick<Trade, "id" | "fecha_operativa" | "resultado_r" | "created_at"> & {
  assetOrder: number;
};

export type EquityPoint = {
  index: number;
  label: string;
  /** Fecha operativa ISO o null para el punto de origen. */
  date: string | null;
  /** R acumulado hasta esta operación. */
  value: number;
  /** Resultado individual de la operación (null en el origen). */
  tradeR: number | null;
};

export type TradingMetrics = {
  totalTrades: number;
  totalR: number;
  wins: number;
  losses: number;
  breakEven: number;
  /** Porcentaje 0–100, o null si todavía no hay operaciones. */
  winRate: number | null;
  /** Ganancias brutas / pérdidas brutas. Null si no hay muestra o no hay pérdidas. */
  profitFactor: number | null;
  /** R medio por operación. */
  expectancyR: number | null;
  bestR: number | null;
  worstR: number | null;
  /** Caída máxima desde un máximo previo, expresada en R positivos. */
  maxDrawdownR: number;
  equityCurve: EquityPoint[];
};

/**
 * Orden canónico del diario:
 *   1. Fecha operativa ascendente.
 *   2. Orden intradía del activo.
 *   3. Momento de creación y, por último, id (desempate estable).
 */
export function sortTradesChronologically<T extends MetricTrade>(trades: readonly T[]): T[] {
  return [...trades].sort((a, b) => {
    const byDate = a.fecha_operativa.localeCompare(b.fecha_operativa);
    if (byDate !== 0) return byDate;

    const byAssetOrder = a.assetOrder - b.assetOrder;
    if (byAssetOrder !== 0) return byAssetOrder;

    const byCreation = a.created_at.localeCompare(b.created_at);
    if (byCreation !== 0) return byCreation;

    return a.id.localeCompare(b.id);
  });
}

/**
 * Calcula las métricas del diario a partir de operaciones reales.
 * La curva siempre arranca en 0 R y suma el resultado de cada operación.
 */
export function calculateTradingMetrics(input: readonly MetricTrade[]): TradingMetrics {
  const trades = sortTradesChronologically(input);

  if (trades.length === 0) {
    return {
      totalTrades: 0,
      totalR: 0,
      wins: 0,
      losses: 0,
      breakEven: 0,
      winRate: null,
      profitFactor: null,
      expectancyR: null,
      bestR: null,
      worstR: null,
      maxDrawdownR: 0,
      equityCurve: [{ index: 0, label: "Inicio", date: null, value: 0, tradeR: null }],
    };
  }

  let totalR = 0;
  let grossProfitR = 0;
  let grossLossR = 0;
  let wins = 0;
  let losses = 0;
  let breakEven = 0;
  let bestR = Number.NEGATIVE_INFINITY;
  let worstR = Number.POSITIVE_INFINITY;
  let peak = 0;
  let maxDrawdownR = 0;

  const equityCurve: EquityPoint[] = [
    { index: 0, label: "Inicio", date: null, value: 0, tradeR: null },
  ];

  trades.forEach((trade, i) => {
    const result = trade.resultado_r;

    totalR += result;

    if (result > 0) {
      wins += 1;
      grossProfitR += result;
    } else if (result < 0) {
      losses += 1;
      grossLossR += Math.abs(result);
    } else {
      breakEven += 1;
    }

    if (result > bestR) bestR = result;
    if (result < worstR) worstR = result;

    if (totalR > peak) peak = totalR;
    const drawdown = peak - totalR;
    if (drawdown > maxDrawdownR) maxDrawdownR = drawdown;

    equityCurve.push({
      index: i + 1,
      label: `#${i + 1}`,
      date: trade.fecha_operativa,
      value: totalR,
      tradeR: result,
    });
  });

  return {
    totalTrades: trades.length,
    totalR,
    wins,
    losses,
    breakEven,
    winRate: (wins / trades.length) * 100,
    profitFactor: grossLossR > 0 ? grossProfitR / grossLossR : null,
    expectancyR: totalR / trades.length,
    bestR,
    worstR,
    maxDrawdownR,
    equityCurve,
  };
}

/** Convierte las operaciones traídas de Supabase en la entrada de las métricas. */
export function toMetricTrades(trades: readonly Trade[]): MetricTrade[] {
  return trades.map((trade) => ({
    id: trade.id,
    fecha_operativa: trade.fecha_operativa,
    resultado_r: Number(trade.resultado_r),
    created_at: trade.created_at,
    assetOrder: trade.asset?.orden_intradia ?? 0,
  }));
}
