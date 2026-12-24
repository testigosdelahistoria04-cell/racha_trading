import test from "node:test";
import assert from "node:assert/strict";
import {
  ANNUALIZATION_DAYS,
  addDaysToIsoDate,
  calculateTradingAnalytics,
  getBogotaDateTime,
  getOperationalDate,
  getOperationalDateForAsset,
  simulationAssetsFromLinks,
} from "../src/lib/tradingAnalytics.ts";

/* -------------------------------------------------------------------------- */
/*  Fixtures y utilidades                                                     */
/* -------------------------------------------------------------------------- */

const UK100 = {
  id: 1,
  simbolo: "UK100",
  rr_objetivo: 0.5,
  desplazamiento_dia: 0,
  orden_intradia: 1,
};
const XAUUSD = {
  id: 2,
  simbolo: "XAUUSD",
  rr_objetivo: 2,
  desplazamiento_dia: 1,
  orden_intradia: 2,
};

function portfolio(overrides = {}) {
  return {
    id: "p-1",
    nombre: "Cuenta Principal",
    capital_base: 1000,
    riesgo_por_operacion: 0.01,
    interes_compuesto: false,
    moneda: "USD",
    max_daily_dd_pct: null,
    max_total_dd_pct: null,
    tipo_dd_total: "estatico",
    ...overrides,
  };
}

let tradeSequence = 0;
function trade(overrides = {}) {
  tradeSequence += 1;
  const date = overrides.fecha_operativa ?? "2026-12-01";
  return {
    id: `00000000-0000-4000-8000-${String(tradeSequence).padStart(12, "0")}`,
    portfolio_id: "p-1",
    asset_id: 1,
    fecha_operativa: date,
    resultado_r: 1,
    rr_planificado: 0.5,
    created_at: `${date}T12:00:00.000Z`,
    ...overrides,
  };
}

function approx(actual, expected, epsilon = 1e-9, message = "") {
  assert.equal(typeof actual, "number", `Se esperaba un número. ${message}`);
  assert.ok(
    Math.abs(actual - expected) <= epsilon,
    `${message ? message + ": " : ""}${actual} no es ≈ ${expected} (dif ${Math.abs(actual - expected)})`,
  );
}

function assertFiniteDeep(value, path = "result") {
  if (typeof value === "number") {
    assert.ok(Number.isFinite(value), `${path} debe ser finito, recibido ${value}`);
    return;
  }
  if (Array.isArray(value)) {
    value.forEach((item, index) => assertFiniteDeep(item, `${path}[${index}]`));
    return;
  }
  if (value && typeof value === "object") {
    for (const [key, nested] of Object.entries(value)) {
      assertFiniteDeep(nested, `${path}.${key}`);
    }
  }
}

/**
 * Cinco operaciones en una sola semana (martes 1 → viernes 4 de dic 2026):
 *   +1R, −0.5R, +2R, 0R, −1R
 * Activos: UK100 (orden 1, rr 0.5) y XAUUSD (orden 2, rr 2).
 */
function coreFixture(overrides = {}) {
  const trades = [
    trade({ fecha_operativa: "2026-12-01", asset_id: 1, resultado_r: 1, rr_planificado: 0.5, created_at: "2026-12-01T12:00:00.000Z" }),
    trade({ fecha_operativa: "2026-12-01", asset_id: 2, resultado_r: -0.5, rr_planificado: 2, created_at: "2026-12-01T12:01:00.000Z" }),
    trade({ fecha_operativa: "2026-12-02", asset_id: 1, resultado_r: 2, rr_planificado: 2, created_at: "2026-12-02T12:00:00.000Z" }),
    trade({ fecha_operativa: "2026-12-03", asset_id: 2, resultado_r: 0, rr_planificado: 1, created_at: "2026-12-03T12:00:00.000Z" }),
    trade({ fecha_operativa: "2026-12-04", asset_id: 1, resultado_r: -1, rr_planificado: 0.5, created_at: "2026-12-04T12:00:00.000Z" }),
  ];

  return calculateTradingAnalytics({
    trades,
    portfolio: portfolio({ interes_compuesto: false }),
    assets: [UK100, XAUUSD],
    now: "2026-12-24T15:00:00.000Z",
    ...overrides,
  });
}

/* -------------------------------------------------------------------------- */
/*  1. Fecha/hora de Bogotá y regla automática de fecha operativa             */
/* -------------------------------------------------------------------------- */

test("Bogotá: usa America/Bogota aunque el servidor esté en UTC (incluye cambio de día)", () => {
  // 2026-12-25T03:30Z = 24 de diciembre, 22:30 en Bogotá (UTC−5).
  const lateNight = getBogotaDateTime("2026-12-25T03:30:00.000Z");
  assert.equal(lateNight.date, "2026-12-24");
  assert.equal(lateNight.time, "22:30:00");
  assert.equal(lateNight.dateTime, "2026-12-24T22:30:00-05:00");
  assert.equal(lateNight.timeZone, "America/Bogota");

  // 04:59Z sigue siendo el día anterior en Bogotá; 05:00Z ya es el nuevo día.
  assert.equal(getBogotaDateTime("2026-12-24T04:59:59.000Z").date, "2026-12-23");
  assert.equal(getBogotaDateTime("2026-12-24T05:00:00.000Z").date, "2026-12-24");
  assert.equal(getBogotaDateTime("2026-12-24T05:00:00.000Z").time, "00:00:00");
});

