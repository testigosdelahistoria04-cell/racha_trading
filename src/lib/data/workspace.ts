import { cache } from "react";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type {
  Asset,
  DrawdownType,
  Portfolio,
  PortfolioAssetLink,
  Trade,
  TradeAsset,
} from "@/types/trading";

export type WorkspaceErrorKind =
  | "not_configured"
  | "schema_missing"
  | "permission"
  | "network"
  | "unknown";

export type WorkspaceError = {
  kind: WorkspaceErrorKind;
  message: string;
};

export type QueryResult<T> = {
  data: T | null;
  error: WorkspaceError | null;
};

type PostgrestErrorLike = {
  code?: string | null;
  message?: string | null;
  details?: string | null;
  hint?: string | null;
};

const PORTFOLIO_COLUMNS =
  "id, nombre, capital_base, riesgo_por_operacion, interes_compuesto, moneda, max_daily_dd_pct, max_total_dd_pct, tipo_dd_total, created_at";

const ASSET_COLUMNS = "id, simbolo, rr_objetivo, desplazamiento_dia, orden_intradia";

const TRADE_WITH_ASSET_COLUMNS =
  "id, portfolio_id, asset_id, fecha_operativa, resultado_r, rr_planificado, etiqueta_ejecucion, notas, created_at, asset:assets(id, simbolo, orden_intradia)";

/** Columnas mínimas que consume el motor estadístico (sin notas ni etiquetas). */
const ANALYTICS_TRADE_COLUMNS =
  "id, portfolio_id, asset_id, fecha_operativa, resultado_r, rr_planificado, created_at";

export type AnalyticsTradeRecord = Pick<
  Trade,
  | "id"
  | "portfolio_id"
  | "asset_id"
  | "fecha_operativa"
  | "resultado_r"
  | "rr_planificado"
  | "created_at"
>;

