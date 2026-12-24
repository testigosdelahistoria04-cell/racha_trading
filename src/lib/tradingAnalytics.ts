import type { Asset, DrawdownType, Portfolio, Trade } from "@/types/trading";

/**
 * RACHA · MOTOR ESTADÍSTICO (Fase 2)
 * ============================================================================
 * Funciones puras, sin dependencias del navegador ni de Supabase. Reciben las
 * operaciones del portafolio activo, el portafolio y los activos marcados como
 * activos en la simulación, y devuelven todas las métricas listas para pintar.
 *
 * Decisiones y convenciones (importantes para leer los números):
 *
 *  · Universo: solo cuentan las operaciones cuyo asset_id pertenece a `assets`
 *    (los activos activos en la simulación). Las operaciones de activos
 *    pausados/eliminados se excluyen y se informan en `meta`.
 *
 *  · Orden canónico: fecha_operativa ↑, orden_intradia del activo ↑,
 *    created_at ↑, id ↑.
 *
 *  · 1R en dinero = equity × riesgo_por_operacion si interes_compuesto = true;
 *    si es false, 1R = capital_base × riesgo_por_operacion. Con interés
 *    compuesto, cada operación arriesga el mismo % del equity disponible antes
 *    de ella; por eso el equity en $ se multiplica por (1 + R × riesgo).
 *
 *  · Curva diaria: un punto por cada fecha operativa con operaciones (días de
 *    actividad), ordenada de forma ascendente. No se rellenan días sin trades.
 *    Rentabilidades diarias en R = suma de resultado_r del día.
 *    Desviación estándar = muestral (n − 1); desviación a la baja = sqrt(Σ
 *    min(0, r)² / n) con MAR = 0; Sharpe y Sortino se anualizan con √252 y
 *    rentabilidad libre de riesgo 0. Si no hay muestra suficiente o el
 *    denominador es cero, el resultado es null (nunca NaN/Infinity).
 *
 *  · Salud de la cuenta: se valúa a la fecha de HOY en America/Bogota. Solo
 *    cuentan las operaciones con fecha_operativa <= hoy; las que tienen fecha
 *    operativa futura (p. ej. un activo con desplazamiento_dia = 1 operado hoy)
 *    quedan pendientes y se informan en `accountHealth.pendingFutureTrades`.
 *    El drawdown diario actual es la pérdida desde el equity de inicio de hoy.
 *    El drawdown total estático se mide contra capital_base; el trailing,
 *    contra el máximo equity alcanzado. Los límites porcentuales se aplican
 *    sobre esa misma referencia. `remainingR` convierte el margen restante a R
 *    usando el riesgo por R vigente (al equity actual).
 *
 *  · El drawdown máximo de la sección diaria se calcula con cierres diarios;
 *    el drawdown diario "actual" incluye el mínimo intradía observable con las
 *    operaciones de hoy (orden created_at) para saber si se tocó el límite.
 *
 *  · Percentil 5 y mediana: interpolación lineal (equivalente a PERCENTILE.INC
 *    en hojas de cálculo) sobre los R diarios.
 */

export const BOGOTA_TIME_ZONE = "America/Bogota" as const;
export const ANNUALIZATION_DAYS = 252 as const;

const DAY_MS = 86_400_000;
const EPSILON = 1e-9;

/* ========================================================================== */
/*  Tipos de entrada                                                          */
/* ========================================================================== */

export type AnalyticsPortfolio = Pick<
  Portfolio,
  | "id"
  | "nombre"
  | "capital_base"
  | "riesgo_por_operacion"
  | "interes_compuesto"
  | "moneda"
  | "max_daily_dd_pct"
  | "max_total_dd_pct"
  | "tipo_dd_total"
>;

export type SimulationAsset = Pick<
  Asset,
  "id" | "simbolo" | "rr_objetivo" | "desplazamiento_dia" | "orden_intradia"
> & {
  /** Si se incluye false, el activo no se considera dentro de la simulación. */
  activo_en_simulacion?: boolean;
};

export type AnalyticsTrade = Pick<
  Trade,
  | "id"
  | "portfolio_id"
  | "asset_id"
  | "fecha_operativa"
  | "resultado_r"
  | "rr_planificado"
  | "created_at"
> & {
  /** Opcional: respaldo si el activo no está en la lista de simulación. */
  asset?: Pick<Asset, "id" | "simbolo" | "orden_intradia"> | null;
};

export type TradingAnalyticsInput = {
  trades: readonly AnalyticsTrade[];
  portfolio: AnalyticsPortfolio;
  /**
   * Activos marcados como activos en la simulación. Si pasas los vínculos de
   * portfolio_assets, puedes usar `simulationAssetsFromLinks` para convertirlos.
   */
  assets: readonly SimulationAsset[];
  /** Inyectable para pruebas; por defecto, el instante actual. */
  now?: Date | string | number;
};

/** Convierte los vínculos activos de portfolio_assets en la lista que espera el motor. */
export function simulationAssetsFromLinks(
  links: readonly {
    activo_en_simulacion: boolean;
    asset: Pick<
      Asset,
      "id" | "simbolo" | "rr_objetivo" | "desplazamiento_dia" | "orden_intradia"
    >;
  }[],
): SimulationAsset[] {
  return links
    .filter((link) => link.activo_en_simulacion)
    .map((link) => ({ ...link.asset, activo_en_simulacion: true }));
}

/* ========================================================================== */
/*  Fecha / hora en America/Bogota y fecha operativa automática               */
/* ========================================================================== */

export type BogotaDateTime = {
  timeZone: typeof BOGOTA_TIME_ZONE;
  /** Fecha calendario en Bogotá: YYYY-MM-DD. */
  date: string;
  /** Hora en Bogotá: HH:mm:ss (24 h). */
  time: string;
  /** Instante local de Bogotá con su offset fijo -05:00. */
  dateTime: string;
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
};

export type OperationalDateInfo = {
  timeZone: typeof BOGOTA_TIME_ZONE;
  bogotaDate: string;
  bogotaTime: string;
  bogotaDateTime: string;
  offsetDays: number;
  /** Fecha que debe guardarse en trades.fecha_operativa: YYYY-MM-DD. */
  operationalDate: string;
};

function pad2(value: number): string {
  return String(value).padStart(2, "0");
}

function normalizeNow(value?: Date | string | number): Date {
  if (value === undefined) return new Date();
  const date = value instanceof Date ? new Date(value.getTime()) : new Date(value);
  return Number.isNaN(date.getTime()) ? new Date() : date;
}

/**
 * Fecha y hora actuales en America/Bogota, independientes de la zona horaria
 * del servidor o del navegador. Colombia no aplica horario de verano (UTC−5).
 */