test("Fecha operativa: mismo día (UK100) vs día siguiente (XAUUSD) y saltos de mes/año/bisiesto", () => {
  const now = "2026-12-25T03:30:00.000Z"; // 24 dic, 22:30 en Bogotá

  assert.deepEqual(getOperationalDate(0, now), {
    timeZone: "America/Bogota",
    bogotaDate: "2026-12-24",
    bogotaTime: "22:30:00",
    bogotaDateTime: "2026-12-24T22:30:00-05:00",
    offsetDays: 0,
    operationalDate: "2026-12-24",
  });
  assert.equal(getOperationalDate(1, now).operationalDate, "2026-12-25");
  assert.equal(getOperationalDateForAsset(UK100, now).operationalDate, "2026-12-24");
  assert.equal(getOperationalDateForAsset(XAUUSD, now).operationalDate, "2026-12-25");

  // Noche vieja en Bogotá → el offset 1 cae en 2027.
  assert.equal(getOperationalDate(1, "2027-01-01T02:00:00.000Z").operationalDate, "2027-01-01");
  // Bisiesto.
  assert.equal(addDaysToIsoDate("2028-02-28", 1), "2028-02-29");
  assert.equal(addDaysToIsoDate("2028-02-28", 2), "2028-03-01");
  assert.equal(addDaysToIsoDate("2026-12-31", 1), "2027-01-01");
  assert.equal(addDaysToIsoDate("2026-03-01", -1), "2026-02-28");
  assert.throws(() => addDaysToIsoDate("2026-02-30", 1), RangeError);
});

/* -------------------------------------------------------------------------- */
/*  2. Base vacía: 0 trades, sin NaN/Infinity ni divisiones por cero          */
/* -------------------------------------------------------------------------- */

test("0 trades: todas las métricas quedan en cero/null, incluidos límites y márgenes", () => {
  const result = calculateTradingAnalytics({
    trades: [],
    portfolio: portfolio({
      interes_compuesto: true,
      max_daily_dd_pct: 5,
      max_total_dd_pct: 10,
      tipo_dd_total: "estatico",
    }),
    assets: [UK100, XAUUSD],
    now: "2026-12-24T15:00:00.000Z",
  });

  assertFiniteDeep(result);
  assert.equal(result.edge.totalOps, 0);
  assert.equal(result.edge.totalR, 0);
  assert.equal(result.edge.winRatePct, null);
  assert.equal(result.edge.payoffReal, null);
  assert.equal(result.edge.breakEvenWinRatePct, null);
  assert.equal(result.edge.expectancyR, null);
  assert.equal(result.edge.profitFactor, null);
  assert.equal(result.edge.kellyPct, null);
  assert.equal(result.edge.maxWinningStreak, 0);
  assert.equal(result.edge.maxLosingStreak, 0);
  assert.equal(result.edge.bestR, null);
  assert.equal(result.edge.worstR, null);
  // El objetivo medio de los activos activos sí existe aunque no haya trades.
  approx(result.edge.averageRRObjetivo, 1.25);
  assert.equal(result.edge.averagePlannedRR, null);

  assert.equal(result.daily.tradingDays, 0);
  assert.deepEqual(result.daily.series, []);
  assert.equal(result.daily.finalEquityUsd, 1000);
  assert.equal(result.daily.finalCumulativeR, 0);
  assert.equal(result.daily.netProfitUsd, 0);
  assert.equal(result.daily.netReturnPct, 0);
  assert.equal(result.daily.averageDailyR, null);
  assert.equal(result.daily.stdDailyR, null);
  assert.equal(result.daily.downsideDeviationR, null);
  assert.equal(result.daily.sharpeAnnualized, null);
  assert.equal(result.daily.sortinoAnnualized, null);
  assert.equal(result.daily.maxDrawdownR, 0);
  assert.equal(result.daily.maxDrawdownUsd, 0);
  assert.equal(result.daily.recoveryFactor, null);
  assert.equal(result.daily.pctDaysInDrawdown, null);
  assert.equal(result.daily.percentile5DailyR, null);
  assert.equal(result.daily.medianDailyR, null);

  assert.equal(result.accountHealth.currentEquityUsd, 1000);
  assert.equal(result.accountHealth.currentCumulativeR, 0);
  assert.equal(result.accountHealth.riskPerRUsd, 10);
  assert.equal(result.accountHealth.countedTrades, 0);
  assert.equal(result.accountHealth.pendingFutureTrades, 0);
  assert.equal(result.accountHealth.daily.drawdownUsd, 0);
  assert.equal(result.accountHealth.daily.drawdownPct, 0);
  assert.equal(result.accountHealth.daily.limitUsd, 50);
  assert.equal(result.accountHealth.daily.limitEquityUsd, 950);
  assert.equal(result.accountHealth.daily.remainingUsd, 50);
  approx(result.accountHealth.daily.remainingR, 5);
  assert.equal(result.accountHealth.daily.breached, false);
  assert.equal(result.accountHealth.total.drawdownUsd, 0);
  assert.equal(result.accountHealth.total.limitUsd, 100);
  assert.equal(result.accountHealth.total.remainingUsd, 100);
  approx(result.accountHealth.total.remainingR, 10);
  assert.equal(result.accountHealth.total.breached, false);

  assert.equal(result.breakdowns.byWeekday.length, 5);
  assert.ok(result.breakdowns.byWeekday.every((bucket) => bucket.days === 0 && bucket.totalR === 0));
  assert.equal(result.breakdowns.weekend.days, 0);
  assert.deepEqual(result.breakdowns.byWeek, []);
  assert.deepEqual(result.breakdowns.byMonth, []);
  assert.equal(result.losingStreaks.buckets.length, 5);
  assert.ok(result.losingStreaks.buckets.every((bucket) => bucket.realCount === 0 && bucket.expectedCount === 0));
  assert.equal(result.losingStreaks.realRuns, 0);
  assert.equal(result.losingStreaks.expectedRuns, 0);
  assert.equal(result.losingStreaks.lossProbability, null);
  assert.equal(result.nextDay.buckets.length, 3);
  assert.ok(result.nextDay.buckets.every((bucket) => bucket.occurrences === 0 && bucket.averageNextDayR === null));
});

