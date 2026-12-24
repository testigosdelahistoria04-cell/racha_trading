export type DrawdownType = "estatico" | "trailing";

/** Cuenta / portafolio de trading. */
export type Portfolio = {
  id: string;
  nombre: string;
  capital_base: number;
  /** Fracción: 0.01 equivale a 1 %. */
  riesgo_por_operacion: number;
  interes_compuesto: boolean;
  moneda: string;
  max_daily_dd_pct: number | null;
  max_total_dd_pct: number | null;
  tipo_dd_total: DrawdownType;
  created_at: string;
};

/** Instrumento del catálogo global. */
export type Asset = {
  id: number;
  simbolo: string;
  /** 0.5 = 1:0.5 · 2.0 = 1:2. */
  rr_objetivo: number;
  /** 0 = mismo día calendario · 1 = día siguiente. */
  desplazamiento_dia: number;
  orden_intradia: number;
};

/** Vínculo entre una cuenta y un activo. */
export type PortfolioAssetLink = {
  id: number;
  portfolio_id: string;
  asset_id: number;
  activo_en_simulacion: boolean;
  asset: Asset;
};

/** Activo embebido en una operación del diario. */
export type TradeAsset = Pick<Asset, "id" | "simbolo" | "orden_intradia">;

/** Operación real del diario. */
export type Trade = {
  id: string;
  portfolio_id: string;
  asset_id: number;
  /** Fecha ISO sin hora (YYYY-MM-DD). */
  fecha_operativa: string;
  resultado_r: number;
  rr_planificado: number;
  etiqueta_ejecucion: string | null;
  notas: string | null;
  imagen_url: string | null;
  created_at: string;
  asset: TradeAsset | null;
};
