"use client";

import {
  ArrowDownRight,
  CalendarDays,
  Check,
  LoaderCircle,
  TrendingUp,
  TriangleAlert,
  WalletCards,
  X,
} from "lucide-react";
import Link from "next/link";
import { useState, type FormEvent, type ReactNode } from "react";
import { useModalDialog } from "@/components/ui/useModalDialog";
import {
  cn,
  formatDateShort,
  formatRR,
} from "@/lib/format";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import {
  getBogotaDateTime,
  getOperationalDateForAsset,
  isValidIsoDate,
} from "@/lib/tradingAnalytics";
import type { PortfolioAssetLink } from "@/types/trading";
import type { EditableTrade, QuickPortfolio } from "./types";

const EXECUTION_LABELS = [
  "Plan perfecto",
  "Error emocional",
  "Fuera de horario",
  "Spread/Noticia",
] as const;

type TradeFormDialogProps = {
  mode: "create" | "edit";
  portfolios: QuickPortfolio[];
  links: PortfolioAssetLink[];
  /** Cuenta activa al abrir el alta. */
  initialPortfolioId?: string | null;
  /** Operación a editar (modo edit). */
  trade?: EditableTrade;
  onClose: () => void;
  onSaved: (message: string) => void;
};

type FieldErrors = Partial<Record<"asset" | "fecha" | "resultado" | "form", string>>;

function parseDecimal(value: string): number {
  return Number(value.trim().replace(",", "."));
}

function formatButtonR(value: number): string {
  return new Intl.NumberFormat("es-CO", { maximumFractionDigits: 3 }).format(value);
}

function parseResultValue(value: string): number {
  if (!value.trim()) return Number.NaN;
  return parseDecimal(value);
}

function roughlyEqual(a: number, b: number): boolean {
  return Number.isFinite(a) && Math.abs(a - b) < 1e-9;
}

function describeTradeSaveError(error: { code?: string | null; message?: string | null }): FieldErrors {
  const code = error.code ?? "";
  const message = (error.message ?? "").toLowerCase();

  if (code === "23514" || message.includes("check constraint")) {
    return { form: "Algún valor no cumple las reglas de la operación. Revisa el resultado y la fecha." };
  }

  if (code === "23503" || message.includes("foreign key")) {
    return { form: "El activo o la cuenta ya no están disponibles. Cierra el formulario y recarga la página." };
  }

  if (
    code === "42501" ||
    code === "PGRST301" ||
    message.includes("row-level security") ||
    message.includes("permission denied") ||
    message.includes("not permitted")
  ) {
    return { form: "No tienes permiso para guardar esta operación en la cuenta seleccionada." };
  }

  if (code === "PGRST116") {
    return { form: "La operación ya no existe. Cierra el formulario y recarga la página." };
  }

  console.error("[racha] Error guardando operación:", code, error.message);
  return { form: "No pudimos guardar la operación. Revisa tu conexión e inténtalo de nuevo." };
}

function FieldError({ id, children }: { id: string; children: ReactNode }) {
  return (
    <p id={id} role="alert" className="mt-1.5 flex items-start gap-1.5 text-[11px] leading-relaxed text-coral">
      <TriangleAlert className="mt-0.5 size-3 shrink-0" aria-hidden="true" />
      <span>{children}</span>
    </p>
  );
}

/**
 * Formulario táctil de alta/edición de operaciones. Se usa desde el botón
 * global «Registrar trade» y desde las acciones de recientes/historial.
 */