test("0 trades con trailing y sin límites: no rompe y no hay Infinity", () => {
  const result = calculateTradingAnalytics({
    trades: [],
    portfolio: portfolio({ tipo_dd_total: "trailing" }),
    assets: [UK100],
    now: "2026-12-24T15:00:00.000Z",
  });

  assertFiniteDeep(result);
  assert.equal(result.accountHealth.total.drawdownType, "trailing");
  assert.equal(result.accountHealth.total.referenceEquityUsd, 1000);
  assert.equal(result.accountHealth.total.limitPct, null);
  assert.equal(result.accountHealth.total.remainingUsd, null);
  assert.equal(result.accountHealth.total.remainingR, null);
  assert.equal(result.accountHealth.daily.limitUsd, null);
  assert.equal(result.accountHealth.daily.remainingR, null);
  assert.equal(result.accountHealth.total.breached, false);
});

/* -------------------------------------------------------------------------- */
/*  3. Edge por operación                                                     */
/* -------------------------------------------------------------------------- */

test("Edge: acierto, payoff, equilibrio, Kelly, expectativa, PF y rachas", () => {
  const { edge } = coreFixture();

  assert.equal(edge.totalOps, 5);
  assert.equal(edge.winningOps, 2);
  assert.equal(edge.losingOps, 2);
  assert.equal(edge.breakEvenOps, 1);
  assert.equal(edge.winRatePct, 40);
  approx(edge.averageWinR, 1.5);
  approx(edge.averageLossR, -0.75);
  approx(edge.payoffReal, 2);
  approx(edge.averageRRObjetivo, 1.25); // (0.5 + 2) / 2
  approx(edge.averagePlannedRR, 1.2); // (0.5 + 2 + 2 + 1 + 0.5) / 5
  approx(edge.payoffVsTargetRR, 0.75);
  approx(edge.breakEvenWinRate, 1 / 3);
  approx(edge.breakEvenWinRatePct, 100 / 3);
  approx(edge.marginOverBreakEvenPct, 40 - 100 / 3);
  approx(edge.expectancyR, 0.3);
  approx(edge.profitFactor, 2);
  approx(edge.kellyFraction, 0.1);
  approx(edge.kellyPct, 10);
  assert.equal(edge.maxWinningStreak, 1);
  assert.equal(edge.maxLosingStreak, 1);
  assert.equal(edge.totalR, 1.5);
  assert.equal(edge.grossProfitR, 3);
  assert.equal(edge.grossLossR, 1.5);
  assert.equal(edge.bestR, 2);
  assert.equal(edge.worstR, -1);
});

test("Rachas: un 0R corta ganadoras y perdedoras; se toman en orden fecha → orden_intradia", () => {
  // Mismos días, activos y resultados; UK100 (orden 1) va antes que XAUUSD (orden 2).
  const trades = [
    trade({ fecha_operativa: "2026-12-01", asset_id: 2, resultado_r: 1, created_at: "2026-12-01T09:00:00.000Z" }),
    trade({ fecha_operativa: "2026-12-01", asset_id: 1, resultado_r: 1, created_at: "2026-12-01T12:00:00.000Z" }),
    trade({ fecha_operativa: "2026-12-02", asset_id: 1, resultado_r: 0 }),
    trade({ fecha_operativa: "2026-12-03", asset_id: 1, resultado_r: -1 }),
    trade({ fecha_operativa: "2026-12-03", asset_id: 2, resultado_r: -1 }),
    trade({ fecha_operativa: "2026-12-04", asset_id: 1, resultado_r: -1 }),
    trade({ fecha_operativa: "2026-12-04", asset_id: 2, resultado_r: 2 }),
  ];

  const result = calculateTradingAnalytics({
    trades,
    portfolio: portfolio(),
    assets: [UK100, XAUUSD],
    now: "2026-12-24T15:00:00.000Z",
  });

  // Orden: +1 (UK100), +1 (XAUUSD), 0, −1, −1, −1, +2.
  assert.equal(result.edge.maxWinningStreak, 2);
  assert.equal(result.edge.maxLosingStreak, 3);
  assert.equal(result.edge.totalR, 1);
  assert.equal(result.daily.series[0].dailyR, 2);
  assert.equal(result.losingStreaks.realMaxLength, 3);
  assert.equal(result.losingStreaks.realRuns, 1);
  assert.equal(result.losingStreaks.buckets.find((bucket) => bucket.key === "3").realCount, 1);
});

/* -------------------------------------------------------------------------- */
/*  4. Curva diaria en R y $ — interés simple vs compuesto                    */
/* -------------------------------------------------------------------------- */

