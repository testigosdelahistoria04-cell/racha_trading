"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type { WorkspaceError } from "@/lib/data/workspace";
import {
  ACTIVE_PORTFOLIO_COOKIE,
  chooseActivePortfolio,
  readClientCookie,
  writeClientActivePortfolioCookie,
} from "@/lib/portfolio/active";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import type {
  Asset,
  DrawdownType,
  Portfolio,
  PortfolioAssetLink,
  Trade,
  TradeAsset,
} from "@/types/trading";

/* ========================================================================== */
/*  Tipos públicos                                                            */
/* ========================================================================== */

export type WorkspaceStatus = "loading" | "ready" | "error" | "unauthenticated";

export type TradeWriteInput = {
  portfolio_id: string;
  asset_id: number;
  fecha_operativa: string;
  resultado_r: number;
  rr_planificado: number;
  etiqueta_ejecucion: string | null;
  notas: string | null;
};

export type TradeUpdateInput = Omit<TradeWriteInput, "portfolio_id">;

export type PortfolioWriteInput = Pick<
  Portfolio,
  | "nombre"
  | "capital_base"
  | "riesgo_por_operacion"
  | "interes_compuesto"
  | "moneda"
  | "max_daily_dd_pct"
  | "max_total_dd_pct"
  | "tipo_dd_total"
>;

export type AssetWriteInput = Pick<
  Asset,
  "simbolo" | "rr_objetivo" | "desplazamiento_dia" | "orden_intradia"
>;

export type MutationField = "nombre" | "simbolo";
export type MutationFailure = { message: string; field?: MutationField };
export type MutationResult = { error: MutationFailure | null };

type WorkspaceData = {
  portfolios: Portfolio[];
  assets: Asset[];
  links: PortfolioAssetLink[];
  trades: Trade[];
};

type WorkspaceState = WorkspaceData & {
  status: WorkspaceStatus;
  error: WorkspaceError | null;
  userEmail: string;
  activePortfolioId: string | null;
};

type WorkspaceContextValue = WorkspaceState & {
  activePortfolio: Portfolio | null;
  refreshWorkspace: () => Promise<void>;
  setActivePortfolio: (portfolioId: string) => void;
  createTrade: (input: TradeWriteInput) => Promise<MutationResult>;
  updateTrade: (tradeId: string, input: TradeUpdateInput) => Promise<MutationResult>;
  deleteTrade: (tradeId: string) => Promise<MutationResult>;
  createPortfolio: (input: PortfolioWriteInput, assetIds: number[]) => Promise<MutationResult>;
  updatePortfolio: (
    portfolioId: string,
    input: PortfolioWriteInput,
    assetIds: number[],
  ) => Promise<MutationResult>;
  deletePortfolio: (portfolioId: string) => Promise<MutationResult>;
  createAsset: (input: AssetWriteInput) => Promise<MutationResult>;
  updateAsset: (assetId: number, input: AssetWriteInput) => Promise<MutationResult>;
  setSimulation: (linkId: number, active: boolean) => Promise<MutationResult>;
};

/* ========================================================================== */
/*  Columnas y normalización                                                  */
/* ========================================================================== */

const PORTFOLIO_COLUMNS =
  "id, nombre, capital_base, riesgo_por_operacion, interes_compuesto, moneda, max_daily_dd_pct, max_total_dd_pct, tipo_dd_total, created_at";
const ASSET_COLUMNS = "id, simbolo, rr_objetivo, desplazamiento_dia, orden_intradia";
const LINK_COLUMNS = `id, portfolio_id, asset_id, activo_en_simulacion, asset:assets(${ASSET_COLUMNS})`;
// `imagen_url` no se usa en ninguna vista: no se pide al servidor.
const TRADE_COLUMNS =
  "id, portfolio_id, asset_id, fecha_operativa, resultado_r, rr_planificado, etiqueta_ejecucion, notas, created_at, asset:assets(id, simbolo, orden_intradia)";

type SupabaseBrowser = NonNullable<ReturnType<typeof getSupabaseBrowserClient>>;
type DbErrorLike = { code?: string | null; message?: string | null };

const INITIAL_STATE: WorkspaceState = {
  status: "loading",
  error: null,
  userEmail: "",
  portfolios: [],
  assets: [],
  links: [],
  trades: [],
  activePortfolioId: null,
};