export function getBogotaDateTime(now: Date | string | number = new Date()): BogotaDateTime {
  const date = normalizeNow(now);

  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: BOGOTA_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  });

  const parts = formatter.formatToParts(date);
  const read = (type: Intl.DateTimeFormatPartTypes): number => {
    const found = parts.find((part) => part.type === type)?.value;
    if (!found) throw new RangeError(`No se pudo leer la parte «${type}» de la fecha de Bogotá.`);
    return Number(found);
  };

  const year = read("year");
  const month = read("month");
  const day = read("day");
  const hour = read("hour") % 24;
  const minute = read("minute");
  const second = read("second");

  const isoDate = `${String(year).padStart(4, "0")}-${pad2(month)}-${pad2(day)}`;
  const isoTime = `${pad2(hour)}:${pad2(minute)}:${pad2(second)}`;

  return {
    timeZone: BOGOTA_TIME_ZONE,
    date: isoDate,
    time: isoTime,
    dateTime: `${isoDate}T${isoTime}-05:00`,
    year,
    month,
    day,
    hour,
    minute,
    second,
  };
}

/** Valida que una cadena sea una fecha calendario real con formato YYYY-MM-DD. */
export function isValidIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;

  const [year, month, day] = value.split("-").map(Number);
  if (month < 1 || month > 12 || day < 1) return false;

  const probe = new Date(Date.UTC(year, month - 1, day));
  return (
    probe.getUTCFullYear() === year &&
    probe.getUTCMonth() === month - 1 &&
    probe.getUTCDate() === day
  );
}

function isoDateToUtcMs(value: string): number {
  const [year, month, day] = value.split("-").map(Number);
  return Date.UTC(year, month - 1, day);
}

function utcMsToIsoDate(ms: number): string {
  const date = new Date(ms);
  return `${String(date.getUTCFullYear()).padStart(4, "0")}-${pad2(date.getUTCMonth() + 1)}-${pad2(date.getUTCDate())}`;
}

/** Suma (o resta) días calendario a una fecha YYYY-MM-DD sin pasar por zonas horarias. */
export function addDaysToIsoDate(isoDate: string, days: number): string {
  if (!isValidIsoDate(isoDate)) throw new RangeError(`Fecha ISO inválida: ${isoDate}`);

  const wholeDays = Number.isFinite(days) ? Math.trunc(days) : 0;
  return utcMsToIsoDate(isoDateToUtcMs(isoDate) + wholeDays * DAY_MS);
}

/** Día ISO de la semana: 1 = lunes … 7 = domingo. Se calcula sobre la fecha calendario. */
export function isoWeekdayFromDate(isoDate: string): number {
  const jsDay = new Date(isoDateToUtcMs(isoDate)).getUTCDay();
  return jsDay === 0 ? 7 : jsDay;
}

/**
 * Fecha operativa automática: toma la fecha/hora actual en America/Bogota y le
 * suma `desplazamientoDia` (0 = mismo día; 1 = día siguiente).
 */
export function getOperationalDate(
  desplazamientoDia: number,
  now: Date | string | number = new Date(),
): OperationalDateInfo {
  const bogota = getBogotaDateTime(now);
  const offsetDays = Number.isFinite(desplazamientoDia) ? Math.trunc(desplazamientoDia) : 0;

  return {
    timeZone: BOGOTA_TIME_ZONE,
    bogotaDate: bogota.date,
    bogotaTime: bogota.time,
    bogotaDateTime: bogota.dateTime,
    offsetDays,
    operationalDate: addDaysToIsoDate(bogota.date, offsetDays),
  };
}

/** Igual que getOperationalDate, leyendo el desplazamiento del activo (UK100 = 0; XAUUSD/JP225/HK50 = 1). */
export function getOperationalDateForAsset(
  asset: Pick<SimulationAsset, "desplazamiento_dia">,
  now: Date | string | number = new Date(),
): OperationalDateInfo {
  const offset = Number(asset.desplazamiento_dia) === 1 ? 1 : 0;
  return getOperationalDate(offset, now);
}

/* ========================================================================== */
/*  Tipos de salida                                                           */
/* ========================================================================== */

export type EdgeAnalytics = {
  totalOps: number;
  winningOps: number;
  losingOps: number;
  breakEvenOps: number;
  /** 0–100; null si no hay operaciones. */
  winRatePct: number | null;
  averageWinR: number | null;
  /** Pérdida media con signo negativo. */
  averageLossR: number | null;
  /** averageWinR / |averageLossR|. Null si falta alguna de las dos muestras. */
  payoffReal: number | null;
  /** Media aritmética de rr_objetivo de los activos activos en la simulación. */
  averageRRObjetivo: number | null;
  /** Media aritmética del rr_planificado de las operaciones incluidas. */
  averagePlannedRR: number | null;
  /** payoffReal − averageRRObjetivo. */
  payoffVsTargetRR: number | null;
  /** 1 / (1 + payoffReal), en fracción 0–1. */
  breakEvenWinRate: number | null;
  breakEvenWinRatePct: number | null;
  /** winRatePct − breakEvenWinRatePct, en puntos porcentuales. */
  marginOverBreakEvenPct: number | null;
  expectancyR: number | null;
  profitFactor: number | null;
  /** Kelly completo: p − (1 − p) / payoff. Puede ser negativo (sin ventaja). */
  kellyFraction: number | null;
  kellyPct: number | null;
  maxWinningStreak: number;
  maxLosingStreak: number;
  totalR: number;
  grossProfitR: number;
  grossLossR: number;
  bestR: number | null;
  worstR: number | null;
};

export type DailyEquityPoint = {
  date: string;
  trades: number;
  winningTrades: number;
  losingTrades: number;
  breakEvenTrades: number;
  dailyR: number;
  cumulativeR: number;
  startEquityUsd: number;
  endEquityUsd: number;
  dailyPnlUsd: number;
  dailyReturnPct: number | null;
  /** 1R en $ al inicio del día. */
  riskPerRUsd: number;
  drawdownR: number;
  drawdownUsd: number;
  inDrawdown: boolean;
};

export type DailyAnalytics = {
  tradingDays: number;
  series: DailyEquityPoint[];
  finalEquityUsd: number;
  finalCumulativeR: number;
  netProfitUsd: number;
  netReturnPct: number | null;
  averageDailyR: number | null;
  /** Desviación estándar muestral (n − 1). */
  stdDailyR: number | null;
  /** sqrt(Σ min(0, r)² / n), con MAR = 0. */
  downsideDeviationR: number | null;
  sharpeAnnualized: number | null;
  sortinoAnnualized: number | null;
  /** Caída máxima desde un máximo previo usando cierres diarios, en R y $. */
  maxDrawdownR: number;
  maxDrawdownUsd: number;
  /** Net profit / max drawdown. `recoveryFactor` usa $; se añade la versión en R. */
  recoveryFactor: number | null;
  recoveryFactorR: number | null;
  pctDaysInDrawdown: number | null;
  percentile5DailyR: number | null;
  medianDailyR: number | null;
  bestDayR: number | null;
  worstDayR: number | null;
  positiveDays: number;
  negativeDays: number;
  flatDays: number;
  annualizationDays: typeof ANNUALIZATION_DAYS;
};