test("Curva de capital sin interés compuesto: cada R vale $10 siempre", () => {
  const { daily, edge, meta } = coreFixture();

  assert.equal(meta.includedTrades, 5);
  assert.equal(daily.tradingDays, 4);
  assert.deepEqual(daily.series.map((point) => point.date), [
    "2026-12-01",
    "2026-12-02",
    "2026-12-03",
    "2026-12-04",
  ]);
  assert.deepEqual(daily.series.map((point) => point.dailyR), [0.5, 2, 0, -1]);
  assert.deepEqual(daily.series.map((point) => point.cumulativeR), [0.5, 2.5, 2.5, 1.5]);
  assert.deepEqual(daily.series.map((point) => point.endEquityUsd), [1005, 1025, 1025, 1015]);
  assert.deepEqual(daily.series.map((point) => point.dailyPnlUsd), [5, 20, 0, -10]);
  assert.deepEqual(daily.series.map((point) => point.riskPerRUsd), [10, 10, 10, 10]);
  assert.deepEqual(daily.series.map((point) => point.drawdownR), [0, 0, 0, 1]);
  assert.deepEqual(daily.series.map((point) => point.drawdownUsd), [0, 0, 0, 10]);
  assert.deepEqual(daily.series.map((point) => point.inDrawdown), [false, false, false, true]);

  approx(daily.series[0].dailyReturnPct, 0.5);
  approx(daily.series[1].dailyReturnPct, (20 / 1005) * 100);

  assert.equal(daily.finalEquityUsd, 1015);
  assert.equal(daily.finalCumulativeR, edge.totalR);
  assert.equal(daily.netProfitUsd, 15);
  approx(daily.netReturnPct, 1.5);
  approx(daily.averageDailyR, 0.375);
  approx(daily.stdDailyR, 1.25); // varianza muestral exacta = 1.5625
  approx(daily.downsideDeviationR, 0.5); // sqrt(1² / 4)
  approx(daily.sharpeAnnualized, 0.3 * Math.sqrt(ANNUALIZATION_DAYS));
  approx(daily.sortinoAnnualized, 0.75 * Math.sqrt(ANNUALIZATION_DAYS));
  assert.equal(daily.maxDrawdownR, 1);
  assert.equal(daily.maxDrawdownUsd, 10);
  approx(daily.recoveryFactor, 1.5);
  approx(daily.recoveryFactorR, 1.5);
  assert.equal(daily.pctDaysInDrawdown, 25);
  approx(daily.percentile5DailyR, -0.85); // interpolación lineal de [-1, 0, .5, 2]
  approx(daily.medianDailyR, 0.25);
  assert.equal(daily.bestDayR, 2);
  assert.equal(daily.worstDayR, -1);
  assert.equal(daily.positiveDays, 2);
  assert.equal(daily.negativeDays, 1);
  assert.equal(daily.flatDays, 1);
});

test("Curva de capital con interés compuesto: el riesgo en $ se recalcula sobre el equity", () => {
  const { daily } = coreFixture({
    portfolio: portfolio({ interes_compuesto: true }),
  });

  // 12/01: 1000 + 1R×10 − 0.5R×10.10 = 1004.95
  // 12/02: 1004.95 + 2R×10.0495 = 1025.049
  // 12/03: 0R → sin cambios
  // 12/04: 1025.049 − 1R×10.25049 = 1014.79851
  assert.deepEqual(daily.series.map((point) => point.startEquityUsd), [1000, 1004.95, 1025.049, 1025.049]);
  assert.deepEqual(daily.series.map((point) => point.endEquityUsd), [1004.95, 1025.049, 1025.049, 1014.79851]);
  assert.deepEqual(daily.series.map((point) => point.dailyR), [0.5, 2, 0, -1]);
  assert.deepEqual(daily.series.map((point) => point.riskPerRUsd), [10, 10.0495, 10.25049, 10.25049]);

  approx(daily.series[0].dailyPnlUsd, 4.95);
  approx(daily.series[1].dailyPnlUsd, 20.099);
  approx(daily.series[3].dailyPnlUsd, -10.25049);
  approx(daily.finalEquityUsd, 1014.79851);
  approx(daily.netProfitUsd, 14.79851);
  approx(daily.maxDrawdownUsd, 10.25049);
  assert.equal(daily.maxDrawdownR, 1);
  approx(daily.recoveryFactor, 14.79851 / 10.25049);
  approx(daily.recoveryFactorR, 1.5);
});

test("Sharpe/Sortino y percentiles con un solo día o sin pérdidas no devuelven Infinity", () => {
  const oneDay = calculateTradingAnalytics({
    trades: [trade({ fecha_operativa: "2026-12-01", resultado_r: 1 })],
    portfolio: portfolio(),
    assets: [UK100],
    now: "2026-12-24T15:00:00.000Z",
  });
  assertFiniteDeep(oneDay);
  assert.equal(oneDay.daily.tradingDays, 1);
  assert.equal(oneDay.daily.stdDailyR, null);
  assert.equal(oneDay.daily.downsideDeviationR, 0);
  assert.equal(oneDay.daily.sharpeAnnualized, null);
  assert.equal(oneDay.daily.sortinoAnnualized, null);
  assert.equal(oneDay.daily.percentile5DailyR, 1);
  assert.equal(oneDay.daily.medianDailyR, 1);
  assert.equal(oneDay.edge.payoffReal, null);
  assert.equal(oneDay.edge.kellyFraction, null);

  const noLosses = calculateTradingAnalytics({
    trades: [
      trade({ fecha_operativa: "2026-12-01", resultado_r: 1 }),
      trade({ fecha_operativa: "2026-12-02", resultado_r: 1 }),
    ],
    portfolio: portfolio(),
    assets: [UK100],
    now: "2026-12-24T15:00:00.000Z",
  });
  assertFiniteDeep(noLosses);
  assert.equal(noLosses.daily.stdDailyR, 0);
  assert.equal(noLosses.daily.downsideDeviationR, 0);
  assert.equal(noLosses.daily.sharpeAnnualized, null);
  assert.equal(noLosses.daily.sortinoAnnualized, null);
  assert.equal(noLosses.edge.profitFactor, null);
  assert.equal(noLosses.edge.payoffReal, null);
  assert.equal(noLosses.edge.kellyFraction, null);
});