function toNumber(value: unknown, fallback = 0): number {
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function relationRecord(value: unknown): Record<string, unknown> | null {
  if (Array.isArray(value)) return asRecord(value[0]);
  return asRecord(value);
}

function normalizeDrawdownType(value: unknown): DrawdownType {
  return value === "trailing" ? "trailing" : "estatico";
}

function normalizePortfolioRow(row: Record<string, unknown>): Portfolio {
  return {
    id: String(row.id),
    nombre: String(row.nombre ?? ""),
    capital_base: toNumber(row.capital_base),
    riesgo_por_operacion: toNumber(row.riesgo_por_operacion),
    interes_compuesto: Boolean(row.interes_compuesto),
    moneda: String(row.moneda ?? "USD"),
    max_daily_dd_pct:
      row.max_daily_dd_pct === null || row.max_daily_dd_pct === undefined
        ? null
        : toNumber(row.max_daily_dd_pct),
    max_total_dd_pct:
      row.max_total_dd_pct === null || row.max_total_dd_pct === undefined
        ? null
        : toNumber(row.max_total_dd_pct),
    tipo_dd_total: normalizeDrawdownType(row.tipo_dd_total),
    created_at: String(row.created_at ?? ""),
  };
}

function normalizeAssetRow(row: Record<string, unknown>): Asset {
  return {
    id: toNumber(row.id),
    simbolo: String(row.simbolo ?? ""),
    rr_objetivo: toNumber(row.rr_objetivo),
    desplazamiento_dia: toNumber(row.desplazamiento_dia) === 1 ? 1 : 0,
    orden_intradia: toNumber(row.orden_intradia),
  };
}

function normalizeTradeAsset(value: unknown): TradeAsset | null {
  const row = relationRecord(value);
  if (!row) return null;
  return {
    id: toNumber(row.id),
    simbolo: String(row.simbolo ?? ""),
    orden_intradia: toNumber(row.orden_intradia),
  };
}

function normalizeTradeRow(row: Record<string, unknown>): Trade {
  return {
    id: String(row.id),
    portfolio_id: String(row.portfolio_id),
    asset_id: toNumber(row.asset_id),
    fecha_operativa: String(row.fecha_operativa ?? ""),
    resultado_r: toNumber(row.resultado_r),
    rr_planificado: toNumber(row.rr_planificado),
    etiqueta_ejecucion:
      row.etiqueta_ejecucion === null || row.etiqueta_ejecucion === undefined
        ? null
        : String(row.etiqueta_ejecucion),
    notas: row.notas === null || row.notas === undefined ? null : String(row.notas),
    imagen_url: row.imagen_url === null || row.imagen_url === undefined ? null : String(row.imagen_url),
    created_at: String(row.created_at ?? ""),
    asset: normalizeTradeAsset(row.asset),
  };
}

function normalizeLinkRow(row: Record<string, unknown>): PortfolioAssetLink | null {
  const assetRow = relationRecord(row.asset);
  if (!assetRow) return null;
  return {
    id: toNumber(row.id),
    portfolio_id: String(row.portfolio_id),
    asset_id: toNumber(row.asset_id),
    activo_en_simulacion: Boolean(row.activo_en_simulacion),
    asset: normalizeAssetRow(assetRow),
  };
}

function sortAssets(assets: readonly Asset[]): Asset[] {
  return [...assets].sort(
    (a, b) =>
      a.orden_intradia - b.orden_intradia ||
      a.simbolo.localeCompare(b.simbolo) ||
      a.id - b.id,
  );
}

function sortPortfolios(portfolios: readonly Portfolio[]): Portfolio[] {
  return [...portfolios].sort(
    (a, b) => a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id),
  );
}

function sortTrades(trades: readonly Trade[]): Trade[] {
  return [...trades].sort(
    (a, b) =>
      a.fecha_operativa.localeCompare(b.fecha_operativa) ||
      a.created_at.localeCompare(b.created_at) ||
      a.id.localeCompare(b.id),
  );
}

/* ========================================================================== */
/*  Carga y errores                                                           */
/* ========================================================================== */

type FetchOutcome =
  | { kind: "ok"; userEmail: string; data: WorkspaceData }
  | { kind: "unauthenticated" }
  | { kind: "error"; error: WorkspaceError };

function notConfiguredError(): WorkspaceError {
  return {
    kind: "not_configured",
    message:
      "Supabase aún no está conectado. Copia .env.example a .env.local, añade tus claves y reinicia la app.",
  };
}

function mapDatabaseError(error: DbErrorLike, context: string): WorkspaceError {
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
    message: "No pudimos conectar con tu espacio de trabajo. Revisa la conexión e inténtalo de nuevo.",
  };
}

async function fetchWorkspaceSnapshot(supabase: SupabaseBrowser): Promise<FetchOutcome> {
  try {
    const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
    if (sessionError || !sessionData.session?.user) return { kind: "unauthenticated" };

    const userEmail = sessionData.session.user.email ?? "Cuenta privada";

    const [portfoliosRes, assetsRes, linksRes, tradesRes] = await Promise.all([
      supabase
        .from("portfolios")
        .select(PORTFOLIO_COLUMNS)
        .order("created_at", { ascending: true }),
      supabase
        .from("assets")
        .select(ASSET_COLUMNS)
        .order("orden_intradia", { ascending: true })
        .order("simbolo", { ascending: true }),
      supabase
        .from("portfolio_assets")
        .select(LINK_COLUMNS)
        .order("id", { ascending: true }),
      supabase
        .from("trades")
        .select(TRADE_COLUMNS)
        .order("fecha_operativa", { ascending: true })
        .order("created_at", { ascending: true }),
    ]);

    const firstFailure = [
      ["portfolios", portfoliosRes.error],
      ["assets", assetsRes.error],
      ["portfolio_assets", linksRes.error],
      ["trades", tradesRes.error],
    ].find(([, error]) => error) as [string, DbErrorLike] | undefined;

    if (firstFailure) {
      return {
        kind: "error",
        error: mapDatabaseError(firstFailure[1], firstFailure[0]),
      };
    }

    const portfolios = sortPortfolios(
      ((portfoliosRes.data ?? []) as unknown as Record<string, unknown>[]).map(normalizePortfolioRow),
    );
    const assets = sortAssets(
      ((assetsRes.data ?? []) as unknown as Record<string, unknown>[]).map(normalizeAssetRow),
    );
    const links = ((linksRes.data ?? []) as unknown as Record<string, unknown>[])
      .map(normalizeLinkRow)
      .filter((link): link is PortfolioAssetLink => link !== null);
    const trades = sortTrades(
      ((tradesRes.data ?? []) as unknown as Record<string, unknown>[]).map(normalizeTradeRow),
    );

    return { kind: "ok", userEmail, data: { portfolios, assets, links, trades } };
  } catch (error) {
    return { kind: "error", error: mapThrownError("workspace", error) };
  }
}

