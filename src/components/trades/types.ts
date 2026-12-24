import type { Portfolio, Trade } from "@/types/trading";

/** Datos mínimos de cuenta que necesita el registro rápido/gestión. */
export type QuickPortfolio = Pick<Portfolio, "id" | "nombre">;

/** Operación editable desde el diario (sin campos de captura). */
export type EditableTrade = Pick<
  Trade,
  | "id"
  | "portfolio_id"
  | "asset_id"
  | "fecha_operativa"
  | "resultado_r"
  | "rr_planificado"
  | "etiqueta_ejecucion"
  | "notas"
>;