/* -------------------------------------------------------------------------- */
/*  5. Salud de cuenta: diario, total estático/trailing y márgenes           */
/* -------------------------------------------------------------------------- */

function healthFixture(portfolioOverrides, tradesOverride) {
  const trades = tradesOverride ?? [
    trade({ fecha_operativa: "2026-12-08", resultado_r: 3 }),
    trade({ fecha_operativa: "2026-12-09", resultado_r: -2 }),
    trade({ fecha_operativa: "2026-12-10", resultado_r: -1.5 }),
    // Fecha operativa futura: existe en el diario, pero aún no cuenta para salud.
    trade({ fecha_operativa: "2026-12-11", resultado_r: 1 }),
  ];

  return calculateTradingAnalytics({
    trades,
    portfolio: portfolio(portfolioOverrides),
    assets: [UK100],
    // 10:00 del 10 de diciembre en Bogotá.
    now: "2026-12-10T15:00:00.000Z",
  });
}

test("Salud estática: DD diario/total actual y margen exacto en $ y R; ignora fechas futuras", () => {
  const result = healthFixture({
    max_daily_dd_pct: 2,
    max_total_dd_pct: 5,
    tipo_dd_total: "estatico",
  });
  const { daily, total, ...health } = result.accountHealth;

  assert.equal(health.asOfDate, "2026-12-10");
  assert.equal(health.countedTrades, 3);
  assert.equal(health.pendingFutureTrades, 1);
  assert.equal(health.currentEquityUsd, 995);
  assert.equal(health.currentCumulativeR, -0.5);
  assert.equal(health.riskPerRUsd, 10);

  assert.equal(daily.startEquityUsd, 1010);
  assert.equal(daily.currentEquityUsd, 995);
  assert.equal(daily.pnlTodayR, -1.5);
  assert.equal(daily.pnlTodayUsd, -15);
  assert.equal(daily.tradesToday, 1);
  assert.equal(daily.drawdownUsd, 15);
  approx(daily.drawdownPct, (15 / 1010) * 100);
  assert.equal(daily.maxDrawdownUsd, 15);
  approx(daily.maxDrawdownPct, (15 / 1010) * 100);
  assert.equal(daily.limitPct, 2);
  assert.equal(daily.limitUsd, 20.2);
  assert.equal(daily.limitEquityUsd, 989.8);
  approx(daily.remainingUsd, 5.2);
  approx(daily.remainingR, 0.52);
  assert.equal(daily.breached, false);

  assert.equal(total.drawdownType, "estatico");
  assert.equal(total.referenceEquityUsd, 1000);
  assert.equal(total.peakEquityUsd, 1030);
  assert.equal(total.currentEquityUsd, 995);
  assert.equal(total.currentCumulativeR, -0.5);
  assert.equal(total.drawdownUsd, 5);
  approx(total.drawdownPct, 0.5);
  assert.equal(total.limitPct, 5);
  assert.equal(total.limitUsd, 50);
  assert.equal(total.limitEquityUsd, 950);
  assert.equal(total.remainingUsd, 45);
  assert.equal(total.remainingR, 4.5);
  assert.equal(total.breached, false);

  // El rendimiento global sí incluye la operación futura; la salud no.
  assert.equal(result.edge.totalOps, 4);
  assert.equal(result.daily.finalEquityUsd, 1005);
  assert.equal(result.daily.series.at(-1).date, "2026-12-11");
  assertFiniteDeep(result);
});

test("Salud trailing: el límite total sigue al máximo equity histórico", () => {
  const result = healthFixture({
    max_daily_dd_pct: 2,
    max_total_dd_pct: 5,
    tipo_dd_total: "trailing",
  });
  const total = result.accountHealth.total;

  // Peak = 1030 (tras el +3R del 8 dic). Caída actual = 1030 − 995 = 35.
  assert.equal(total.drawdownType, "trailing");
  assert.equal(total.referenceEquityUsd, 1030);
  assert.equal(total.peakEquityUsd, 1030);
  assert.equal(total.drawdownUsd, 35);
  approx(total.drawdownPct, (35 / 1030) * 100);
  assert.equal(total.limitPct, 5);
  assert.equal(total.limitUsd, 51.5);
  assert.equal(total.limitEquityUsd, 978.5);
  assert.equal(total.remainingUsd, 16.5);
  assert.equal(total.remainingR, 1.65);
  assert.equal(total.breached, false);
});