/* ========================================================================== */
/*  Traducción de errores de escritura                                        */
/* ========================================================================== */

function isPermissionError(error: DbErrorLike): boolean {
  const message = (error.message ?? "").toLowerCase();
  return (
    error.code === "42501" ||
    error.code === "PGRST301" ||
    message.includes("row-level security") ||
    message.includes("permission denied") ||
    message.includes("not permitted")
  );
}

function tradeFailure(error: DbErrorLike): MutationFailure {
  const code = error.code ?? "";
  const message = (error.message ?? "").toLowerCase();

  if (code === "23514" || message.includes("check constraint")) {
    return { message: "Algún valor no cumple las reglas de la operación. Revisa el resultado y la fecha." };
  }
  if (code === "23503" || message.includes("foreign key")) {
    return { message: "El activo o la cuenta ya no están disponibles. Cierra el formulario y recarga la página." };
  }
  if (isPermissionError(error)) {
    return { message: "No tienes permiso para guardar esta operación en la cuenta seleccionada." };
  }
  if (code === "PGRST116") {
    return { message: "La operación ya no existe. Cierra el formulario y recarga la página." };
  }
  console.error("[racha] Error guardando operación:", code, error.message);
  return { message: "No pudimos guardar la operación. Revisa tu conexión e inténtalo de nuevo." };
}

function tradeDeleteFailure(error: DbErrorLike): MutationFailure {
  if (isPermissionError(error)) return { message: "No tienes permiso para eliminar esta operación." };
  console.error("[racha] Error eliminando operación:", error.code, error.message);
  return { message: "No pudimos eliminar la operación. Revisa tu conexión e inténtalo de nuevo." };
}

function portfolioFailure(error: DbErrorLike): MutationFailure {
  const code = error.code ?? "";
  const message = (error.message ?? "").toLowerCase();

  if (code === "23505" || message.includes("duplicate key") || message.includes("portfolios_user_nombre_key")) {
    return { field: "nombre", message: "Ya tienes una cuenta con ese nombre. Elige otro." };
  }
  if (code === "23514" || message.includes("check constraint")) {
    return {
      message:
        "Algún valor no cumple las reglas de la cuenta. Revisa capital, riesgo, moneda y límites de drawdown.",
    };
  }
  if (isPermissionError(error)) {
    return { message: "No tienes permiso para modificar esta cuenta. Vuelve a iniciar sesión e inténtalo de nuevo." };
  }
  if (code === "23503" || message.includes("foreign key")) {
    return { message: "Uno de los activos ya no existe. Recarga la página e inténtalo de nuevo." };
  }
  console.error("[racha] Error guardando cuenta:", code, error.message);
  return { message: "No pudimos guardar la cuenta. Revisa tu conexión e inténtalo de nuevo." };
}

function portfolioDeleteFailure(error: DbErrorLike): MutationFailure {
  if (isPermissionError(error)) return { message: "No tienes permiso para eliminar esta cuenta." };
  console.error("[racha] Error eliminando cuenta:", error.code, error.message);
  return { message: "No pudimos eliminar la cuenta. Revisa tu conexión e inténtalo de nuevo." };
}

function assetFailure(error: DbErrorLike): MutationFailure {
  const code = error.code ?? "";
  const message = (error.message ?? "").toLowerCase();

  if (code === "23505" || message.includes("duplicate key") || message.includes("assets_simbolo_key")) {
    return { field: "simbolo", message: "Ya existe un activo con ese símbolo. El símbolo es único en el catálogo." };
  }
  if (code === "23514" || message.includes("check constraint")) {
    return {
      message: "Algún valor no cumple las reglas del catálogo. Revisa el R:R, el desplazamiento y el orden intradía.",
    };
  }
  if (isPermissionError(error)) {
    return {
      message:
        "No tienes permiso para guardar activos. Ejecuta el parche SQL de permisos de assets en Supabase y vuelve a intentarlo.",
    };
  }
  if (code === "23502") return { message: "Faltan datos obligatorios para guardar el activo." };

  console.error("[racha] Error guardando activo:", code, error.message);
  return { message: "No pudimos guardar el activo. Revisa tu conexión e inténtalo de nuevo en unos segundos." };
}

/* ========================================================================== */
/*  Contexto                                                                  */
/* ========================================================================== */

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

export function useWorkspace(): WorkspaceContextValue {
  const context = useContext(WorkspaceContext);
  if (!context) throw new Error("useWorkspace debe usarse dentro de WorkspaceProvider.");
  return context;
}