export type DailyAccountHealth = {
  date: string;
  limitPct: number | null;
  startEquityUsd: number;
  currentEquityUsd: number;
  pnlTodayR: number;
  pnlTodayUsd: number;
  /** Pérdida desde el inicio de hoy hasta el equity actual (0 si hoy va ganando). */
  drawdownUsd: number;
  drawdownPct: number | null;
  /** Peor caída intradía observable hoy respecto al inicio del día. */
  maxDrawdownUsd: number;
  maxDrawdownPct: number | null;
  /** Límite en $ = limitPct % × equity al inicio de hoy. */
  limitUsd: number | null;
  /** Equity en el que se tocaría el límite diario. */
  limitEquityUsd: number | null;
  /** Margen desde el equity actual hasta el límite (nunca negativo; 0 = límite tocado). */
  remainingUsd: number | null;
  /** Margen restante expresado en R con el riesgo por R vigente. */
  remainingR: number | null;
  breached: boolean;
  tradesToday: number;
};

export type TotalAccountHealth = {
  asOfDate: string;
  drawdownType: DrawdownType;
  /** capital_base para estático; máximo equity histórico para trailing. */
  referenceEquityUsd: number;
  peakEquityUsd: number;
  currentEquityUsd: number;
  currentCumulativeR: number;
  drawdownUsd: number;
  drawdownPct: number | null;
  limitPct: number | null;
  limitUsd: number | null;
  limitEquityUsd: number | null;
  remainingUsd: number | null;
  remainingR: number | null;
  breached: boolean;
};

export type AccountHealth = {
  asOfDate: string;
  countedTrades: number;
  pendingFutureTrades: number;
  currentEquityUsd: number;
  currentCumulativeR: number;
  /** 1R en $ al equity actual (0 si el equity es <= 0 con interés compuesto). */
  riskPerRUsd: number;
  daily: DailyAccountHealth;
  total: TotalAccountHealth;
};

export type PerformanceBucket = {
  key: string;
  label: string;
  days: number;
  trades: number;
  wins: number;
  losses: number;
  breakEven: number;
  totalR: number;
  grossProfitR: number;
  grossLossR: number;
  /** R medio por operación. */
  expectancyR: number | null;
  /** R medio por día de actividad. */
  averageDailyR: number | null;
  winRatePct: number | null;
  profitFactor: number | null;
  positiveDays: number;
  negativeDays: number;
  flatDays: number;
  bestDayR: number | null;
  worstDayR: number | null;
  weekday?: number;
  weekStart?: string;
  weekEnd?: string;
  month?: string;
};

export type BreakdownAnalytics = {
  /** Siempre 5 buckets, de lunes a viernes, aunque estén vacíos. */
  byWeekday: PerformanceBucket[];
  /** Sábado + domingo agrupados; se muestra aparte para no perder operaciones. */
  weekend: PerformanceBucket;
  /** De la primera a la última semana con actividad, rellenando semanas vacías. */
  byWeek: PerformanceBucket[];
  /** Del primer al último mes con actividad, rellenando meses vacíos. */
  byMonth: PerformanceBucket[];
};

export type LosingStreakBucket = {
  key: "1" | "2" | "3" | "4" | "5+";
  label: string;
  minLength: number;
  maxLength: number | null;
  realCount: number;
  expectedCount: number;
};

export type LosingStreakAnalysis = {
  totalOps: number;
  /** Probabilidad empírica de pérdida usada por el modelo: losingOps / totalOps. */
  lossProbability: number | null;
  realRuns: number;
  expectedRuns: number;
  realMaxLength: number;
  /** Distribución agrupada de rachas perdedoras reales vs. esperadas (Bernoulli). */
  buckets: LosingStreakBucket[];
};

export type NextDayState = "afterWin" | "afterLoss" | "afterZero";

export type NextDayBucket = {
  state: NextDayState;
  label: string;
  occurrences: number;
  positiveNextDays: number;
  averageNextDayR: number | null;
  positivePct: number | null;
};

export type NextDayAnalysis = {
  buckets: NextDayBucket[];
};

export type AnalyticsOperationalDate = {
  assetId: number;
  simbolo: string;
  desplazamientoDia: number;
  operationalDate: string;
};

export type AnalyticsMeta = {
  generatedAt: string;
  timeZone: typeof BOGOTA_TIME_ZONE;
  bogotaDateTime: BogotaDateTime;
  bogotaToday: string;
  totalInputTrades: number;
  includedTrades: number;
  /** Operaciones de activos que no están activos en la simulación. */
  excludedInactiveAssetTrades: number;
  /** Operaciones con fecha o resultado inválidos (no deberían existir tras las constraints). */
  excludedInvalidTrades: number;
  activeAssets: SimulationAsset[];
  capitalBase: number;
  riskPerOperation: number;
  interestedCompounded: boolean;
  currency: string;
  maxDailyDdPct: number | null;
  maxTotalDdPct: number | null;
  drawdownType: DrawdownType;
  operationalDates: AnalyticsOperationalDate[];
};

export type TradingAnalytics = {
  meta: AnalyticsMeta;
  edge: EdgeAnalytics;
  accountHealth: AccountHealth;
  daily: DailyAnalytics;
  breakdowns: BreakdownAnalytics;
  losingStreaks: LosingStreakAnalysis;
  nextDay: NextDayAnalysis;
};

/* ========================================================================== */
/*  Helpers numéricos y de fechas                                             */
/* ========================================================================== */

type NormalizedTrade = {
  id: string;
  assetId: number;
  fecha: string;
  resultadoR: number;
  rrPlanificado: number;
  createdAt: string;
  assetOrder: number;
};

type DayStats = {
  date: string;
  trades: number;
  wins: number;
  losses: number;
  breakEven: number;
  grossProfitR: number;
  grossLossR: number;
  totalR: number;
};

