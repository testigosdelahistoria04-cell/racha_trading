/** Utilidades de formato deterministas (mismo resultado en servidor y cliente). */

const LOCALE = "es-CO";
const MINUS = "\u2212";

export function cn(...classes: Array<string | false | null | undefined>): string {
  return classes.filter(Boolean).join(" ");
}

export function formatCurrency(amount: number, currency = "USD"): string {
  const value = Number.isFinite(amount) ? amount : 0;

  try {
    return new Intl.NumberFormat(LOCALE, {
      style: "currency",
      currency: currency || "USD",
      currencyDisplay: "narrowSymbol",
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(value);
  } catch {
    return `${formatNumber(value, 2)} ${currency}`;
  }
}

export function formatNumber(value: number, decimals = 2): string {
  const safe = Number.isFinite(value) ? value : 0;

  return new Intl.NumberFormat(LOCALE, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(safe);
}

/** Porcentaje legible. Si `fraction` es true, 0.01 se muestra como «1 %». */
export function formatPercent(
  value: number,
  options: { fraction?: boolean; decimals?: number } = {},
): string {
  const safe = Number.isFinite(value) ? value : 0;
  const input = options.fraction ? safe : safe / 100;
  const decimals = options.decimals ?? 2;

  return new Intl.NumberFormat(LOCALE, {
    style: "percent",
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(input);
}

/** Resultado en múltiplos de R, con signo explícito. */
export function formatR(value: number, decimals = 2): string {
  const safe = Number.isFinite(value) ? value : 0;
  const absolute = formatNumber(Math.abs(safe), decimals);

  if (Math.abs(safe) < 0.5 * 10 ** -decimals) return `${formatNumber(0, decimals)} R`;
  return `${safe > 0 ? "+" : MINUS}${absolute} R`;
}

/** Relación 1:R legible, p. ej. 0.5 → «1:0,5». */
export function formatRR(rr: number): string {
  const safe = Number.isFinite(rr) ? rr : 0;
  const formatted = new Intl.NumberFormat(LOCALE, {
    minimumFractionDigits: 0,
    maximumFractionDigits: 3,
  }).format(safe);
  return `1:${formatted}`;
}

/** Convierte una fecha YYYY-MM-DD en una fecha local (mediodía) sin saltos de zona. */
export function parseDateOnly(value: string): Date {
  const [year, month, day] = value.slice(0, 10).split("-").map(Number);
  return new Date(year || 1970, (month || 1) - 1, day || 1, 12, 0, 0, 0);
}

export function formatDateShort(value: string): string {
  return new Intl.DateTimeFormat(LOCALE, {
    day: "2-digit",
    month: "short",
  })
    .format(parseDateOnly(value))
    .replace(".", "");
}

export function formatDateLong(value: string): string {
  return new Intl.DateTimeFormat(LOCALE, {
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(parseDateOnly(value));
}

/** Primera letra del correo para el avatar. */
export function initialFromEmail(email: string | null | undefined): string {
  const clean = (email ?? "").trim();
  return clean ? clean.charAt(0).toUpperCase() : "R";
}