function requestedActiveFromBrowser(): { queryId: string | undefined; cookieId: string | null } {
  if (typeof window === "undefined") return { queryId: undefined, cookieId: null };
  return {
    queryId: new URLSearchParams(window.location.search).get("cuenta")?.trim() || undefined,
    cookieId: readClientCookie(ACTIVE_PORTFOLIO_COOKIE),
  };
}

export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<WorkspaceState>(INITIAL_STATE);
  const stateRef = useRef(state);
  stateRef.current = state;

  const mutationRevision = useRef(0);
  const pendingMutationsRef = useRef(0);
  const refreshPromiseRef = useRef<Promise<void> | null>(null);
  const refreshAgainRef = useRef(false);
  const tempLinkIdRef = useRef(0);

  const nextTempLinkId = useCallback(() => {
    tempLinkIdRef.current -= 1;
    return tempLinkIdRef.current;
  }, []);

  /**
   * Vuelca la cuenta activa en cookie + URL sin pedir nada al servidor de
   * Next.js. `history.replaceState` está integrado con el router de la App.
   */
  const applyActivePortfolio = useCallback((nextId: string | null) => {
    writeClientActivePortfolioCookie(nextId);

    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      if (nextId) url.searchParams.set("cuenta", nextId);
      else url.searchParams.delete("cuenta");
      window.history.replaceState(
        window.history.state,
        "",
        `${url.pathname}${url.search}${url.hash}`,
      );
    }

    setState((current) => ({ ...current, activePortfolioId: nextId }));
  }, []);

  const refreshWorkspace = useCallback(async () => {
    if (refreshPromiseRef.current) {
      refreshAgainRef.current = true;
      return refreshPromiseRef.current;
    }

    const task = (async () => {
      do {
        refreshAgainRef.current = false;
        const revisionAtStart = mutationRevision.current;
        const supabase = getSupabaseBrowserClient();

        if (!supabase) {
          setState((current) => ({
            ...current,
            status: current.status === "ready" ? "ready" : "error",
            error: notConfiguredError(),
          }));
          return;
        }

        const outcome = await fetchWorkspaceSnapshot(supabase);

        if (outcome.kind === "unauthenticated") {
          setState((current) => ({
            ...current,
            status: "unauthenticated",
            error: null,
            portfolios: [],
            assets: [],
            links: [],
            trades: [],
            activePortfolioId: null,
          }));
          return;
        }

        if (outcome.kind === "error") {
          console.error("[racha] No se pudo refrescar el workspace:", outcome.error.message);
          if (stateRef.current.status !== "ready") {
            setState((current) => ({ ...current, status: "error", error: outcome.error }));
          }
          return;
        }

        // Si una mutación optimista ocurrió mientras llegaba esta respuesta, o
        // todavía hay escrituras en curso, la foto puede ser anterior a ellas.
        // La descartamos y esperamos a que terminen antes de volver a pedirla.
        if (
          revisionAtStart !== mutationRevision.current ||
          pendingMutationsRef.current > 0
        ) {
          refreshAgainRef.current = true;
          while (pendingMutationsRef.current > 0) {
            await new Promise((resolve) => setTimeout(resolve, 25));
          }
          continue;
        }

        setState((current) => {
          const { queryId, cookieId } = requestedActiveFromBrowser();
          const active = chooseActivePortfolio(
            outcome.data.portfolios,
            current.activePortfolioId,
            queryId,
            cookieId,
          );
          return {
            ...current,
            status: "ready",
            error: null,
            userEmail: outcome.userEmail,
            portfolios: outcome.data.portfolios,
            assets: outcome.data.assets,
            links: outcome.data.links,
            trades: outcome.data.trades,
            activePortfolioId: active?.id ?? null,
          };
        });
      } while (refreshAgainRef.current);
    })();

    refreshPromiseRef.current = task;
    try {
      await task;
    } finally {
      if (refreshPromiseRef.current === task) refreshPromiseRef.current = null;
    }
  }, []);

  useEffect(() => {
    void refreshWorkspace();
  }, [refreshWorkspace]);

  const setActivePortfolio = useCallback(
    (portfolioId: string) => {
      if (!stateRef.current.portfolios.some((portfolio) => portfolio.id === portfolioId)) return;
      applyActivePortfolio(portfolioId);
    },
    [applyActivePortfolio],
  );

  /* ------------------------------ Trades ------------------------------- */

  const createTrade = useCallback(
    async (input: TradeWriteInput): Promise<MutationResult> => {
      const supabase = getSupabaseBrowserClient();
      if (!supabase) return { error: { message: notConfiguredError().message } };

      const id = crypto.randomUUID();
      const asset = stateRef.current.assets.find((candidate) => candidate.id === input.asset_id) ?? null;
      const optimistic: Trade = {
        id,
        ...input,
        imagen_url: null,
        created_at: new Date().toISOString(),
        asset: asset
          ? { id: asset.id, simbolo: asset.simbolo, orden_intradia: asset.orden_intradia }
          : null,
      };

      pendingMutationsRef.current += 1;
      mutationRevision.current += 1;
      setState((current) => ({ ...current, trades: sortTrades([...current.trades, optimistic]) }));

      const rollback = () => {
        mutationRevision.current += 1;
        setState((current) => ({
          ...current,
          trades: current.trades.filter((trade) => trade.id !== id),
        }));
      };

      try {
        const { error } = await supabase.from("trades").insert({
          id,
          ...input,
        });
        if (error) {
          rollback();
          return { error: tradeFailure(error) };
        }
        void refreshWorkspace();
        return { error: null };
      } catch (caught) {
        console.error("[racha] Error inesperado guardando operación:", caught);
        rollback();
        return { error: { message: "No pudimos conectar con Supabase. Revisa tu conexión e inténtalo de nuevo." } };
      } finally {
        pendingMutationsRef.current = Math.max(0, pendingMutationsRef.current - 1);
      }
    },
    [refreshWorkspace],
  );

  const updateTrade = useCallback(
    async (tradeId: string, input: TradeUpdateInput): Promise<MutationResult> => {
      const supabase = getSupabaseBrowserClient();
      if (!supabase) return { error: { message: notConfiguredError().message } };

      const original = stateRef.current.trades.find((trade) => trade.id === tradeId);
      if (!original) {
        return { error: { message: "La operación ya no existe. Cierra el formulario y recarga la página." } };
      }

      const asset = stateRef.current.assets.find((candidate) => candidate.id === input.asset_id) ?? null;
      const optimistic: Trade = {
        ...original,
        ...input,
        asset: asset
          ? { id: asset.id, simbolo: asset.simbolo, orden_intradia: asset.orden_intradia }
          : null,
      };

      pendingMutationsRef.current += 1;
      mutationRevision.current += 1;
      setState((current) => ({
        ...current,
        trades: sortTrades(current.trades.map((trade) => (trade.id === tradeId ? optimistic : trade))),
      }));

      const rollback = () => {
        mutationRevision.current += 1;
        setState((current) => ({
          ...current,
          trades: sortTrades(
            current.trades.map((trade) => (trade.id === tradeId ? original : trade)),
          ),
        }));
      };

      try {
        const { data, error } = await supabase
          .from("trades")
          .update(input)
          .eq("id", tradeId)
          .select("id");
        if (error) {
          rollback();
          return { error: tradeFailure(error) };
        }
        if (!data || data.length === 0) {
          rollback();
          return { error: { message: "La operación ya no existe. Cierra el formulario y recarga la página." } };
        }
        void refreshWorkspace();
        return { error: null };
      } catch (caught) {
        console.error("[racha] Error inesperado actualizando operación:", caught);
        rollback();
        return { error: { message: "No pudimos conectar con Supabase. Revisa tu conexión e inténtalo de nuevo." } };
      } finally {
        pendingMutationsRef.current = Math.max(0, pendingMutationsRef.current - 1);
      }
    },
    [refreshWorkspace],
  );

  const deleteTrade = useCallback(
    async (tradeId: string): Promise<MutationResult> => {
      const supabase = getSupabaseBrowserClient();
      if (!supabase) return { error: { message: notConfiguredError().message } };

      const original = stateRef.current.trades.find((trade) => trade.id === tradeId);
      if (!original) return { error: { message: "La operación ya no existe. Recarga la página." } };

      pendingMutationsRef.current += 1;
      mutationRevision.current += 1;
      setState((current) => ({
        ...current,
        trades: current.trades.filter((trade) => trade.id !== tradeId),
      }));

      const rollback = () => {
        mutationRevision.current += 1;
        setState((current) => ({
          ...current,
          trades: sortTrades([...current.trades.filter((trade) => trade.id !== tradeId), original]),
        }));
      };

      try {
        const { data, error } = await supabase
          .from("trades")
          .delete()
          .eq("id", tradeId)
          .select("id");
        if (error) {
          rollback();
          return { error: tradeDeleteFailure(error) };
        }
        if (!data || data.length === 0) {
          rollback();
          return { error: { message: "La operación ya no existe. Cierra este diálogo y recarga la página." } };
        }
        void refreshWorkspace();
        return { error: null };
      } catch (caught) {
        console.error("[racha] Error inesperado eliminando operación:", caught);
        rollback();
        return { error: { message: "No pudimos conectar con Supabase. Revisa tu conexión e inténtalo de nuevo." } };
      } finally {
        pendingMutationsRef.current = Math.max(0, pendingMutationsRef.current - 1);
      }
    },
    [refreshWorkspace],
  );

  /* ------------------------------ Assets ------------------------------- */

  const replaceAssetEverywhere = useCallback((asset: Asset) => {
    setState((current) => ({
      ...current,
      assets: sortAssets(current.assets.map((item) => (item.id === asset.id ? asset : item))),
      links: current.links.map((link) =>
        link.asset_id === asset.id ? { ...link, asset } : link,
      ),
      trades: current.trades.map((trade) =>
        trade.asset_id === asset.id
          ? {
              ...trade,
              asset: { id: asset.id, simbolo: asset.simbolo, orden_intradia: asset.orden_intradia },
            }
          : trade,
      ),
    }));
  }, []);

  const createAsset = useCallback(
    async (input: AssetWriteInput): Promise<MutationResult> => {
      const supabase = getSupabaseBrowserClient();
      if (!supabase) return { error: { message: notConfiguredError().message } };

      const tempId = nextTempLinkId();
      const optimistic: Asset = { id: tempId, ...input };

      pendingMutationsRef.current += 1;
      mutationRevision.current += 1;
      setState((current) => ({ ...current, assets: sortAssets([...current.assets, optimistic]) }));

      const rollback = () => {
        mutationRevision.current += 1;
        setState((current) => ({
          ...current,
          assets: current.assets.filter((asset) => asset.id !== tempId),
        }));
      };

      try {
        const { data, error } = await supabase
          .from("assets")
          .insert(input)
          .select(ASSET_COLUMNS)
          .single();
        if (error || !data) {
          rollback();
          return { error: error ? assetFailure(error) : { message: "Supabase no devolvió el activo guardado. Recarga la página para ver el resultado." } };
        }

        const saved = normalizeAssetRow(data as Record<string, unknown>);
        mutationRevision.current += 1;
        setState((current) => ({
          ...current,
          assets: sortAssets(
            current.assets.map((asset) => (asset.id === tempId ? saved : asset)),
          ),
        }));
        void refreshWorkspace();
        return { error: null };
      } catch (caught) {
        console.error("[racha] Error inesperado guardando activo:", caught);
        rollback();
        return { error: { message: "No pudimos conectar con Supabase. Revisa tu conexión e inténtalo de nuevo." } };
      } finally {
        pendingMutationsRef.current = Math.max(0, pendingMutationsRef.current - 1);
      }
    },
    [nextTempLinkId, refreshWorkspace],
  );

  const updateAsset = useCallback(
    async (assetId: number, input: AssetWriteInput): Promise<MutationResult> => {
      const supabase = getSupabaseBrowserClient();
      if (!supabase) return { error: { message: notConfiguredError().message } };

      const original = stateRef.current.assets.find((asset) => asset.id === assetId);
      if (!original) return { error: { message: "El activo ya no existe. Recarga la página." } };

      const optimistic = { ...original, ...input };
      pendingMutationsRef.current += 1;
      mutationRevision.current += 1;
      replaceAssetEverywhere(optimistic);

      try {
        const { data, error } = await supabase
          .from("assets")
          .update(input)
          .eq("id", assetId)
          .select(ASSET_COLUMNS)
          .single();
        if (error || !data) {
          mutationRevision.current += 1;
          replaceAssetEverywhere(original);
          return { error: error ? assetFailure(error) : { message: "Supabase no devolvió el activo guardado. Recarga la página para ver el resultado." } };
        }
        const saved = normalizeAssetRow(data as Record<string, unknown>);
        mutationRevision.current += 1;
        replaceAssetEverywhere(saved);
        void refreshWorkspace();
        return { error: null };
      } catch (caught) {
        console.error("[racha] Error inesperado actualizando activo:", caught);
        mutationRevision.current += 1;
        replaceAssetEverywhere(original);
        return { error: { message: "No pudimos conectar con Supabase. Revisa tu conexión e inténtalo de nuevo." } };
      } finally {
        pendingMutationsRef.current = Math.max(0, pendingMutationsRef.current - 1);
      }
    },
    [refreshWorkspace, replaceAssetEverywhere],
  );

  /* --------------------------- Portfolio links -------------------------- */

  const setSimulation = useCallback(
    async (linkId: number, active: boolean): Promise<MutationResult> => {
      const supabase = getSupabaseBrowserClient();
      if (!supabase) return { error: { message: notConfiguredError().message } };

      const original = stateRef.current.links.find((link) => link.id === linkId);
      if (!original) return { error: { message: "El vínculo con este activo ya no existe. Recarga la página." } };

      pendingMutationsRef.current += 1;
      mutationRevision.current += 1;
      setState((current) => ({
        ...current,
        links: current.links.map((link) =>
          link.id === linkId ? { ...link, activo_en_simulacion: active } : link,
        ),
      }));

      const rollback = () => {
        mutationRevision.current += 1;
        setState((current) => ({
          ...current,
          links: current.links.map((link) =>
            link.id === linkId ? { ...link, activo_en_simulacion: original.activo_en_simulacion } : link,
          ),
        }));
      };

      try {
        const { data, error } = await supabase
          .from("portfolio_assets")
          .update({ activo_en_simulacion: active })
          .eq("id", linkId)
          .eq("portfolio_id", original.portfolio_id)
          .select("id");
        if (error || !data || data.length === 0) {
          rollback();
          return {
            error: {
              message: error
                ? "No se pudo guardar el cambio de simulación. Revisa tu sesión e inténtalo de nuevo."
                : "El vínculo con este activo ya no existe. Recarga la página.",
            },
          };
        }
        void refreshWorkspace();
        return { error: null };
      } catch (caught) {
        console.error("[racha] Error inesperado actualizando simulación:", caught);
        rollback();
        return { error: { message: "No pudimos conectar con Supabase. El activo no cambió de estado." } };
      } finally {
        pendingMutationsRef.current = Math.max(0, pendingMutationsRef.current - 1);
      }
    },
    [refreshWorkspace],
  );

  /* ----------------------------- Portfolios ----------------------------- */

  const createPortfolio = useCallback(
    async (input: PortfolioWriteInput, assetIds: number[]): Promise<MutationResult> => {
      const supabase = getSupabaseBrowserClient();
      if (!supabase) return { error: { message: notConfiguredError().message } };

      const id = crypto.randomUUID();
      const previousActive = stateRef.current.activePortfolioId;
      const wantedIds = [...new Set(assetIds)];
      const optimisticPortfolio: Portfolio = {
        id,
        ...input,
        created_at: new Date().toISOString(),
      };
      const optimisticLinks: PortfolioAssetLink[] = wantedIds
        .map((assetId) => {
          const asset = stateRef.current.assets.find((candidate) => candidate.id === assetId);
          return asset
            ? { id: nextTempLinkId(), portfolio_id: id, asset_id: asset.id, activo_en_simulacion: true, asset }
            : null;
        })
        .filter((link): link is PortfolioAssetLink => link !== null);

      pendingMutationsRef.current += 1;
      mutationRevision.current += 1;
      setState((current) => ({
        ...current,
        portfolios: sortPortfolios([...current.portfolios, optimisticPortfolio]),
        links: [...current.links, ...optimisticLinks],
      }));
      applyActivePortfolio(id);

      const rollback = () => {
        mutationRevision.current += 1;
        setState((current) => ({
          ...current,
          portfolios: current.portfolios.filter((portfolio) => portfolio.id !== id),
          links: current.links.filter((link) => link.portfolio_id !== id),
        }));
        applyActivePortfolio(previousActive);
      };

      try {
        const { data: created, error: createError } = await supabase
          .from("portfolios")
          .insert({ id, ...input })
          .select(PORTFOLIO_COLUMNS)
          .single();

        if (createError || !created) {
          rollback();
          return { error: createError ? portfolioFailure(createError) : { message: "Supabase no devolvió la cuenta creada. Recarga la página para ver el resultado." } };
        }

        if (wantedIds.length > 0) {
          const { error: linkError } = await supabase.from("portfolio_assets").insert(
            wantedIds.map((assetId) => ({
              portfolio_id: id,
              asset_id: assetId,
              activo_en_simulacion: true,
            })),
          );
          if (linkError) {
            const { error: rollbackError } = await supabase
              .from("portfolios")
              .delete()
              .eq("id", id);
            rollback();
            if (rollbackError) void refreshWorkspace();
            return {
              error: {
                message: !rollbackError
                  ? "No se pudieron vincular los activos, así que la cuenta no se creó. Inténtalo de nuevo."
                  : "La cuenta se creó, pero no se pudieron vincular los activos. Búscala en la lista y edítala para completarla.",
              },
            };
          }
        }

        const normalized = normalizePortfolioRow(created as Record<string, unknown>);
        mutationRevision.current += 1;
        setState((current) => ({
          ...current,
          portfolios: sortPortfolios(
            current.portfolios.map((portfolio) => (portfolio.id === id ? normalized : portfolio)),
          ),
        }));
        void refreshWorkspace();
        return { error: null };
      } catch (caught) {
        console.error("[racha] Error inesperado guardando cuenta:", caught);
        rollback();
        return { error: { message: "No pudimos conectar con Supabase. Revisa tu conexión e inténtalo de nuevo." } };
      } finally {
        pendingMutationsRef.current = Math.max(0, pendingMutationsRef.current - 1);
      }
    },
    [applyActivePortfolio, nextTempLinkId, refreshWorkspace],
  );

  const updatePortfolio = useCallback(
    async (
      portfolioId: string,
      input: PortfolioWriteInput,
      assetIds: number[],
    ): Promise<MutationResult> => {
      const supabase = getSupabaseBrowserClient();
      if (!supabase) return { error: { message: notConfiguredError().message } };

      const originalPortfolio = stateRef.current.portfolios.find((portfolio) => portfolio.id === portfolioId);
      if (!originalPortfolio) return { error: { message: "La cuenta ya no existe. Recarga la página." } };

      const wantedIds = new Set(assetIds);
      const originalLinks = stateRef.current.links.filter((link) => link.portfolio_id === portfolioId);
      const existingAssetIds = new Set(originalLinks.map((link) => link.asset_id));
      const removeIds = originalLinks
        .filter((link) => !wantedIds.has(link.asset_id))
        .map((link) => link.id);
      const addAssetIds = [...wantedIds].filter((assetId) => !existingAssetIds.has(assetId));
      const optimisticLinks: PortfolioAssetLink[] = addAssetIds
        .map((assetId) => {
          const asset = stateRef.current.assets.find((candidate) => candidate.id === assetId);
          return asset
            ? { id: nextTempLinkId(), portfolio_id: portfolioId, asset_id: asset.id, activo_en_simulacion: true, asset }
            : null;
        })
        .filter((link): link is PortfolioAssetLink => link !== null);
      const optimistic = { ...originalPortfolio, ...input };

      pendingMutationsRef.current += 1;
      mutationRevision.current += 1;
      setState((current) => ({
        ...current,
        portfolios: current.portfolios.map((portfolio) => (portfolio.id === portfolioId ? optimistic : portfolio)),
        links: [
          ...current.links.filter(
            (link) => link.portfolio_id !== portfolioId || wantedIds.has(link.asset_id),
          ),
          ...optimisticLinks,
        ],
      }));

      const rollbackAll = () => {
        mutationRevision.current += 1;
        setState((current) => ({
          ...current,
          portfolios: current.portfolios.map((portfolio) => (portfolio.id === portfolioId ? originalPortfolio : portfolio)),
          links: [
            ...current.links.filter((link) => link.portfolio_id !== portfolioId),
            ...originalLinks,
          ],
        }));
      };

      try {
        const { data, error: updateError } = await supabase
          .from("portfolios")
          .update(input)
          .eq("id", portfolioId)
          .select("id");
        if (updateError || !data || data.length === 0) {
          rollbackAll();
          return { error: updateError ? portfolioFailure(updateError) : { message: "La cuenta ya no existe. Recarga la página." } };
        }

        let linkSyncError: DbErrorLike | null = null;
        if (removeIds.length > 0) {
          const { error } = await supabase.from("portfolio_assets").delete().in("id", removeIds);
          if (error) linkSyncError = error;
        }
        if (!linkSyncError && addAssetIds.length > 0) {
          const { error } = await supabase.from("portfolio_assets").insert(
            addAssetIds.map((assetId) => ({
              portfolio_id: portfolioId,
              asset_id: assetId,
              activo_en_simulacion: true,
            })),
          );
          if (error) linkSyncError = error;
        }

        if (linkSyncError) {
          console.error("[racha] Error sincronizando vínculos de cuenta:", linkSyncError.message);
          void refreshWorkspace();
          return {
            error: {
              message:
                "Los datos de la cuenta se guardaron, pero no se pudieron actualizar todos los activos vinculados. Vuelve a intentarlo para completar el cambio.",
            },
          };
        }

        void refreshWorkspace();
        return { error: null };
      } catch (caught) {
        console.error("[racha] Error inesperado guardando cuenta:", caught);
        rollbackAll();
        return { error: { message: "No pudimos conectar con Supabase. Revisa tu conexión e inténtalo de nuevo." } };
      } finally {
        pendingMutationsRef.current = Math.max(0, pendingMutationsRef.current - 1);
      }
    },
    [nextTempLinkId, refreshWorkspace],
  );

  const deletePortfolio = useCallback(
    async (portfolioId: string): Promise<MutationResult> => {
      const supabase = getSupabaseBrowserClient();
      if (!supabase) return { error: { message: notConfiguredError().message } };

      const originalPortfolio = stateRef.current.portfolios.find((portfolio) => portfolio.id === portfolioId);
      if (!originalPortfolio) return { error: { message: "La cuenta ya no existe. Recarga la página." } };

      const originalLinks = stateRef.current.links.filter((link) => link.portfolio_id === portfolioId);
      const originalTrades = stateRef.current.trades.filter((trade) => trade.portfolio_id === portfolioId);
      const previousActive = stateRef.current.activePortfolioId;
      const wasActive = previousActive === portfolioId;
      const nextActive = wasActive
        ? stateRef.current.portfolios.find((portfolio) => portfolio.id !== portfolioId)?.id ?? null
        : previousActive;

      pendingMutationsRef.current += 1;
      mutationRevision.current += 1;
      setState((current) => ({
        ...current,
        portfolios: current.portfolios.filter((portfolio) => portfolio.id !== portfolioId),
        links: current.links.filter((link) => link.portfolio_id !== portfolioId),
        trades: current.trades.filter((trade) => trade.portfolio_id !== portfolioId),
      }));
      if (wasActive) applyActivePortfolio(nextActive);

      const rollback = () => {
        mutationRevision.current += 1;
        setState((current) => ({
          ...current,
          portfolios: sortPortfolios([
            ...current.portfolios.filter((portfolio) => portfolio.id !== portfolioId),
            originalPortfolio,
          ]),
          links: [...current.links, ...originalLinks],
          trades: sortTrades([...current.trades, ...originalTrades]),
          activePortfolioId: previousActive,
        }));
        applyActivePortfolio(previousActive);
      };

      try {
        const { data, error } = await supabase
          .from("portfolios")
          .delete()
          .eq("id", portfolioId)
          .select("id");
        if (error) {
          rollback();
          return { error: portfolioDeleteFailure(error) };
        }
        if (!data || data.length === 0) {
          rollback();
          return { error: { message: "La cuenta ya no existe. Cierra el diálogo y recarga la página." } };
        }
        void refreshWorkspace();
        return { error: null };
      } catch (caught) {
        console.error("[racha] Error inesperado eliminando cuenta:", caught);
        rollback();
        return { error: { message: "No pudimos conectar con Supabase. Revisa tu conexión e inténtalo de nuevo." } };
      } finally {
        pendingMutationsRef.current = Math.max(0, pendingMutationsRef.current - 1);
      }
    },
    [applyActivePortfolio, refreshWorkspace],
  );

  const activePortfolio = useMemo(
    () => state.portfolios.find((portfolio) => portfolio.id === state.activePortfolioId) ?? null,
    [state.portfolios, state.activePortfolioId],
  );

  const contextValue = useMemo<WorkspaceContextValue>(
    () => ({
      ...state,
      activePortfolio,
      refreshWorkspace,
      setActivePortfolio,
      createTrade,
      updateTrade,
      deleteTrade,
      createPortfolio,
      updatePortfolio,
      deletePortfolio,
      createAsset,
      updateAsset,
      setSimulation,
    }),
    [
      state,
      activePortfolio,
      refreshWorkspace,
      setActivePortfolio,
      createTrade,
      updateTrade,
      deleteTrade,
      createPortfolio,
      updatePortfolio,
      deletePortfolio,
      createAsset,
      updateAsset,
      setSimulation,
    ],
  );

  return <WorkspaceContext.Provider value={contextValue}>{children}</WorkspaceContext.Provider>;
}