export function TradeFormDialog({
  mode,
  portfolios,
  links,
  initialPortfolioId,
  trade,
  onClose,
  onSaved,
}: TradeFormDialogProps) {
  const dialogRef = useModalDialog(true);
  const isEdit = mode === "edit" && Boolean(trade);

  const requestedPortfolioId = isEdit ? trade?.portfolio_id : initialPortfolioId;
  const portfolio =
    portfolios.find((candidate) => candidate.id === requestedPortfolioId) ??
    portfolios[0] ??
    null;
  const portfolioId = portfolio?.id ?? "";

  const portfolioLinks = links
    .filter((link) => link.portfolio_id === portfolioId)
    .sort(
      (a, b) =>
        a.asset.orden_intradia - b.asset.orden_intradia ||
        a.asset.simbolo.localeCompare(b.asset.simbolo),
    );

  const originalAssetId = isEdit && trade ? trade.asset_id : null;
  const originalAssetIsLinked =
    originalAssetId === null ||
    portfolioLinks.some((link) => link.asset.id === originalAssetId);
  const originalAssetMissing = isEdit && originalAssetId !== null && !originalAssetIsLinked;
  // Si el activo original ya no está vinculado a la cuenta, no preseleccionamos
  // otro activo: el usuario debe elegir explícitamente uno para editar.
  const initialLink = originalAssetMissing
    ? null
    : (portfolioLinks.find((link) => link.asset.id === originalAssetId) ??
      portfolioLinks.find((link) => link.activo_en_simulacion) ??
      portfolioLinks[0] ??
      null);

  const [selectedAssetId, setSelectedAssetId] = useState<number | null>(
    initialLink?.asset.id ?? null,
  );
  const initialAsset = initialLink?.asset ?? null;

  const [fechaOperativa, setFechaOperativa] = useState<string>(() => {
    if (isEdit && trade) return trade.fecha_operativa;
    if (initialAsset) return getOperationalDateForAsset(initialAsset, new Date()).operationalDate;
    return getBogotaDateTime(new Date()).date;
  });

  const [rrPlanificado, setRrPlanificado] = useState<number>(() => {
    if (isEdit && trade && initialAsset && trade.asset_id === initialAsset.id) {
      return trade.rr_planificado;
    }
    return initialAsset?.rr_objetivo ?? 0;
  });

  const [resultadoR, setResultadoR] = useState<string>(() =>
    isEdit && trade ? String(trade.resultado_r) : "",
  );
  const [etiqueta, setEtiqueta] = useState<string | null>(() =>
    isEdit && trade?.etiqueta_ejecucion ? trade.etiqueta_ejecucion : null,
  );
  const [notas, setNotas] = useState<string>(() => (isEdit && trade?.notas ? trade.notas : ""));
  const [errors, setErrors] = useState<FieldErrors>({});
  const [isSaving, setIsSaving] = useState(false);

  const selectedLink = portfolioLinks.find((link) => link.asset.id === selectedAssetId) ?? null;
  const selectedAsset = selectedLink?.asset ?? null;

  const bogotaNow = getBogotaDateTime(new Date());
  const autoDate = selectedAsset
    ? getOperationalDateForAsset(selectedAsset, new Date()).operationalDate
    : null;

  const canSave = Boolean(portfolio && selectedAsset);
  const rrTarget = selectedAsset?.rr_objetivo ?? 0;
  const parsedResult = parseResultValue(resultadoR);
  const isTargetSelected = roughlyEqual(parsedResult, rrTarget) && rrTarget > 0;
  const isLossSelected = roughlyEqual(parsedResult, -1);

  const labelOptions: string[] = [...EXECUTION_LABELS];
  if (etiqueta && !labelOptions.includes(etiqueta)) labelOptions.push(etiqueta);

  function clearFieldError(field: keyof FieldErrors) {
    setErrors((current) => {
      if (!current[field] && !current.form) return current;
      const next = { ...current };
      delete next[field];
      delete next.form;
      return next;
    });
  }

  function selectAsset(assetId: number) {
    if (isSaving) return;

    const nextLink = portfolioLinks.find((link) => link.asset.id === assetId);
    if (!nextLink) return;

    setSelectedAssetId(assetId);
    clearFieldError("asset");
    clearFieldError("fecha");

    const backToOriginal = isEdit && trade && assetId === trade.asset_id;
    setRrPlanificado(backToOriginal ? trade.rr_planificado : nextLink.asset.rr_objetivo);
    setFechaOperativa(getOperationalDateForAsset(nextLink.asset, new Date()).operationalDate);
  }

  function setQuickResult(value: number) {
    setResultadoR(String(value));
    clearFieldError("resultado");
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSaving || !canSave || !selectedAsset) return;

    const nextErrors: FieldErrors = {};

    if (!fechaOperativa || !isValidIsoDate(fechaOperativa)) {
      nextErrors.fecha = "Elige una fecha operativa válida.";
    }

    const result = parseResultValue(resultadoR);
    if (!resultadoR.trim() || !Number.isFinite(result) || Math.abs(result) > 99_999_999.9999) {
      nextErrors.resultado = "Escribe un resultado válido en R. Puede ser positivo, cero o negativo.";
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    const roundedResult = Math.round(result * 10000) / 10000;
    const roundedRR = Math.round((Number.isFinite(rrPlanificado) && rrPlanificado > 0 ? rrPlanificado : rrTarget) * 1000) / 1000;
    const cleanLabel = etiqueta?.trim() ? etiqueta.trim() : null;
    const cleanNotes = notas.trim() ? notas.trim() : null;

    setErrors({});
    setIsSaving(true);

    try {
      const supabase = getSupabaseBrowserClient();
      if (!supabase) {
        setErrors({
          form: "Supabase no está configurado. Completa .env.local con tu proyecto real y reinicia la app.",
        });
        return;
      }

      if (isEdit && trade) {
        const { error } = await supabase
          .from("trades")
          .update({
            asset_id: selectedAsset.id,
            fecha_operativa: fechaOperativa,
            resultado_r: roundedResult,
            rr_planificado: roundedRR,
            etiqueta_ejecucion: cleanLabel,
            notas: cleanNotes,
          })
          .eq("id", trade.id);

        if (error) {
          setErrors(describeTradeSaveError(error));
          return;
        }

        onSaved("Operación actualizada.");
        return;
      }

      const { error } = await supabase.from("trades").insert({
        portfolio_id: portfolioId,
        asset_id: selectedAsset.id,
        fecha_operativa: fechaOperativa,
        resultado_r: roundedResult,
        rr_planificado: roundedRR,
        etiqueta_ejecucion: cleanLabel,
        notas: cleanNotes,
      });

      if (error) {
        setErrors(describeTradeSaveError(error));
        return;
      }

      onSaved("Operación registrada.");
    } catch (error) {
      console.error("[racha] Error inesperado guardando operación:", error);
      setErrors({
        form: "No pudimos conectar con Supabase. Revisa tu conexión e inténtalo de nuevo.",
      });
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="trade-dialog-title"
      className="asset-dialog m-auto max-h-none w-[calc(100%-1rem)] max-w-[540px] overflow-hidden rounded-[26px] border border-line bg-[#0a100d] p-0 text-ink shadow-[0_32px_90px_-24px_rgba(0,0,0,0.95)] sm:w-[calc(100%-2rem)]"
      onClose={() => {
        if (!isSaving) onClose();
      }}
      onCancel={(event) => {
        if (isSaving) event.preventDefault();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget && !isSaving) onClose();
      }}
    >
      <div className="flex max-h-[calc(100dvh-1.5rem)] flex-col sm:max-h-[min(92dvh,860px)]">
        <div className="flex shrink-0 items-start justify-between gap-4 border-b border-line px-5 py-4 sm:px-6 sm:py-5">
          <div>
            <p className="eyebrow text-mint/75">{isEdit ? "Editar operación" : "Registro rápido"}</p>
            <h2
              id="trade-dialog-title"
              className="mt-1.5 text-[22px] font-semibold leading-tight tracking-[-0.04em] text-ink"
            >
              {isEdit ? "Ajusta el registro" : "Nueva operación"}
            </h2>
            <p className="mt-1 text-[12px] leading-relaxed text-mist">
              {isEdit
                ? "Cambia lo necesario; el resto del diario se recalcula al guardar."
                : "Unos toques y queda registrada en tu diario."}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isSaving}
            aria-label="Cerrar formulario de operación"
            className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl text-dim transition-colors hover:bg-white/[0.04] hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mint/55 disabled:opacity-40"
          >
            <X className="size-[18px]" strokeWidth={1.8} aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate className="flex min-h-0 flex-1 flex-col">
          <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4 sm:px-6 sm:py-5">
            {errors.form ? (
              <div
                role="alert"
                className="mb-4 flex items-start gap-2.5 rounded-2xl border border-coral/20 bg-coral/[0.065] px-4 py-3 text-[12.5px] leading-relaxed text-[#ffc1b8]"
              >
                <TriangleAlert className="mt-0.5 size-4 shrink-0 text-coral" aria-hidden="true" />
                <p>{errors.form}</p>
              </div>
            ) : null}

            {/* Cuenta activa */}
            <div className="surface-inset flex items-center justify-between gap-3 px-3.5 py-2.5">
              <div className="flex min-w-0 items-center gap-2.5">
                <WalletCards className="size-4 shrink-0 text-mint/80" strokeWidth={1.8} aria-hidden="true" />
                <div className="min-w-0">
                  <p className="text-[9px] font-medium uppercase tracking-[0.12em] text-faint">
                    {isEdit ? "Cuenta de la operación" : "Cuenta activa"}
                  </p>
                  <p className="mt-0.5 truncate text-[12.5px] font-semibold text-ink">
                    {portfolio?.nombre ?? "Sin cuenta disponible"}
                  </p>
                </div>
              </div>
              <span className="shrink-0 rounded-full border border-line px-2.5 py-1 font-mono text-[9px] uppercase tracking-[0.1em] text-dim">
                {portfolioLinks.length} {portfolioLinks.length === 1 ? "activo" : "activos"}
              </span>
            </div>

            {!portfolio ? (
              <div className="mt-5 rounded-2xl border border-gold/20 bg-gold/[0.055] p-4 text-[12.5px] leading-relaxed text-[#e5d2a7]">
                <p className="font-semibold text-[#f4dcaa]">No hay una cuenta activa</p>
                <p className="mt-1">
                  Crea tu primera cuenta en Cuentas para poder registrar operaciones.
                </p>
                <Link href="/cuentas" prefetch={true} onClick={onClose} className="btn-ghost mt-4 px-4">
                  Ir a Cuentas
                </Link>
              </div>
            ) : portfolioLinks.length === 0 ? (
              <div className="mt-5 rounded-2xl border border-gold/20 bg-gold/[0.055] p-4 text-[12.5px] leading-relaxed text-[#e5d2a7]">
                <p className="font-semibold text-[#f4dcaa]">Esta cuenta no tiene activos vinculados</p>
                <p className="mt-1">
                  Edita la cuenta en Cuentas y vincula al menos un activo del catálogo para registrar
                  operaciones.
                </p>
                <Link href="/cuentas" prefetch={true} onClick={onClose} className="btn-ghost mt-4 px-4">
                  Gestionar cuentas
                </Link>
              </div>
            ) : (
              <>
                {originalAssetMissing ? (
                  <div
                    role="status"
                    className="mt-4 flex items-start gap-2.5 rounded-2xl border border-gold/20 bg-gold/[0.055] px-4 py-3 text-[11.5px] leading-relaxed text-[#e5d2a7]"
                  >
                    <TriangleAlert className="mt-0.5 size-4 shrink-0 text-gold" aria-hidden="true" />
                    <p>
                      El activo original de esta operación ya no está vinculado a la cuenta.
                      Elige uno de los activos de la lista para guardar los cambios.
                    </p>
                  </div>
                ) : null}
                {/* Activo */}
                <div className="mt-4">
                  <div className="mb-2 flex items-center justify-between gap-3">
                    <p id="trade-asset-label" className="text-[12.5px] font-semibold text-[#d2ded6]">
                      Activo
                    </p>
                    <span className="text-[10px] text-dim">Solo los vinculados a esta cuenta</span>
                  </div>
                  <div
                    role="group"
                    aria-labelledby="trade-asset-label"
                    className="grid grid-cols-2 gap-2 sm:grid-cols-3"
                  >
                    {portfolioLinks.map((link) => {
                      const selected = link.asset.id === selectedAssetId;
                      const asset = link.asset;

                      return (
                        <button
                          key={link.id}
                          type="button"
                          aria-pressed={selected}
                          disabled={isSaving}
                          onClick={() => selectAsset(asset.id)}
                          className={cn(
                            "min-h-[3.55rem] rounded-2xl border px-3 py-2.5 text-left transition-colors duration-150",
                            "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mint/55 disabled:opacity-50",
                            selected
                              ? "border-mint/45 bg-mint/[0.09]"
                              : "border-line bg-[#080d0a] hover:border-line-strong",
                          )}
                        >
                          <span className="flex items-center justify-between gap-2">
                            <span className="truncate font-mono text-[13px] font-semibold tracking-[0.01em] text-ink">
                              {asset.simbolo}
                            </span>
                            {selected ? (
                              <Check className="size-3.5 shrink-0 text-mint" strokeWidth={2.2} aria-hidden="true" />
                            ) : null}
                          </span>
                          <span className="mt-1 block truncate text-[9.5px] text-dim">
                            {formatRR(asset.rr_objetivo)}
                            {link.activo_en_simulacion ? "" : " · pausado en simulación"}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                  {errors.asset ? <FieldError id="trade-asset-error">{errors.asset}</FieldError> : null}
                </div>

                {/* Fecha operativa */}
                <div className="mt-4">
                  <label
                    htmlFor="trade-date"
                    className="mb-2 block text-[12.5px] font-semibold text-[#d2ded6]"
                  >
                    Fecha operativa
                  </label>
                  <div className="relative">
                    <CalendarDays
                      className="pointer-events-none absolute left-4 top-1/2 size-[17px] -translate-y-1/2 text-dim"
                      strokeWidth={1.8}
                      aria-hidden="true"
                    />
                    <input
                      id="trade-date"
                      name="fecha_operativa"
                      type="date"
                      value={fechaOperativa}
                      onChange={(event) => {
                        setFechaOperativa(event.target.value);
                        clearFieldError("fecha");
                      }}
                      disabled={isSaving}
                      aria-invalid={Boolean(errors.fecha)}
                      aria-describedby={errors.fecha ? "trade-date-error" : "trade-date-hint"}
                      className="field h-[52px] min-h-[52px] pl-11 pr-4 font-mono text-[13px] font-medium"
                    />
                  </div>
                  {errors.fecha ? (
                    <FieldError id="trade-date-error">{errors.fecha}</FieldError>
                  ) : (
                    <p id="trade-date-hint" className="mt-1.5 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[10.5px] leading-relaxed text-dim">
                      <span>
                        {!selectedAsset
                          ? "Elige un activo para calcular la fecha automática."
                          : selectedAsset.desplazamiento_dia === 1
                            ? "Este activo cuenta para el día siguiente."
                            : "Este activo cuenta para el mismo día."}
                      </span>
                      {autoDate ? (
                        <button
                          type="button"
                          onClick={() => {
                            setFechaOperativa(autoDate);
                            clearFieldError("fecha");
                          }}
                          className="font-mono text-mist underline decoration-line-strong underline-offset-2 transition-colors hover:text-mint focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mint/55"
                        >
                          Automática: {formatDateShort(autoDate)} · Bogotá {bogotaNow.time.slice(0, 5)}
                        </button>
                      ) : null}
                    </p>
                  )}
                </div>

                {/* Resultado */}
                <div className="mt-4">
                  <div className="mb-2 flex items-center justify-between gap-3">
                    <p className="text-[12.5px] font-semibold text-[#d2ded6]">Resultado</p>
                    <span className="text-[10px] text-dim">en múltiplos de R</span>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      aria-label={`Usar resultado +${formatButtonR(rrTarget)} R`}
                      aria-pressed={isTargetSelected}
                      disabled={isSaving || rrTarget <= 0}
                      onClick={() => setQuickResult(rrTarget)}
                      className={cn(
                        "flex min-h-[4.3rem] flex-col items-center justify-center gap-1.5 rounded-2xl border px-3 py-3 transition-colors duration-150",
                        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mint/60 disabled:opacity-50",
                        isTargetSelected
                          ? "border-mint/55 bg-mint/[0.15] shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]"
                          : "border-mint/20 bg-mint/[0.065] hover:border-mint/35 hover:bg-mint/[0.1]",
                      )}
                    >
                      <span className="flex items-center gap-1.5 font-mono text-[1.38rem] font-semibold leading-none text-mint">
                        <TrendingUp className="size-4" strokeWidth={2} aria-hidden="true" />
                        +{formatButtonR(rrTarget)}R
                      </span>
                      <span className="text-[9px] font-medium uppercase tracking-[0.1em] text-mint/65">
                        Objetivo del activo
                      </span>
                    </button>

                    <button
                      type="button"
                      aria-label="Usar resultado -1 R"
                      aria-pressed={isLossSelected}
                      disabled={isSaving}
                      onClick={() => setQuickResult(-1)}
                      className={cn(
                        "flex min-h-[4.3rem] flex-col items-center justify-center gap-1.5 rounded-2xl border px-3 py-3 transition-colors duration-150",
                        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral/55 disabled:opacity-50",
                        isLossSelected
                          ? "border-coral/50 bg-coral/[0.14] shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]"
                          : "border-coral/20 bg-coral/[0.06] hover:border-coral/35 hover:bg-coral/[0.09]",
                      )}
                    >
                      <span className="flex items-center gap-1.5 font-mono text-[1.38rem] font-semibold leading-none text-coral">
                        <ArrowDownRight className="size-4" strokeWidth={2} aria-hidden="true" />
                        −1R
                      </span>
                      <span className="text-[9px] font-medium uppercase tracking-[0.1em] text-coral/65">
                        Pérdida completa
                      </span>
                    </button>
                  </div>

                  <div className="relative mt-2.5">
                    <label htmlFor="trade-result" className="sr-only">
                      Otro resultado libre en R
                    </label>
                    <input
                      id="trade-result"
                      name="resultado_r"
                      type="number"
                      inputMode="decimal"
                      step="0.01"
                      value={resultadoR}
                      onChange={(event) => {
                        setResultadoR(event.target.value);
                        clearFieldError("resultado");
                      }}
                      disabled={isSaving}
                      placeholder="Otro resultado: 0.75 o -0.5"
                      aria-invalid={Boolean(errors.resultado)}
                      aria-describedby={errors.resultado ? "trade-result-error" : "trade-result-hint"}
                      className="field h-[52px] min-h-[52px] pl-4 pr-11 font-mono text-[17px] font-semibold"
                    />
                    <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 font-mono text-[13px] text-dim">
                      R
                    </span>
                  </div>

                  {errors.resultado ? (
                    <FieldError id="trade-result-error">{errors.resultado}</FieldError>
                  ) : (
                    <p id="trade-result-hint" className="mt-1.5 text-[10.5px] leading-relaxed text-dim">
                      R:R planificado guardado:{" "}
                      <span className="font-mono text-mist">{formatRR(rrPlanificado)}</span>
                      {" · "}se toma del objetivo del activo.
                    </p>
                  )}
                </div>

                {/* Etiqueta de ejecución */}
                <fieldset className="mt-4">
                  <legend className="mb-2 text-[12.5px] font-semibold text-[#d2ded6]">
                    Ejecución <span className="font-normal text-dim">(opcional)</span>
                  </legend>
                  <div className="flex flex-wrap gap-2">
                    {labelOptions.map((label) => {
                      const selected = etiqueta === label;
                      return (
                        <button
                          key={label}
                          type="button"
                          aria-pressed={selected}
                          disabled={isSaving}
                          onClick={() => setEtiqueta(selected ? null : label)}
                          className={cn(
                            "min-h-10 rounded-full border px-3.5 py-2 text-[11.5px] font-medium transition-colors duration-150",
                            "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mint/55 disabled:opacity-50",
                            selected
                              ? "border-mint/35 bg-mint/[0.1] text-mint"
                              : "border-line bg-[#080d0a] text-mist hover:border-line-strong hover:text-ink",
                          )}
                        >
                          {label}
                        </button>
                      );
                    })}
                  </div>
                  <p className="mt-1.5 text-[10.5px] text-dim">
                    Toca una etiqueta para marcarla; tócala otra vez para quitarla.
                  </p>
                </fieldset>

                {/* Notas */}
                <div className="mt-4">
                  <div className="mb-2 flex items-center justify-between gap-3">
                    <label htmlFor="trade-notes" className="text-[12.5px] font-semibold text-[#d2ded6]">
                      Notas <span className="font-normal text-dim">(opcional)</span>
                    </label>
                    <span className="font-mono text-[9px] text-faint">{notas.length}/600</span>
                  </div>
                  <textarea
                    id="trade-notes"
                    name="notas"
                    rows={2}
                    maxLength={600}
                    value={notas}
                    onChange={(event) => setNotas(event.target.value)}
                    disabled={isSaving}
                    placeholder="¿Qué viste? ¿Cómo gestionaste?…"
                    className="field min-h-[78px] resize-none px-4 py-3 text-[13px] leading-relaxed"
                  />
                </div>
              </>
            )}
          </div>

          <div className="flex shrink-0 flex-col-reverse gap-2.5 border-t border-line bg-[#0a100d] px-5 py-4 sm:flex-row sm:justify-end sm:px-6">
            <button
              type="button"
              onClick={onClose}
              disabled={isSaving}
              className="btn-ghost w-full cursor-pointer px-5 sm:w-auto"
            >
              {canSave ? "Cancelar" : "Cerrar"}
            </button>
            {canSave ? (
              <button
                type="submit"
                disabled={isSaving}
                className="btn-primary w-full cursor-pointer px-5 sm:w-auto"
              >
                {isSaving ? (
                  <>
                    <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
                    Guardando…
                  </>
                ) : (
                  <>
                    <Check className="size-4" strokeWidth={2.2} aria-hidden="true" />
                    {isEdit ? "Guardar cambios" : "Registrar operación"}
                  </>
                )}
              </button>
            ) : null}
          </div>
        </form>
      </div>
    </dialog>
  );
}