function toNumber(value: unknown, fallback = 0): number {
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function mapDatabaseError(error: PostgrestErrorLike, context: string): WorkspaceError {
  const code = error.code ?? "";
  const message = error.message ?? "";
  const normalized = message.toLowerCase();

  if (
    code === "42P01" ||
    code === "42703" ||
    code === "PGRST204" ||
    code === "PGRST205" ||
    normalized.includes("schema cache") ||
    normalized.includes("does not exist")
  ) {
    return {
      kind: "schema_missing",
      message:
        "Las tablas del diario aún no están disponibles. Ejecuta schema_supabase.sql en el SQL Editor de Supabase y recarga esta página.",
    };
  }

  if (
    code === "42501" ||
    code === "PGRST301" ||
    code === "PGRST302" ||
    normalized.includes("row-level security") ||
    normalized.includes("permission denied")
  ) {
    return {
      kind: "permission",
      message:
        "Tu sesión no tiene permiso para leer estos datos. Vuelve a iniciar sesión; si persiste, revisa las políticas RLS.",
    };
  }

  // El detalle queda en los logs del servidor, no en la interfaz.
  console.error(`[racha] Error de Supabase en ${context}: ${code || "sin código"} · ${message}`);

  return {
    kind: "unknown",
    message: "No pudimos cargar tu información en este momento. Inténtalo de nuevo en unos segundos.",
  };
}

function mapThrownError(context: string, error: unknown): WorkspaceError {
  console.error(`[racha] Error inesperado en ${context}:`, error);

  return {
    kind: "network",
    message:
      "No pudimos conectar con tu espacio de trabajo. Revisa la conexión e inténtalo de nuevo.",
  };
}

function notConfigured<T>(): QueryResult<T> {
  return {
    data: null,
    error: {
      kind: "not_configured",
      message:
        "Supabase aún no está conectado. Copia .env.example a .env.local, añade tus claves y reinicia la app.",
    },
  };
}

function normalizeDrawdownType(value: unknown): DrawdownType {
  return value === "trailing" ? "trailing" : "estatico";
}

function normalizePortfolio(row: Portfolio): Portfolio {
  return {
    ...row,
    capital_base: toNumber(row.capital_base),
    riesgo_por_operacion: toNumber(row.riesgo_por_operacion),
    max_daily_dd_pct:
      row.max_daily_dd_pct === null || row.max_daily_dd_pct === undefined
        ? null
        : toNumber(row.max_daily_dd_pct),
    max_total_dd_pct:
      row.max_total_dd_pct === null || row.max_total_dd_pct === undefined
        ? null
        : toNumber(row.max_total_dd_pct),
    tipo_dd_total: normalizeDrawdownType(row.tipo_dd_total),
  };
}

function normalizeAsset(row: Asset): Asset {
  return {
    id: toNumber(row.id),
    simbolo: String(row.simbolo ?? ""),
    rr_objetivo: toNumber(row.rr_objetivo),
    desplazamiento_dia: toNumber(row.desplazamiento_dia) === 1 ? 1 : 0,
    orden_intradia: toNumber(row.orden_intradia),
  };
}

/**
 * Cuentas del usuario autenticado (RLS filtra por auth.uid()).
 * `cache` deduplica la misma lectura entre layout y página en una petición.
 */
export const getPortfolios = cache(async (): Promise<QueryResult<Portfolio[]>> => {
  try {
    const supabase = await createSupabaseServerClient();
    if (!supabase) return notConfigured();

    const { data, error } = await supabase
      .from("portfolios")
      .select(PORTFOLIO_COLUMNS)
      .order("created_at", { ascending: true })
      .returns<Portfolio[]>();

    if (error) return { data: null, error: mapDatabaseError(error, "portfolios") };

    return { data: (data ?? []).map(normalizePortfolio), error: null };
  } catch (error) {
    return { data: null, error: mapThrownError("portfolios", error) };
  }
});

/** Catálogo global y compartido de activos (lectura para authenticated; escritura vía RLS). */
export const getAssets = cache(async (): Promise<QueryResult<Asset[]>> => {
  try {
    const supabase = await createSupabaseServerClient();
    if (!supabase) return notConfigured();

    const { data, error } = await supabase
      .from("assets")
      .select(ASSET_COLUMNS)
      .order("orden_intradia", { ascending: true })
      .order("simbolo", { ascending: true })
      .returns<Asset[]>();

    if (error) return { data: null, error: mapDatabaseError(error, "assets") };

    return { data: (data ?? []).map(normalizeAsset), error: null };
  } catch (error) {
    return { data: null, error: mapThrownError("assets", error) };
  }
});

/** Vínculos cuenta ↔ activo de todas las cuentas visibles para el usuario. */
export const getPortfolioAssetLinks = cache(async (): Promise<
  QueryResult<PortfolioAssetLink[]>
> => {
  try {
    const supabase = await createSupabaseServerClient();
    if (!supabase) return notConfigured();

    const { data, error } = await supabase
      .from("portfolio_assets")
      .select(
        `id, portfolio_id, asset_id, activo_en_simulacion, asset:assets(${ASSET_COLUMNS})`,
      )
      .order("id", { ascending: true })
      .returns<PortfolioAssetLink[]>();

    if (error) return { data: null, error: mapDatabaseError(error, "portfolio_assets") };

    const links = (data ?? [])
      .filter((link) => Boolean(link.asset))
      .map((link) => ({
        ...link,
        id: toNumber(link.id),
        asset_id: toNumber(link.asset_id),
        asset: normalizeAsset(link.asset),
      }));

    return { data: links, error: null };
  } catch (error) {
    return { data: null, error: mapThrownError("portfolio_assets", error) };
  }
});

/** Operaciones del diario para una cuenta, en orden cronológico ascendente. */
export const getTradesForPortfolio = cache(async (
  portfolioId: string,
): Promise<QueryResult<Trade[]>> => {
  try {
    const supabase = await createSupabaseServerClient();
    if (!supabase) return notConfigured();

    const { data, error } = await supabase
      .from("trades")
      .select(TRADE_WITH_ASSET_COLUMNS)
      .eq("portfolio_id", portfolioId)
      .order("fecha_operativa", { ascending: true })
      .order("created_at", { ascending: true })
      .returns<Trade[]>();

    if (error) return { data: null, error: mapDatabaseError(error, "trades") };

    const trades = (data ?? []).map((trade) => {
      const asset = trade.asset as TradeAsset | null;
      return {
        ...trade,
        // La Fase 3 aún no usa capturas: no pedimos la columna para aligerar la respuesta.
        imagen_url: null,
        resultado_r: toNumber(trade.resultado_r),
        rr_planificado: toNumber(trade.rr_planificado),
        asset: asset
          ? {
              id: toNumber(asset.id),
              simbolo: String(asset.simbolo ?? ""),
              orden_intradia: toNumber(asset.orden_intradia),
            }
          : null,
      };
    });

    return { data: trades, error: null };
  } catch (error) {
    return { data: null, error: mapThrownError("trades", error) };
  }
});

/**
 * Lectura ligera para `/analitica`: el motor solo necesita estos siete campos.
 * Evita traer notas, etiquetas y la relación embebida de activos que esa
 * página no muestra.
 */
export const getAnalyticsTradesForPortfolio = cache(async (
  portfolioId: string,
): Promise<QueryResult<AnalyticsTradeRecord[]>> => {
  try {
    const supabase = await createSupabaseServerClient();
    if (!supabase) return notConfigured();

    const { data, error } = await supabase
      .from("trades")
      .select(ANALYTICS_TRADE_COLUMNS)
      .eq("portfolio_id", portfolioId)
      .order("fecha_operativa", { ascending: true })
      .order("created_at", { ascending: true })
      .returns<AnalyticsTradeRecord[]>();

    if (error) return { data: null, error: mapDatabaseError(error, "trades") };

    return {
      data: (data ?? []).map((trade) => ({
        ...trade,
        resultado_r: toNumber(trade.resultado_r),
        rr_planificado: toNumber(trade.rr_planificado),
      })),
      error: null,
    };
  } catch (error) {
    return { data: null, error: mapThrownError("trades", error) };
  }
});

/** Primer error disponible de varias consultas. */
export function firstError(...results: QueryResult<unknown>[]): WorkspaceError | null {
  return results.find((result) => result.error)?.error ?? null;
}