function finiteNumber(value: unknown, fallback = 0): number {
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function signOf(value: number): -1 | 0 | 1 {
  if (Math.abs(value) <= EPSILON) return 0;
  return value > 0 ? 1 : -1;
}

function average(values: readonly number[]): number | null {
  if (values.length === 0) return null;
  let sum = 0;
  for (const value of values) sum += value;
  return sum / values.length;
}

function sampleStd(values: readonly number[]): number | null {
  if (values.length < 2) return null;
  const mean = average(values);
  if (mean === null) return null;

  let sumSquares = 0;
  for (const value of values) {
    const diff = value - mean;
    sumSquares += diff * diff;
  }

  return Math.sqrt(Math.max(0, sumSquares / (values.length - 1)));
}

function downsideDeviation(values: readonly number[]): number | null {
  if (values.length === 0) return null;

  let sumSquares = 0;
  for (const value of values) {
    if (value < 0) sumSquares += value * value;
  }

  return Math.sqrt(sumSquares / values.length);
}

/** Cuantil con interpolación lineal (tipo 7; PERCENTILE.INC). Asume `sorted` ascendente. */
function quantileFromSorted(sorted: readonly number[], q: number): number | null {
  if (sorted.length === 0) return null;
  if (sorted.length === 1) return sorted[0];

  const position = (sorted.length - 1) * clamp(q, 0, 1);
  const lower = Math.floor(position);
  const upper = Math.ceil(position);
  const weight = position - lower;

  return sorted[lower] * (1 - weight) + sorted[upper] * weight;
}

function riskDollarsAtEquity(
  equity: number,
  compounding: boolean,
  capitalBase: number,
  riskFraction: number,
): number {
  const base = compounding ? Math.max(0, equity) : capitalBase;
  return Math.max(0, base) * riskFraction;
}

function normalizeLimitPct(value: unknown): number | null {
  if (value === null || value === undefined) return null;
  const parsed = finiteNumber(value, Number.NaN);
  if (!Number.isFinite(parsed) || parsed <= 0) return null;
  return clamp(parsed, 0, 100);
}

/* ========================================================================== */
/*  Simulación de equity y salud de cuenta                                    */
/* ========================================================================== */

type PortfolioParams = {
  capitalBase: number;
  riskFraction: number;
  compounding: boolean;
  drawdownType: DrawdownType;
  maxDailyDdPct: number | null;
  maxTotalDdPct: number | null;
  currency: string;
};

function computeDailyAnalytics(
  sortedTrades: readonly NormalizedTrade[],
  params: PortfolioParams,
): { daily: DailyAnalytics; dayStats: Map<string, DayStats> } {
  const { capitalBase, riskFraction, compounding } = params;

  const byDate = new Map<string, NormalizedTrade[]>();
  for (const trade of sortedTrades) {
    const bucket = byDate.get(trade.fecha);
    if (bucket) bucket.push(trade);
    else byDate.set(trade.fecha, [trade]);
  }

  const dates = [...byDate.keys()].sort((a, b) => a.localeCompare(b));
  const dayStats = new Map<string, DayStats>();
  const series: DailyEquityPoint[] = [];

  let equity = capitalBase;
  let cumulativeR = 0;
  let peakR = 0;
  let peakEquity = capitalBase;
  let maxDrawdownR = 0;
  let maxDrawdownUsd = 0;
  let daysInDrawdown = 0;
  let positiveDays = 0;
  let negativeDays = 0;
  let flatDays = 0;

  for (const date of dates) {
    const dayTrades = byDate.get(date) ?? [];
    const startEquity = equity;
    const riskPerRAtStart = riskDollarsAtEquity(
      startEquity,
      compounding,
      capitalBase,
      riskFraction,
    );

    let dailyR = 0;
    let wins = 0;
    let losses = 0;
    let breakEven = 0;
    let grossProfitR = 0;
    let grossLossR = 0;

    for (const trade of dayTrades) {
      const risk = riskDollarsAtEquity(equity, compounding, capitalBase, riskFraction);
      equity += trade.resultadoR * risk;
      dailyR += trade.resultadoR;
      cumulativeR += trade.resultadoR;

      if (trade.resultadoR > 0) {
        wins += 1;
        grossProfitR += trade.resultadoR;
      } else if (trade.resultadoR < 0) {
        losses += 1;
        grossLossR += Math.abs(trade.resultadoR);
      } else {
        breakEven += 1;
      }
    }

    if (cumulativeR > peakR) peakR = cumulativeR;
    if (equity > peakEquity) peakEquity = equity;

    const drawdownR = Math.max(0, peakR - cumulativeR);
    const drawdownUsd = Math.max(0, peakEquity - equity);
    if (drawdownR > maxDrawdownR) maxDrawdownR = drawdownR;
    if (drawdownUsd > maxDrawdownUsd) maxDrawdownUsd = drawdownUsd;

    const inDrawdown = drawdownR > EPSILON;
    if (inDrawdown) daysInDrawdown += 1;

    const daySign = signOf(dailyR);
    if (daySign > 0) positiveDays += 1;
    else if (daySign < 0) negativeDays += 1;
    else flatDays += 1;

    const dailyPnlUsd = equity - startEquity;

    series.push({
      date,
      trades: dayTrades.length,
      winningTrades: wins,
      losingTrades: losses,
      breakEvenTrades: breakEven,
      dailyR,
      cumulativeR,
      startEquityUsd: startEquity,
      endEquityUsd: equity,
      dailyPnlUsd,
      dailyReturnPct: startEquity > 0 ? (dailyPnlUsd / startEquity) * 100 : null,
      riskPerRUsd: riskPerRAtStart,
      drawdownR,
      drawdownUsd,
      inDrawdown,
    });

    dayStats.set(date, {
      date,
      trades: dayTrades.length,
      wins,
      losses,
      breakEven,
      grossProfitR,
      grossLossR,
      totalR: dailyR,
    });
  }

  const dailyRValues = series.map((point) => point.dailyR);
  const sortedDailyR = [...dailyRValues].sort((a, b) => a - b);
  const countDays = series.length;
  const averageDailyR = average(dailyRValues);
  const stdDailyR = sampleStd(dailyRValues);
  const downsideDeviationR = downsideDeviation(dailyRValues);

  const sharpeAnnualized =
    averageDailyR !== null &&
    stdDailyR !== null &&
    stdDailyR > EPSILON
      ? (averageDailyR / stdDailyR) * Math.sqrt(ANNUALIZATION_DAYS)
      : null;

  const sortinoAnnualized =
    countDays >= 2 &&
    averageDailyR !== null &&
    downsideDeviationR !== null &&
    downsideDeviationR > EPSILON
      ? (averageDailyR / downsideDeviationR) * Math.sqrt(ANNUALIZATION_DAYS)
      : null;

  const finalEquityUsd = equity;
  const netProfitUsd = finalEquityUsd - capitalBase;

  const daily: DailyAnalytics = {
    tradingDays: countDays,
    series,
    finalEquityUsd,
    finalCumulativeR: cumulativeR,
    netProfitUsd,
    netReturnPct: capitalBase > 0 ? (netProfitUsd / capitalBase) * 100 : null,
    averageDailyR,
    stdDailyR,
    downsideDeviationR,
    sharpeAnnualized,
    sortinoAnnualized,
    maxDrawdownR,
    maxDrawdownUsd,
    recoveryFactor: maxDrawdownUsd > EPSILON ? netProfitUsd / maxDrawdownUsd : null,
    recoveryFactorR: maxDrawdownR > EPSILON ? cumulativeR / maxDrawdownR : null,
    pctDaysInDrawdown: countDays > 0 ? (daysInDrawdown / countDays) * 100 : null,
    percentile5DailyR: quantileFromSorted(sortedDailyR, 0.05),
    medianDailyR: quantileFromSorted(sortedDailyR, 0.5),
    bestDayR: sortedDailyR.length > 0 ? sortedDailyR[sortedDailyR.length - 1] : null,
    worstDayR: sortedDailyR.length > 0 ? sortedDailyR[0] : null,
    positiveDays,
    negativeDays,
    flatDays,
    annualizationDays: ANNUALIZATION_DAYS,
  };

  return { daily, dayStats };
}

function computeAccountHealth(
  sortedTrades: readonly NormalizedTrade[],
  params: PortfolioParams,
  bogotaToday: string,
): AccountHealth {
  const { capitalBase, riskFraction, compounding, drawdownType } = params;

  // As-of hoy: las fechas operativas futuras todavía no afectan la salud actual.
  let firstFutureIndex = sortedTrades.length;
  for (let i = 0; i < sortedTrades.length; i += 1) {
    if (sortedTrades[i].fecha > bogotaToday) {
      firstFutureIndex = i;
      break;
    }
  }

  const countedTrades = sortedTrades.slice(0, firstFutureIndex);
  const pendingFutureTrades = sortedTrades.length - countedTrades.length;
  const todayTrades = countedTrades.filter((trade) => trade.fecha === bogotaToday);
  const previousTrades = countedTrades.filter((trade) => trade.fecha < bogotaToday);

  let previousEquity = capitalBase;
  let previousR = 0;
  let peakEquity = capitalBase;

  for (const trade of previousTrades) {
    const risk = riskDollarsAtEquity(previousEquity, compounding, capitalBase, riskFraction);
    previousEquity += trade.resultadoR * risk;
    previousR += trade.resultadoR;
    if (previousEquity > peakEquity) peakEquity = previousEquity;
  }

  const startEquity = previousEquity;
  let currentEquity = startEquity;
  let currentR = previousR;
  let lowEquity = startEquity;

  for (const trade of todayTrades) {
    const risk = riskDollarsAtEquity(currentEquity, compounding, capitalBase, riskFraction);
    currentEquity += trade.resultadoR * risk;
    currentR += trade.resultadoR;
    if (currentEquity < lowEquity) lowEquity = currentEquity;
    if (currentEquity > peakEquity) peakEquity = currentEquity;
  }

  const riskPerRNow = riskDollarsAtEquity(currentEquity, compounding, capitalBase, riskFraction);

  const dailyPnlUsd = currentEquity - startEquity;
  const dailyDrawdownUsd = Math.max(0, startEquity - currentEquity);
  const dailyDrawdownPct = startEquity > 0 ? (dailyDrawdownUsd / startEquity) * 100 : null;
  const dailyMaxDrawdownUsd = Math.max(0, startEquity - lowEquity);
  const dailyMaxDrawdownPct =
    startEquity > 0 ? (dailyMaxDrawdownUsd / startEquity) * 100 : null;

  const dailyLimitPct = params.maxDailyDdPct;
  const dailyLimitUsd =
    dailyLimitPct !== null ? Math.max(0, startEquity) * (dailyLimitPct / 100) : null;
  const dailyLimitEquityUsd =
    dailyLimitUsd !== null ? startEquity - dailyLimitUsd : null;
  const dailyRemainingUsd =
    dailyLimitEquityUsd !== null
      ? Math.max(0, currentEquity - dailyLimitEquityUsd)
      : null;
  const dailyBreached =
    dailyLimitPct !== null &&
    dailyMaxDrawdownPct !== null &&
    dailyMaxDrawdownPct >= dailyLimitPct - EPSILON;

  const daily: DailyAccountHealth = {
    date: bogotaToday,
    limitPct: dailyLimitPct,
    startEquityUsd: startEquity,
    currentEquityUsd: currentEquity,
    pnlTodayR: currentR - previousR,
    pnlTodayUsd: dailyPnlUsd,
    drawdownUsd: dailyDrawdownUsd,
    drawdownPct: dailyDrawdownPct,
    maxDrawdownUsd: dailyMaxDrawdownUsd,
    maxDrawdownPct: dailyMaxDrawdownPct,
    limitUsd: dailyLimitUsd,
    limitEquityUsd: dailyLimitEquityUsd,
    remainingUsd: dailyRemainingUsd,
    remainingR:
      dailyRemainingUsd !== null && riskPerRNow > EPSILON
        ? dailyRemainingUsd / riskPerRNow
        : null,
    breached: dailyBreached,
    tradesToday: todayTrades.length,
  };

  const totalReferenceEquity = drawdownType === "trailing" ? peakEquity : capitalBase;
  const totalDrawdownUsd = Math.max(0, totalReferenceEquity - currentEquity);
  const totalDrawdownPct =
    totalReferenceEquity > 0 ? (totalDrawdownUsd / totalReferenceEquity) * 100 : null;

  const totalLimitPct = params.maxTotalDdPct;
  const totalLimitUsd =
    totalLimitPct !== null
      ? Math.max(0, totalReferenceEquity) * (totalLimitPct / 100)
      : null;
  const totalLimitEquityUsd =
    totalLimitUsd !== null ? totalReferenceEquity - totalLimitUsd : null;
  const totalRemainingUsd =
    totalLimitEquityUsd !== null
      ? Math.max(0, currentEquity - totalLimitEquityUsd)
      : null;
  const totalBreached =
    totalLimitEquityUsd !== null && currentEquity <= totalLimitEquityUsd + EPSILON;

  const total: TotalAccountHealth = {
    asOfDate: bogotaToday,
    drawdownType,
    referenceEquityUsd: totalReferenceEquity,
    peakEquityUsd: peakEquity,
    currentEquityUsd: currentEquity,
    currentCumulativeR: currentR,
    drawdownUsd: totalDrawdownUsd,
    drawdownPct: totalDrawdownPct,
    limitPct: totalLimitPct,
    limitUsd: totalLimitUsd,
    limitEquityUsd: totalLimitEquityUsd,
    remainingUsd: totalRemainingUsd,
    remainingR:
      totalRemainingUsd !== null && riskPerRNow > EPSILON
        ? totalRemainingUsd / riskPerRNow
        : null,
    breached: totalBreached,
  };

  return {
    asOfDate: bogotaToday,
    countedTrades: countedTrades.length,
    pendingFutureTrades,
    currentEquityUsd: currentEquity,
    currentCumulativeR: currentR,
    riskPerRUsd: riskPerRNow,
    daily,
    total,
  };
}

/* ========================================================================== */
/*  Edge por operación                                                        */
/* ========================================================================== */

function computeEdge(
  sortedTrades: readonly NormalizedTrade[],
  activeAssets: readonly SimulationAsset[],
): EdgeAnalytics {
  const totalOps = sortedTrades.length;
  let winningOps = 0;
  let losingOps = 0;
  let breakEvenOps = 0;
  let grossProfitR = 0;
  let grossLossR = 0;
  let totalR = 0;
  let bestR: number | null = null;
  let worstR: number | null = null;
  let maxWinningStreak = 0;
  let maxLosingStreak = 0;
  let currentWinningStreak = 0;
  let currentLosingStreak = 0;

  for (const trade of sortedTrades) {
    const result = trade.resultadoR;
    totalR += result;

    if (bestR === null || result > bestR) bestR = result;
    if (worstR === null || result < worstR) worstR = result;

    if (result > 0) {
      winningOps += 1;
      grossProfitR += result;
      currentWinningStreak += 1;
      currentLosingStreak = 0;
      if (currentWinningStreak > maxWinningStreak) maxWinningStreak = currentWinningStreak;
    } else if (result < 0) {
      losingOps += 1;
      grossLossR += Math.abs(result);
      currentLosingStreak += 1;
      currentWinningStreak = 0;
      if (currentLosingStreak > maxLosingStreak) maxLosingStreak = currentLosingStreak;
    } else {
      // Un 0R no es ganancia ni pérdida: corta ambas rachas.
      breakEvenOps += 1;
      currentWinningStreak = 0;
      currentLosingStreak = 0;
    }
  }

  const winRatePct = totalOps > 0 ? (winningOps / totalOps) * 100 : null;
  const averageWinR = winningOps > 0 ? grossProfitR / winningOps : null;
  const averageLossR = losingOps > 0 ? -(grossLossR / losingOps) : null;
  const payoffReal =
    averageWinR !== null && averageLossR !== null && Math.abs(averageLossR) > 0
      ? averageWinR / Math.abs(averageLossR)
      : null;

  const targetValues = activeAssets
    .map((asset) => finiteNumber(asset.rr_objetivo, Number.NaN))
    .filter((value) => Number.isFinite(value) && value > 0);
  const averageRRObjetivo = average(targetValues);

  const plannedValues = sortedTrades
    .map((trade) => trade.rrPlanificado)
    .filter((value) => Number.isFinite(value) && value > 0);
  const averagePlannedRR = average(plannedValues);

  const payoffVsTargetRR =
    payoffReal !== null && averageRRObjetivo !== null
      ? payoffReal - averageRRObjetivo
      : null;

  const breakEvenWinRate =
    payoffReal !== null && payoffReal > 0 ? 1 / (1 + payoffReal) : null;
  const breakEvenWinRatePct =
    breakEvenWinRate !== null ? breakEvenWinRate * 100 : null;
  const marginOverBreakEvenPct =
    winRatePct !== null && breakEvenWinRatePct !== null
      ? winRatePct - breakEvenWinRatePct
      : null;

  let kellyFraction: number | null = null;
  if (winRatePct !== null && payoffReal !== null && payoffReal > 0) {
    // p − (1 − p) / payoff, con p = % acierto / 100 y payoff = ganancia media / |pérdida media|.
    const p = winRatePct / 100;
    kellyFraction = p - (1 - p) / payoffReal;
  }

  return {
    totalOps,
    winningOps,
    losingOps,
    breakEvenOps,
    winRatePct,
    averageWinR,
    averageLossR,
    payoffReal,
    averageRRObjetivo,
    averagePlannedRR,
    payoffVsTargetRR,
    breakEvenWinRate,
    breakEvenWinRatePct,
    marginOverBreakEvenPct,
    expectancyR: totalOps > 0 ? totalR / totalOps : null,
    profitFactor: grossLossR > 0 ? grossProfitR / grossLossR : null,
    kellyFraction,
    kellyPct: kellyFraction !== null ? kellyFraction * 100 : null,
    maxWinningStreak,
    maxLosingStreak,
    totalR,
    grossProfitR,
    grossLossR,
    bestR,
    worstR,
  };
}

/* ========================================================================== */
/*  Desgloses: día de la semana, semana (lun–dom) y mes                       */
/* ========================================================================== */

const WEEKDAY_KEYS = ["monday", "tuesday", "wednesday", "thursday", "friday"] as const;
const WEEKDAY_LABELS = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes"] as const;
const SHORT_MONTHS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const FULL_MONTHS = [
  "Enero",
  "Febrero",
  "Marzo",
  "Abril",
  "Mayo",
  "Junio",
  "Julio",
  "Agosto",
  "Septiembre",
  "Octubre",
  "Noviembre",
  "Diciembre",
];

function shortSpanishDate(isoDate: string): string {
  const [year, month, day] = isoDate.split("-").map(Number);
  return `${day} ${SHORT_MONTHS[month - 1]} ${year}`;
}

function buildBucket(
  key: string,
  label: string,
  dates: readonly string[],
  statsByDate: ReadonlyMap<string, DayStats>,
  meta?: Partial<Pick<PerformanceBucket, "weekday" | "weekStart" | "weekEnd" | "month">>,
): PerformanceBucket {
  let trades = 0;
  let wins = 0;
  let losses = 0;
  let breakEven = 0;
  let totalR = 0;
  let grossProfitR = 0;
  let grossLossR = 0;
  let positiveDays = 0;
  let negativeDays = 0;
  let flatDays = 0;
  let bestDayR: number | null = null;
  let worstDayR: number | null = null;

  for (const date of dates) {
    const day = statsByDate.get(date);
    if (!day) continue;

    trades += day.trades;
    wins += day.wins;
    losses += day.losses;
    breakEven += day.breakEven;
    totalR += day.totalR;
    grossProfitR += day.grossProfitR;
    grossLossR += day.grossLossR;

    if (bestDayR === null || day.totalR > bestDayR) bestDayR = day.totalR;
    if (worstDayR === null || day.totalR < worstDayR) worstDayR = day.totalR;

    const daySign = signOf(day.totalR);
    if (daySign > 0) positiveDays += 1;
    else if (daySign < 0) negativeDays += 1;
    else flatDays += 1;
  }

  const days = dates.length;

  return {
    key,
    label,
    days,
    trades,
    wins,
    losses,
    breakEven,
    totalR,
    grossProfitR,
    grossLossR,
    expectancyR: trades > 0 ? totalR / trades : null,
    averageDailyR: days > 0 ? totalR / days : null,
    winRatePct: trades > 0 ? (wins / trades) * 100 : null,
    profitFactor: grossLossR > 0 ? grossProfitR / grossLossR : null,
    positiveDays,
    negativeDays,
    flatDays,
    bestDayR,
    worstDayR,
    ...meta,
  };
}

function startOfWeekUtcMs(isoDate: string): number {
  const ms = isoDateToUtcMs(isoDate);
  const isoDay = isoWeekdayFromDate(isoDate);
  return ms - (isoDay - 1) * DAY_MS;
}

function computeBreakdowns(
  dayStats: ReadonlyMap<string, DayStats>,
): BreakdownAnalytics {
  const activeDates = [...dayStats.keys()].sort((a, b) => a.localeCompare(b));
  const activeDateSet = new Set(activeDates);

  const weekdayDateKeys: string[][] = WEEKDAY_KEYS.map(() => []);
  const weekendDateKeys: string[] = [];

  for (const date of activeDates) {
    const isoDay = isoWeekdayFromDate(date);
    if (isoDay >= 1 && isoDay <= 5) weekdayDateKeys[isoDay - 1].push(date);
    else weekendDateKeys.push(date);
  }

  const byWeekday = WEEKDAY_KEYS.map((key, index) =>
    buildBucket(key, WEEKDAY_LABELS[index], weekdayDateKeys[index], dayStats, {
      weekday: index + 1,
    }),
  );

  const weekend = buildBucket("weekend", "Fin de semana", weekendDateKeys, dayStats);

  // Semanas de lunes a domingo, desde la primera hasta la última con actividad.
  const byWeek: PerformanceBucket[] = [];
  if (activeDates.length > 0) {
    const firstMonday = startOfWeekUtcMs(activeDates[0]);
    const lastMonday = startOfWeekUtcMs(activeDates[activeDates.length - 1]);

    for (let monday = firstMonday; monday <= lastMonday; monday += 7 * DAY_MS) {
      const weekStart = utcMsToIsoDate(monday);
      const weekEnd = utcMsToIsoDate(monday + 6 * DAY_MS);
      const dates = activeDates.filter((date) => {
        if (!activeDateSet.has(date)) return false;
        const ms = isoDateToUtcMs(date);
        return ms >= monday && ms < monday + 7 * DAY_MS;
      });

      byWeek.push(
        buildBucket(
          weekStart,
          `${shortSpanishDate(weekStart)} – ${shortSpanishDate(weekEnd)}`,
          dates,
          dayStats,
          { weekStart, weekEnd },
        ),
      );
    }
  }

  // Meses desde el primero hasta el último con actividad.
  const byMonth: PerformanceBucket[] = [];
  if (activeDates.length > 0) {
    const firstMonthKey = activeDates[0].slice(0, 7);
    const lastMonthKey = activeDates[activeDates.length - 1].slice(0, 7);
    let [year, month] = firstMonthKey.split("-").map(Number);

    while (`${String(year).padStart(4, "0")}-${pad2(month)}` <= lastMonthKey) {
      const monthKey = `${String(year).padStart(4, "0")}-${pad2(month)}`;
      const dates = activeDates.filter((date) => date.startsWith(`${monthKey}-`));

      byMonth.push(
        buildBucket(monthKey, `${FULL_MONTHS[month - 1]} ${year}`, dates, dayStats, {
          month: monthKey,
        }),
      );

      month += 1;
      if (month > 12) {
        month = 1;
        year += 1;
      }
    }
  }

  return { byWeekday, weekend, byWeek, byMonth };
}

/* ========================================================================== */
/*  Rachas perdedoras: reales vs. esperadas teóricas                          */
/* ========================================================================== */

/**
 * Número esperado de rachas (runs) de pérdidas de longitud exactamente k en N
 * ensayos Bernoulli independientes con probabilidad de pérdida q, contando
 * rachas maximales (incluidas las que tocan los extremos de la serie).
 */
function expectedLossRunsExactLength(n: number, k: number, q: number): number {
  if (n <= 0 || k < 1 || k > n) return 0;
  if (k === n) return q ** n;

  const p = 1 - q;
  const interiors = Math.max(n - k - 1, 0);
  return q ** k * (2 * p + interiors * p * p);
}

function computeLosingStreaks(sortedTrades: readonly NormalizedTrade[]): LosingStreakAnalysis {
  const totalOps = sortedTrades.length;

  let currentRun = 0;
  const realRunsLengths: number[] = [];
  for (const trade of sortedTrades) {
    if (trade.resultadoR < 0) {
      currentRun += 1;
    } else if (currentRun > 0) {
      realRunsLengths.push(currentRun);
      currentRun = 0;
    }
  }
  if (currentRun > 0) realRunsLengths.push(currentRun);

  const lossProbability = totalOps > 0 ? sortedTrades.filter((t) => t.resultadoR < 0).length / totalOps : null;
  const expectedByLength: number[] = [];
  if (totalOps > 0 && lossProbability !== null) {
    for (let k = 1; k <= totalOps; k += 1) {
      expectedByLength.push(expectedLossRunsExactLength(totalOps, k, lossProbability));
    }
  }

  const buckets: LosingStreakBucket[] = [
    { key: "1", label: "1", minLength: 1, maxLength: 1, realCount: 0, expectedCount: 0 },
    { key: "2", label: "2", minLength: 2, maxLength: 2, realCount: 0, expectedCount: 0 },
    { key: "3", label: "3", minLength: 3, maxLength: 3, realCount: 0, expectedCount: 0 },
    { key: "4", label: "4", minLength: 4, maxLength: 4, realCount: 0, expectedCount: 0 },
    { key: "5+", label: "5 o más", minLength: 5, maxLength: null, realCount: 0, expectedCount: 0 },
  ];

  const bucketIndexForLength = (length: number): number => Math.min(length, 5) - 1;

  for (const length of realRunsLengths) {
    const index = bucketIndexForLength(length);
    buckets[index].realCount += 1;
  }

  expectedByLength.forEach((expected, index) => {
    const length = index + 1;
    buckets[bucketIndexForLength(length)].expectedCount += expected;
  });

  const expectedRuns = buckets.reduce((sum, bucket) => sum + bucket.expectedCount, 0);

  return {
    totalOps,
    lossProbability,
    realRuns: realRunsLengths.length,
    expectedRuns,
    realMaxLength: realRunsLengths.length > 0 ? Math.max(...realRunsLengths) : 0,
    buckets,
  };
}

/* ========================================================================== */
/*  Análisis «día siguiente»                                                  */
/* ========================================================================== */

function computeNextDayAnalysis(series: readonly DailyEquityPoint[]): NextDayAnalysis {
  const labels: Record<NextDayState, string> = {
    afterWin: "Tras día ganador",
    afterLoss: "Tras día perdedor",
    afterZero: "Tras día 0R",
  };

  const buckets: NextDayBucket[] = [
    {
      state: "afterWin",
      label: labels.afterWin,
      occurrences: 0,
      positiveNextDays: 0,
      averageNextDayR: null,
      positivePct: null,
    },
    {
      state: "afterLoss",
      label: labels.afterLoss,
      occurrences: 0,
      positiveNextDays: 0,
      averageNextDayR: null,
      positivePct: null,
    },
    {
      state: "afterZero",
      label: labels.afterZero,
      occurrences: 0,
      positiveNextDays: 0,
      averageNextDayR: null,
      positivePct: null,
    },
  ];

  const indexByState: Record<NextDayState, number> = {
    afterWin: 0,
    afterLoss: 1,
    afterZero: 2,
  };
  const nextDaySums = [0, 0, 0];

  // La serie diaria solo contiene fechas con operaciones; el «día siguiente» es
  // la siguiente fecha operativa registrada, no necesariamente el día natural.
  for (let i = 0; i < series.length - 1; i += 1) {
    const previousSign = signOf(series[i].dailyR);
    const nextDayR = series[i + 1].dailyR;
    const state: NextDayState =
      previousSign > 0 ? "afterWin" : previousSign < 0 ? "afterLoss" : "afterZero";
    const bucketIndex = indexByState[state];

    buckets[bucketIndex].occurrences += 1;
    nextDaySums[bucketIndex] += nextDayR;
    if (signOf(nextDayR) > 0) buckets[bucketIndex].positiveNextDays += 1;
  }

  buckets.forEach((bucket, index) => {
    bucket.averageNextDayR =
      bucket.occurrences > 0 ? nextDaySums[index] / bucket.occurrences : null;
    bucket.positivePct =
      bucket.occurrences > 0 ? (bucket.positiveNextDays / bucket.occurrences) * 100 : null;
  });

  return { buckets };
}

/* ========================================================================== */
/*  Punto de entrada                                                          */
/* ========================================================================== */

/**
 * Calcula el motor estadístico completo. Es determinista y segura con 0 trades:
 * los importes y conteos parten de 0 y las métricas sin muestra son null.
 */
export function calculateTradingAnalytics(input: TradingAnalyticsInput): TradingAnalytics {
  const now = normalizeNow(input.now);
  const bogota = getBogotaDateTime(now);
  const bogotaToday = bogota.date;

  const capitalBase = Math.max(0, finiteNumber(input.portfolio.capital_base, 0));
  const riskFraction = clamp(finiteNumber(input.portfolio.riesgo_por_operacion, 0), 0, 1);
  const compounding = Boolean(input.portfolio.interes_compuesto);
  const drawdownType: DrawdownType =
    input.portfolio.tipo_dd_total === "trailing" ? "trailing" : "estatico";
  const currency = String(input.portfolio.moneda || "USD");
  const maxDailyDdPct = normalizeLimitPct(input.portfolio.max_daily_dd_pct);
  const maxTotalDdPct = normalizeLimitPct(input.portfolio.max_total_dd_pct);

  const params: PortfolioParams = {
    capitalBase,
    riskFraction,
    compounding,
    drawdownType,
    maxDailyDdPct,
    maxTotalDdPct,
    currency,
  };

  // 1) Activos activos en la simulación (sin duplicados; false = fuera).
  const activeAssetMap = new Map<number, SimulationAsset>();
  for (const rawAsset of input.assets) {
    if (rawAsset.activo_en_simulacion === false) continue;
    const id = finiteNumber(rawAsset.id, Number.NaN);
    if (!Number.isFinite(id) || activeAssetMap.has(id)) continue;

    const rr = finiteNumber(rawAsset.rr_objetivo, 0);
    activeAssetMap.set(id, {
      ...rawAsset,
      id,
      simbolo: String(rawAsset.simbolo || ""),
      rr_objetivo: rr,
      desplazamiento_dia: Number(rawAsset.desplazamiento_dia) === 1 ? 1 : 0,
      orden_intradia: finiteNumber(rawAsset.orden_intradia, 0),
      activo_en_simulacion: true,
    });
  }

  const activeAssets = [...activeAssetMap.values()].sort(
    (a, b) =>
      a.orden_intradia - b.orden_intradia ||
      a.simbolo.localeCompare(b.simbolo) ||
      a.id - b.id,
  );

  // 2) Normalizar y ordenar las operaciones incluidas.
  let excludedInactiveAssetTrades = 0;
  let excludedInvalidTrades = 0;
  const normalizedTrades: NormalizedTrade[] = [];

  for (const rawTrade of input.trades) {
    const result = Number(rawTrade.resultado_r);
    const assetId = Number(rawTrade.asset_id);
    const date = String(rawTrade.fecha_operativa ?? "");

    if (!Number.isFinite(result) || !Number.isFinite(assetId) || !isValidIsoDate(date)) {
      excludedInvalidTrades += 1;
      continue;
    }

    const asset = activeAssetMap.get(assetId);
    if (!asset) {
      excludedInactiveAssetTrades += 1;
      continue;
    }

    const planned = Number(rawTrade.rr_planificado);
    normalizedTrades.push({
      id: String(rawTrade.id ?? ""),
      assetId,
      fecha: date,
      resultadoR: result,
      rrPlanificado: Number.isFinite(planned) ? planned : Number.NaN,
      createdAt: String(rawTrade.created_at ?? ""),
      assetOrder: asset.orden_intradia,
    });
  }

  normalizedTrades.sort((a, b) => {
    const byDate = a.fecha.localeCompare(b.fecha);
    if (byDate !== 0) return byDate;

    const byAssetOrder = a.assetOrder - b.assetOrder;
    if (byAssetOrder !== 0) return byAssetOrder;

    const byCreation = a.createdAt.localeCompare(b.createdAt);
    if (byCreation !== 0) return byCreation;

    return a.id.localeCompare(b.id);
  });

  // 3) Fechas operativas sugeridas para los activos activos (hora de Bogotá).
  const operationalDates: AnalyticsOperationalDate[] = activeAssets.map((asset) => ({
    assetId: asset.id,
    simbolo: asset.simbolo,
    desplazamientoDia: asset.desplazamiento_dia,
    operationalDate: getOperationalDateForAsset(asset, now).operationalDate,
  }));

  // 4) Cálculos.
  const edge = computeEdge(normalizedTrades, activeAssets);
  const { daily, dayStats } = computeDailyAnalytics(normalizedTrades, params);
  const accountHealth = computeAccountHealth(normalizedTrades, params, bogotaToday);
  const breakdowns = computeBreakdowns(dayStats);
  const losingStreaks = computeLosingStreaks(normalizedTrades);
  const nextDay = computeNextDayAnalysis(daily.series);

  const meta: AnalyticsMeta = {
    generatedAt: now.toISOString(),
    timeZone: BOGOTA_TIME_ZONE,
    bogotaDateTime: bogota,
    bogotaToday,
    totalInputTrades: input.trades.length,
    includedTrades: normalizedTrades.length,
    excludedInactiveAssetTrades,
    excludedInvalidTrades,
    activeAssets,
    capitalBase,
    riskPerOperation: riskFraction,
    interestedCompounded: compounding,
    currency,
    maxDailyDdPct,
    maxTotalDdPct,
    drawdownType,
    operationalDates,
  };

  return {
    meta,
    edge,
    accountHealth,
    daily,
    breakdowns,
    losingStreaks,
    nextDay,
  };
}

/**
 * Nombre alternativo en español para el punto de entrada principal.
 * Útil si prefieres importar `calcularAnaliticaTrading`.
 */
export const calcularAnaliticaTrading = calculateTradingAnalytics;

/** Compatibilidad con el nombre en español de la fecha operativa. */
export const calcularFechaOperativa = getOperationalDate;