test("Drawdown diario: usa el mínimo intradía de hoy para marcar breached, y el margen parte del equity actual", () => {
  const trades = [
    trade({ fecha_operativa: "2026-12-08", resultado_r: 3 }),
    trade({ fecha_operativa: "2026-12-09", resultado_r: -2 }),
    trade({ fecha_operativa: "2026-12-10", resultado_r: -2, created_at: "2026-12-10T13:00:00.000Z" }),
    trade({ fecha_operativa: "2026-12-10", resultado_r: 1.5, created_at: "2026-12-10T14:00:00.000Z" }),
  ];
  const result = calculateTradingAnalytics({
    trades,
    portfolio: portfolio({ max_daily_dd_pct: 1.5, interes_compuesto: false }),
    assets: [UK100],
    now: "2026-12-10T15:00:00.000Z",
  });
  const daily = result.accountHealth.daily;

  // Inicio de hoy = 1010; tras −2R baja a 990 (mínimo) y luego +1.5R lo deja en 1005.
  assert.equal(daily.startEquityUsd, 1010);
  assert.equal(daily.currentEquityUsd, 1005);
  assert.equal(daily.drawdownUsd, 5);
  approx(daily.drawdownPct, (5 / 1010) * 100);
  assert.equal(daily.maxDrawdownUsd, 20);
  approx(daily.maxDrawdownPct, (20 / 1010) * 100);
  approx(daily.limitUsd, 15.15);
  approx(daily.limitEquityUsd, 994.85);
  approx(daily.remainingUsd, 10.15);
  approx(daily.remainingR, 1.015);
  assert.equal(daily.breached, true, "El mínimo de hoy perforó el límite aunque luego se recuperara");
  assert.equal(result.accountHealth.total.breached, false);
});

test("Salud: trailing con límite 3% queda perforado y el margen restante se limita a 0", () => {
  const result = healthFixture({
    max_daily_dd_pct: 2,
    max_total_dd_pct: 3,
    tipo_dd_total: "trailing",
  });
  const total = result.accountHealth.total;

  // threshold = 1030 × 0.97 = 999.1 > equity actual 995.
  approx(total.limitUsd, 30.9);
  approx(total.limitEquityUsd, 999.1);
  assert.equal(total.remainingUsd, 0);
  assert.equal(total.remainingR, 0);
  assert.equal(total.breached, true);
});

test("Salud con interés compuesto: equity actual, 1R en $ y márgenes se recalculan", () => {
  const result = healthFixture({
    interes_compuesto: true,
    max_daily_dd_pct: 2,
    max_total_dd_pct: 5,
  });
  const health = result.accountHealth;

  // Riesgo 1% del equity: 1000 → 1030 → 1009.4 → 994.259.
  approx(health.currentEquityUsd, 994.259);
  approx(health.riskPerRUsd, 9.94259);
  approx(health.daily.startEquityUsd, 1009.4);
  approx(health.daily.drawdownUsd, 15.141);
  approx(health.daily.limitUsd, 1009.4 * 0.02);
  approx(health.daily.remainingUsd, 994.259 - (1009.4 - 1009.4 * 0.02));
  approx(
    health.daily.remainingR,
    (994.259 - (1009.4 - 1009.4 * 0.02)) / 9.94259,
  );

  assert.equal(health.total.referenceEquityUsd, 1000);
  approx(health.total.drawdownUsd, 5.741);
  approx(health.total.drawdownPct, 0.5741);
  approx(health.total.remainingUsd, 44.259);
  approx(health.total.remainingR, 44.259 / 9.94259);
  assert.equal(health.total.breached, false);
});

/* -------------------------------------------------------------------------- */
/*  6. Activos activos, desgloses, rachas teóricas y día siguiente           */
/* -------------------------------------------------------------------------- */

test("Solo entran los activos activos en la simulación; se informan las exclusiones", () => {
  const inactiveAsset = {
    id: 3,
    simbolo: "PAUSADO",
    rr_objetivo: 9,
    desplazamiento_dia: 0,
    orden_intradia: 3,
    activo_en_simulacion: false,
  };
  const activeC = {
    id: 4,
    simbolo: "HK50",
    rr_objetivo: 1.5,
    desplazamiento_dia: 1,
    orden_intradia: 4,
  };

  const trades = [
    trade({ fecha_operativa: "2026-12-01", asset_id: 1, resultado_r: 1 }),
    trade({ fecha_operativa: "2026-12-01", asset_id: 3, resultado_r: 5 }),
    trade({ fecha_operativa: "2026-12-02", asset_id: 4, resultado_r: -1 }),
    trade({ fecha_operativa: "2026-02-30", asset_id: 1, resultado_r: 2 }), // fecha inválida
  ];

  const result = calculateTradingAnalytics({
    trades,
    portfolio: portfolio(),
    assets: [UK100, inactiveAsset, activeC],
    now: "2026-12-24T15:00:00.000Z",
  });

  assert.equal(result.meta.totalInputTrades, 4);
  assert.equal(result.meta.includedTrades, 2);
  assert.equal(result.meta.excludedInactiveAssetTrades, 1);
  assert.equal(result.meta.excludedInvalidTrades, 1);
  assert.equal(result.edge.totalOps, 2);
  assert.equal(result.edge.totalR, 0);
  approx(result.edge.averageRRObjetivo, 1); // (0.5 + 1.5) / 2, sin el pausado
  assert.deepEqual(result.meta.activeAssets.map((asset) => asset.id), [1, 4]);
  assert.deepEqual(result.meta.operationalDates.map((row) => row.simbolo), ["UK100", "HK50"]);
  assertFiniteDeep(result);
});

test("simulationAssetsFromLinks filtra los vínculos inactivos y conserva los datos del activo", () => {
  const fromLinks = simulationAssetsFromLinks([
    { activo_en_simulacion: true, asset: UK100 },
    { activo_en_simulacion: false, asset: XAUUSD },
  ]);
  assert.equal(fromLinks.length, 1);
  assert.equal(fromLinks[0].id, 1);
  assert.equal(fromLinks[0].activo_en_simulacion, true);
});

test("Desgloses por día de la semana (lun–vie), semana lun–dom y mes; todo reconcilia", () => {
  const result = coreFixture();
  const { byWeekday, weekend, byWeek, byMonth } = result.breakdowns;

  assert.deepEqual(byWeekday.map((bucket) => bucket.label), ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes"]);
  assert.deepEqual(byWeekday.map((bucket) => bucket.days), [0, 1, 1, 1, 1]);
  assert.deepEqual(byWeekday.map((bucket) => bucket.trades), [0, 2, 1, 1, 1]);
  assert.deepEqual(byWeekday.map((bucket) => bucket.totalR), [0, 0.5, 2, 0, -1]);

  const [monday, tuesday, wednesday, thursday, friday] = byWeekday;
  assert.equal(monday.expectancyR, null);
  assert.equal(monday.winRatePct, null);
  assert.equal(monday.bestDayR, null);
  assert.equal(tuesday.days, 1);
  assert.equal(tuesday.trades, 2);
  assert.equal(tuesday.wins, 1);
  assert.equal(tuesday.losses, 1);
  assert.equal(tuesday.winRatePct, 50);
  approx(tuesday.expectancyR, 0.25);
  approx(tuesday.averageDailyR, 0.5);
  assert.equal(tuesday.profitFactor, 2);
  assert.equal(tuesday.positiveDays, 1);
  assert.equal(tuesday.bestDayR, 0.5);
  assert.equal(wednesday.positiveDays, 1);
  assert.equal(thursday.flatDays, 1);
  approx(thursday.averageDailyR, 0);
  assert.equal(thursday.bestDayR, 0);
  assert.equal(friday.negativeDays, 1);
  assert.equal(friday.bestDayR, -1);

  assert.equal(weekend.days, 0);
  assert.equal(weekend.trades, 0);
  assert.equal(weekend.totalR, 0);

  assert.equal(byWeek.length, 1);
  assert.equal(byWeek[0].weekStart, "2026-11-30");
  assert.equal(byWeek[0].weekEnd, "2026-12-06");
  assert.equal(byWeek[0].days, 4);
  assert.equal(byWeek[0].trades, 5);
  assert.equal(byWeek[0].totalR, 1.5);
  approx(byWeek[0].averageDailyR, 0.375);
  approx(byWeek[0].expectancyR, 0.3);
  assert.equal(byWeek[0].winRatePct, 40);
  assert.equal(byWeek[0].profitFactor, 2);
  assert.equal(byWeek[0].positiveDays, 2);
  assert.equal(byWeek[0].negativeDays, 1);
  assert.equal(byWeek[0].flatDays, 1);
  assert.equal(byWeek[0].bestDayR, 2);
  assert.equal(byWeek[0].worstDayR, -1);

  assert.equal(byMonth.length, 1);
  assert.equal(byMonth[0].key, "2026-12");
  assert.equal(byMonth[0].month, "2026-12");
  assert.equal(byMonth[0].label, "Diciembre 2026");
  assert.equal(byMonth[0].days, 4);
  assert.equal(byMonth[0].totalR, 1.5);

  const sum = (buckets) => buckets.reduce((total, bucket) => total + bucket.totalR, 0);
  approx(sum(byWeekday) + weekend.totalR, result.edge.totalR);
  approx(sum(byWeek), result.edge.totalR);
  approx(sum(byMonth), result.edge.totalR);
});

test("Semanas y meses se rellenan sin huecos; el fin de semana queda fuera de lun–vie", () => {
  const result = calculateTradingAnalytics({
    trades: [
      trade({ fecha_operativa: "2026-01-02", resultado_r: 1 }), // viernes
      trade({ fecha_operativa: "2026-01-10", resultado_r: 2 }), // sábado
      trade({ fecha_operativa: "2026-03-03", resultado_r: -1 }), // martes
    ],
    portfolio: portfolio(),
    assets: [UK100],
    now: "2026-03-10T15:00:00.000Z",
  });

  const { byWeek, byMonth, byWeekday, weekend } = result.breakdowns;

  assert.equal(byWeek.length, 10);
  assert.equal(byWeek[0].weekStart, "2025-12-29");
  assert.equal(byWeek.at(-1).weekStart, "2026-03-02");
  assert.equal(byWeek[0].totalR, 1);
  assert.equal(byWeek[1].totalR, 2);
  assert.equal(byWeek[2].weekStart, "2026-01-12");
  assert.equal(byWeek[2].days, 0);
  assert.equal(byWeek[2].trades, 0);
  assert.equal(byWeek[2].averageDailyR, null);
  assert.equal(byWeek.at(-1).totalR, -1);

  assert.deepEqual(byMonth.map((bucket) => bucket.key), ["2026-01", "2026-02", "2026-03"]);
  assert.deepEqual(byMonth.map((bucket) => bucket.totalR), [3, 0, -1]);
  assert.equal(byMonth[1].days, 0);
  assert.equal(byMonth[1].label, "Febrero 2026");

  // Viernes +1, sábado +2 (finde), martes −1. Lunes a viernes no incluyen el sábado.
  assert.equal(byWeekday.find((bucket) => bucket.key === "friday").totalR, 1);
  assert.equal(byWeekday.find((bucket) => bucket.key === "tuesday").totalR, -1);
  assert.equal(weekend.days, 1);
  assert.equal(weekend.trades, 1);
  assert.equal(weekend.totalR, 2);
  assert.equal(weekend.positiveDays, 1);
});

test("Rachas perdedoras: distribución real agrupada vs. esperada Bernoulli", () => {
  const result = coreFixture();
  const streaks = result.losingStreaks;

  // Secuencia: +1, −.5, +2, 0, −1 → dos rachas reales de longitud 1.
  assert.equal(streaks.totalOps, 5);
  assert.equal(streaks.lossProbability, 0.4);
  assert.equal(streaks.realRuns, 2);
  assert.equal(streaks.realMaxLength, 1);

  const byKey = Object.fromEntries(streaks.buckets.map((bucket) => [bucket.key, bucket]));
  assert.deepEqual(streaks.buckets.map((bucket) => bucket.key), ["1", "2", "3", "4", "5+"]);
  assert.equal(byKey["1"].realCount, 2);
  assert.equal(byKey["2"].realCount, 0);
  assert.equal(byKey["5+"].realCount, 0);
  assert.equal(byKey["5+"].maxLength, null);

  // N=5, q=.4, p=.6. E[N_k] = q^k (2p + max(N−k−1,0) p²); para k=N: q^N.
  approx(byKey["1"].expectedCount, 0.912);
  approx(byKey["2"].expectedCount, 0.3072);
  approx(byKey["3"].expectedCount, 0.09984);
  approx(byKey["4"].expectedCount, 0.03072);
  approx(byKey["5+"].expectedCount, 0.01024);
  approx(streaks.expectedRuns, 1.36);
  // Propiedad: E[nº de rachas] = q + (N−1)·q·(1−q).
  approx(streaks.expectedRuns, 0.4 + 4 * 0.4 * 0.6);
});

test("Rachas perdedoras: un 0R corta la racha real; el modelo usa pérdidas / total", () => {
  const result = calculateTradingAnalytics({
    trades: [
      trade({ fecha_operativa: "2026-12-01", resultado_r: -1 }),
      trade({ fecha_operativa: "2026-12-01", resultado_r: 0 }),
      trade({ fecha_operativa: "2026-12-02", resultado_r: -1 }),
      trade({ fecha_operativa: "2026-12-02", resultado_r: -1 }),
      trade({ fecha_operativa: "2026-12-03", resultado_r: -1 }),
    ],
    portfolio: portfolio(),
    assets: [UK100],
    now: "2026-12-24T15:00:00.000Z",
  });

  assert.equal(result.losingStreaks.realRuns, 2);
  assert.equal(result.losingStreaks.realMaxLength, 3);
  assert.equal(result.losingStreaks.lossProbability, 0.8);
  const byKey = Object.fromEntries(result.losingStreaks.buckets.map((bucket) => [bucket.key, bucket]));
  assert.equal(byKey["1"].realCount, 1);
  assert.equal(byKey["3"].realCount, 1);
  approx(result.losingStreaks.expectedRuns, 0.8 + 4 * 0.8 * 0.2);
});

test("Análisis día siguiente: media y % positivos tras día ganador, perdedor o 0R", () => {
  const { nextDay } = coreFixture();
  const byState = Object.fromEntries(nextDay.buckets.map((bucket) => [bucket.state, bucket]));

  // Serie diaria: [0.5, 2, 0, −1]. Transiciones: .5→2 (win), 2→0 (win), 0→−1 (zero).
  assert.deepEqual(nextDay.buckets.map((bucket) => bucket.state), ["afterWin", "afterLoss", "afterZero"]);
  assert.equal(byState.afterWin.occurrences, 2);
  approx(byState.afterWin.averageNextDayR, 1);
  assert.equal(byState.afterWin.positiveNextDays, 1);
  assert.equal(byState.afterWin.positivePct, 50);

  assert.equal(byState.afterLoss.occurrences, 0);
  assert.equal(byState.afterLoss.averageNextDayR, null);
  assert.equal(byState.afterLoss.positivePct, null);

  assert.equal(byState.afterZero.occurrences, 1);
  assert.equal(byState.afterZero.averageNextDayR, -1);
  assert.equal(byState.afterZero.positiveNextDays, 0);
  assert.equal(byState.afterZero.positivePct, 0);

  assert.equal(byState.afterWin.label, "Tras día ganador");
});

test("Análisis día siguiente con un único día: sin transiciones, todos los valores son null/0", () => {
  const result = calculateTradingAnalytics({
    trades: [trade({ fecha_operativa: "2026-12-01", resultado_r: 1 })],
    portfolio: portfolio(),
    assets: [UK100],
    now: "2026-12-24T15:00:00.000Z",
  });

  assert.equal(result.nextDay.buckets.length, 3);
  for (const bucket of result.nextDay.buckets) {
    assert.equal(bucket.occurrences, 0);
    assert.equal(bucket.positiveNextDays, 0);
    assert.equal(bucket.averageNextDayR, null);
    assert.equal(bucket.positivePct, null);
  }
});

test("Todas las salidas numéricas son finitas en varios escenarios (incluido equity negativo)", () => {
  const scenarios = [
    coreFixture({ portfolio: portfolio({ interes_compuesto: true }) }),
    healthFixture({ max_daily_dd_pct: 2, max_total_dd_pct: 5, tipo_dd_total: "trailing" }),
    calculateTradingAnalytics({
      trades: [
        trade({ fecha_operativa: "2026-12-01", resultado_r: -100 }),
        trade({ fecha_operativa: "2026-12-02", resultado_r: 0.5 }),
      ],
      portfolio: portfolio({ interes_compuesto: true, riesgo_por_operacion: 0.02, max_daily_dd_pct: 1, max_total_dd_pct: 1 }),
      assets: [UK100],
      now: "2026-12-24T15:00:00.000Z",
    }),
    calculateTradingAnalytics({
      trades: [],
      portfolio: portfolio({ capital_base: 0, riesgo_por_operacion: 0 }),
      assets: [],
      now: "2026-12-24T15:00:00.000Z",
    }),
  ];

  scenarios.forEach((scenario, index) => assertFiniteDeep(scenario, `scenario[${index}]`));
});
