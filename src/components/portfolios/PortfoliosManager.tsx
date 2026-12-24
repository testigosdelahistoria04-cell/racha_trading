"use client";

import {
  ArrowDownRight,
  Check,
  Info,
  Layers,
  LoaderCircle,
  Pencil,
  Percent,
  Plus,
  ShieldCheck,
  Trash2,
  TriangleAlert,
  WalletCards,
  X,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { PageHeader } from "@/components/ui/PageHeader";
import { useModalDialog } from "@/components/ui/useModalDialog";
import { WorkspaceErrorState } from "@/components/ui/WorkspaceErrorState";
import type { WorkspaceError } from "@/lib/data/workspace";
import {
  cn,
  formatCurrency,
  formatDateLong,
  formatPercent,
  formatRR,
} from "@/lib/format";
import { writeClientActivePortfolioCookie } from "@/lib/portfolio/active";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import type { Asset, Portfolio, PortfolioAssetLink } from "@/types/trading";

type PortfoliosManagerProps = {
  portfolios: Portfolio[];
  assets: Asset[];
  links: PortfolioAssetLink[];
  activePortfolioId: string | null;
  loadError: WorkspaceError | null;
};

type PortfolioFormState = {
  nombre: string;
  capital_base: string;
  riesgo_pct: string;
  interes_compuesto: "si" | "no";
  moneda: string;
  max_daily_dd_pct: string;
  max_total_dd_pct: string;
  tipo_dd_total: "estatico" | "trailing";
  linkedAssetIds: number[];
};

type FormErrors = Partial<
  Record<
    | "nombre"
    | "capital_base"
    | "riesgo_pct"
    | "moneda"
    | "max_daily_dd_pct"
    | "max_total_dd_pct"
    | "form",
    string
  >
>;

type ModalState =
  | { mode: "create" }
  | { mode: "edit"; portfolio: Portfolio }
  | { mode: "delete"; portfolio: Portfolio }
  | null;

const PORTFOLIO_COLUMNS =
  "id, nombre, capital_base, riesgo_por_operacion, interes_compuesto, moneda, max_daily_dd_pct, max_total_dd_pct, tipo_dd_total, created_at";

function sortAssets(assets: readonly Asset[]): Asset[] {
  return [...assets].sort(
    (a, b) =>
      a.orden_intradia - b.orden_intradia ||
      a.simbolo.localeCompare(b.simbolo) ||
      a.id - b.id,
  );
}

function parseDecimal(value: string): number {
  return Number(value.trim().replace(",", "."));
}

function percentInputFromFraction(fraction: number): string {
  const pct = fraction * 100;
  return String(Number(pct.toFixed(3)));
}

function emptyForm(assets: readonly Asset[]): PortfolioFormState {
  return {
    nombre: "",
    capital_base: "1000",
    riesgo_pct: "1",
    interes_compuesto: "si",
    moneda: "USD",
    max_daily_dd_pct: "",
    max_total_dd_pct: "",
    tipo_dd_total: "estatico",
    linkedAssetIds: sortAssets(assets).map((asset) => asset.id),
  };
}

function formFromPortfolio(portfolio: Portfolio, links: readonly PortfolioAssetLink[]): PortfolioFormState {
  return {
    nombre: portfolio.nombre,
    capital_base: String(portfolio.capital_base),
    riesgo_pct: percentInputFromFraction(portfolio.riesgo_por_operacion),
    interes_compuesto: portfolio.interes_compuesto ? "si" : "no",
    moneda: portfolio.moneda,
    max_daily_dd_pct: portfolio.max_daily_dd_pct === null ? "" : String(portfolio.max_daily_dd_pct),
    max_total_dd_pct: portfolio.max_total_dd_pct === null ? "" : String(portfolio.max_total_dd_pct),
    tipo_dd_total: portfolio.tipo_dd_total === "trailing" ? "trailing" : "estatico",
    linkedAssetIds: links
      .filter((link) => link.portfolio_id === portfolio.id)
      .map((link) => link.asset_id),
  };
}

function describePortfolioError(error: { code?: string | null; message?: string | null }): FormErrors {
  const code = error.code ?? "";
  const message = (error.message ?? "").toLowerCase();

  if (code === "23505" || message.includes("duplicate key") || message.includes("portfolios_user_nombre_key")) {
    return { nombre: "Ya tienes una cuenta con ese nombre. Elige otro." };
  }

  if (code === "23514" || message.includes("check constraint")) {
    return {
      form: "Algún valor no cumple las reglas de la cuenta. Revisa capital, riesgo, moneda y límites de drawdown.",
    };
  }

  if (
    code === "42501" ||
    code === "PGRST301" ||
    message.includes("row-level security") ||
    message.includes("permission denied") ||
    message.includes("not permitted")
  ) {
    return { form: "No tienes permiso para modificar esta cuenta. Vuelve a iniciar sesión e inténtalo de nuevo." };
  }

  if (code === "23503" || message.includes("foreign key")) {
    return { form: "Uno de los activos ya no existe. Recarga la página e inténtalo de nuevo." };
  }

  console.error("[racha] Error guardando cuenta:", code, error.message);
  return { form: "No pudimos guardar la cuenta. Revisa tu conexión e inténtalo de nuevo." };
}

function describeDeleteError(error: { code?: string | null; message?: string | null }): string {
  const code = error.code ?? "";
  const message = (error.message ?? "").toLowerCase();

  if (
    code === "42501" ||
    code === "PGRST301" ||
    message.includes("row-level security") ||
    message.includes("permission denied") ||
    message.includes("not permitted")
  ) {
    return "No tienes permiso para eliminar esta cuenta.";
  }

  console.error("[racha] Error eliminando cuenta:", code, error.message);
  return "No pudimos eliminar la cuenta. Revisa tu conexión e inténtalo de nuevo.";
}

function FieldError({ id, children }: { id: string; children: ReactNode }) {
  return (
    <p id={id} role="alert" className="mt-1.5 flex items-start gap-1.5 text-[11px] leading-relaxed text-coral">
      <TriangleAlert className="mt-0.5 size-3 shrink-0" aria-hidden="true" />
      <span>{children}</span>
    </p>
  );
}

function splitFieldIds(assets: readonly Asset[], linkedIds: readonly number[]) {
  const selected = new Set(linkedIds);
  return assets.filter((asset) => selected.has(asset.id)).map((asset) => asset.id);
}

/**
 * Gestión completa de portafolios: alta, edición y borrado con confirmación.
 * Las escrituras van directas a Supabase con la sesión del usuario y RLS.
 */
export function PortfoliosManager({
  portfolios,
  assets,
  links,
  activePortfolioId,
  loadError,
}: PortfoliosManagerProps) {
  const router = useRouter();
  const sortedAssets = sortAssets(assets);

  const [modal, setModal] = useState<ModalState>(null);
  const [form, setForm] = useState<PortfolioFormState>(() => emptyForm(assets));
  const [errors, setErrors] = useState<FormErrors>({});
  const [isSaving, setIsSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const dialogRef = useModalDialog(modal !== null);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), 4800);
    return () => window.clearTimeout(timer);
  }, [notice]);

  function openCreate() {
    setForm(emptyForm(sortedAssets));
    setErrors({});
    setNotice(null);
    setModal({ mode: "create" });
  }

  function openEdit(portfolio: Portfolio) {
    setForm(formFromPortfolio(portfolio, links));
    setErrors({});
    setNotice(null);
    setModal({ mode: "edit", portfolio });
  }

  function openDelete(portfolio: Portfolio) {
    setForm(emptyForm(sortedAssets));
    setErrors({});
    setNotice(null);
    setModal({ mode: "delete", portfolio });
  }

  function closeModal() {
    if (isSaving) return;
    setModal(null);
  }

  function updateField<K extends keyof PortfolioFormState>(
    field: K,
    value: PortfolioFormState[K],
  ) {
    setForm((current) => ({ ...current, [field]: value }));
    setErrors((current) => {
      const key = field as keyof FormErrors;
      if (!current[key] && !current.form) return current;
      const next = { ...current };
      delete next[key];
      delete next.form;
      return next;
    });
  }

  function toggleAsset(assetId: number) {
    setForm((current) => {
      const has = current.linkedAssetIds.includes(assetId);
      return {
        ...current,
        linkedAssetIds: has
          ? current.linkedAssetIds.filter((id) => id !== assetId)
          : [...current.linkedAssetIds, assetId],
      };
    });
    setErrors((current) => {
      if (!current.form) return current;
      const next = { ...current };
      delete next.form;
      return next;
    });
  }

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!modal || modal.mode === "delete" || isSaving) return;

    const nextErrors: FormErrors = {};
    const cleanName = form.nombre.trim();

    if (!cleanName) {
      nextErrors.nombre = "Escribe un nombre para la cuenta.";
    } else if (cleanName.length > 80) {
      nextErrors.nombre = "El nombre admite como máximo 80 caracteres.";
    }

    const capital = parseDecimal(form.capital_base);
    const roundedCapital = Math.round(capital * 100) / 100;
    if (
      !form.capital_base.trim() ||
      !Number.isFinite(capital) ||
      roundedCapital <= 0
    ) {
      nextErrors.capital_base = "El capital base debe ser mayor que 0.";
    } else if (roundedCapital > 999_999_999_999.99) {
      nextErrors.capital_base = "El capital base es demasiado grande.";
    }

    const riskPct = parseDecimal(form.riesgo_pct);
    let riskFraction = 0;
    if (
      !form.riesgo_pct.trim() ||
      !Number.isFinite(riskPct) ||
      riskPct <= 0 ||
      riskPct > 100
    ) {
      nextErrors.riesgo_pct = "Escribe un porcentaje mayor que 0 y hasta 100. Ejemplo: 1 para 1 %.";
    } else {
      riskFraction = Math.round((riskPct / 100) * 100000) / 100000;
      if (riskFraction <= 0) {
        nextErrors.riesgo_pct = "El riesgo es demasiado pequeño. Usa al menos 0,001 %.";
      }
    }

    const currency = form.moneda.trim().toUpperCase();
    if (!/^[A-Z]{3}$/.test(currency)) {
      nextErrors.moneda = "Usa un código de 3 letras. Ejemplo: USD.";
    }

    const parseOptionalLimit = (
      raw: string,
      field: "max_daily_dd_pct" | "max_total_dd_pct",
    ): number | null => {
      if (!raw.trim()) return null;
      const parsed = parseDecimal(raw);
      if (!Number.isFinite(parsed) || parsed <= 0 || parsed > 100) {
        nextErrors[field] = "Escribe un porcentaje mayor que 0 y hasta 100, o déjalo vacío.";
        return null;
      }
      return Math.round(parsed * 100) / 100;
    };

    const maxDaily = parseOptionalLimit(form.max_daily_dd_pct, "max_daily_dd_pct");
    const maxTotal = parseOptionalLimit(form.max_total_dd_pct, "max_total_dd_pct");

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    const payload = {
      nombre: cleanName,
      capital_base: roundedCapital,
      riesgo_por_operacion: riskFraction,
      interes_compuesto: form.interes_compuesto === "si",
      moneda: currency,
      max_daily_dd_pct: maxDaily,
      max_total_dd_pct: maxTotal,
      tipo_dd_total: form.tipo_dd_total === "trailing" ? ("trailing" as const) : ("estatico" as const),
    };
    const selectedAssetIds = splitFieldIds(sortedAssets, form.linkedAssetIds);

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

      if (modal.mode === "create") {
        const { data: created, error: createError } = await supabase
          .from("portfolios")
          .insert(payload)
          .select(PORTFOLIO_COLUMNS)
          .single();

        if (createError) {
          setErrors(describePortfolioError(createError));
          return;
        }

        const createdPortfolio = created as Portfolio | null;
        if (!createdPortfolio?.id) {
          setErrors({ form: "Supabase no devolvió la cuenta creada. Recarga la página para ver el resultado." });
          return;
        }

        if (selectedAssetIds.length > 0) {
          const { error: linkError } = await supabase.from("portfolio_assets").insert(
            selectedAssetIds.map((assetId) => ({
              portfolio_id: createdPortfolio.id,
              asset_id: assetId,
              activo_en_simulacion: true,
            })),
          );

          if (linkError) {
            const { error: rollbackError } = await supabase
              .from("portfolios")
              .delete()
              .eq("id", createdPortfolio.id);
            router.refresh();
            setErrors({
              form:
                !rollbackError
                  ? "No se pudieron vincular los activos, así que la cuenta no se creó. Inténtalo de nuevo."
                  : "La cuenta se creó, pero no se pudieron vincular los activos. Búscala en la lista y edítala para completarla.",
            });
            return;
          }
        }

        writeClientActivePortfolioCookie(createdPortfolio.id);
        setNotice(`«${cleanName}» se creó y quedó como cuenta activa.`);
        setModal(null);
        router.refresh();
        return;
      }

      const editing = modal.portfolio;
      const { error: updateError } = await supabase
        .from("portfolios")
        .update(payload)
        .eq("id", editing.id);

      if (updateError) {
        setErrors(describePortfolioError(updateError));
        return;
      }

      const existingLinks = links.filter((link) => link.portfolio_id === editing.id);
      const existingIds = new Set(existingLinks.map((link) => link.asset_id));
      const wantedIds = new Set(selectedAssetIds);
      const removeIds = existingLinks
        .filter((link) => !wantedIds.has(link.asset_id))
        .map((link) => link.id);
      const addAssetIds = selectedAssetIds.filter((assetId) => !existingIds.has(assetId));

      let linkSyncError: { code?: string | null; message?: string | null } | null = null;

      if (removeIds.length > 0) {
        const { error } = await supabase
          .from("portfolio_assets")
          .delete()
          .in("id", removeIds);
        if (error) linkSyncError = error;
      }

      if (!linkSyncError && addAssetIds.length > 0) {
        const { error } = await supabase.from("portfolio_assets").insert(
          addAssetIds.map((assetId) => ({
            portfolio_id: editing.id,
            asset_id: assetId,
            activo_en_simulacion: true,
          })),
        );
        if (error) linkSyncError = error;
      }

      if (linkSyncError) {
        router.refresh();
        setErrors({
          form: "Los datos de la cuenta se guardaron, pero no se pudieron actualizar todos los activos vinculados. Vuelve a intentarlo para completar el cambio.",
        });
        return;
      }

      setNotice(`«${cleanName}» actualizada.`);
      setModal(null);
      router.refresh();
    } catch (caught) {
      console.error("[racha] Error inesperado guardando cuenta:", caught);
      setErrors({
        form: "No pudimos conectar con Supabase. Revisa tu conexión e inténtalo de nuevo.",
      });
    } finally {
      setIsSaving(false);
    }
  }

  async function handleDelete() {
    if (!modal || modal.mode !== "delete" || isSaving) return;

    const target = modal.portfolio;
    setErrors({});
    setIsSaving(true);

    try {
      const supabase = getSupabaseBrowserClient();
      if (!supabase) {
        setErrors({ form: "Supabase no está configurado. Completa .env.local y reinicia la app." });
        return;
      }

      const { data, error } = await supabase
        .from("portfolios")
        .delete()
        .eq("id", target.id)
        .select("id");

      if (error) {
        setErrors({ form: describeDeleteError(error) });
        return;
      }

      if (!data || data.length === 0) {
        setErrors({ form: "La cuenta ya no existe. Cierra el diálogo y recarga la página." });
        return;
      }

      if (activePortfolioId === target.id) {
        const remaining = portfolios.filter((portfolio) => portfolio.id !== target.id);
        writeClientActivePortfolioCookie(remaining[0]?.id ?? null);
      }

      setNotice(`La cuenta «${target.nombre}» se eliminó.`);
      setModal(null);
      router.refresh();
    } catch (caught) {
      console.error("[racha] Error inesperado eliminando cuenta:", caught);
      setErrors({
        form: "No pudimos conectar con Supabase. Revisa tu conexión e inténtalo de nuevo.",
      });
    } finally {
      setIsSaving(false);
    }
  }

  const trigger = !loadError ? (
    <button
      type="button"
      onClick={openCreate}
      className="btn-primary w-full cursor-pointer px-5 sm:w-auto"
    >
      <Plus className="size-[17px]" strokeWidth={2.2} aria-hidden="true" />
      Nueva cuenta
    </button>
  ) : undefined;

  return (
    <div className="pb-1">
      <PageHeader
        eyebrow="Portafolios"
        title={
          <>
            Tus cuentas. <span className="text-mint">Tus reglas.</span>
          </>
        }
        description="Cada cuenta conserva su capital base, su riesgo por operación y sus límites de drawdown. Nada se mezcla."
        action={trigger}
      />

      {loadError ? (
        <div className="mt-7">
          <WorkspaceErrorState error={loadError} />
        </div>
      ) : (
        <>
          {notice ? (
            <div
              role="status"
              aria-live="polite"
              className="rise mt-5 flex items-start gap-2.5 rounded-2xl border border-mint/15 bg-mint/[0.05] px-4 py-3 text-[12.5px] leading-relaxed text-mint/90"
            >
              <Check className="mt-0.5 size-4 shrink-0" strokeWidth={2} aria-hidden="true" />
              <p>{notice}</p>
            </div>
          ) : null}

          {portfolios.length === 0 ? (
            <section className="surface-card mt-6 p-6 sm:p-8" aria-labelledby="accounts-empty-title">
              <span className="flex size-12 items-center justify-center rounded-2xl border border-mint/15 bg-mint/[0.05] text-mint/85">
                <WalletCards className="size-5" strokeWidth={1.7} aria-hidden="true" />
              </span>
              <h2
                id="accounts-empty-title"
                className="mt-5 text-[21px] font-semibold tracking-[-0.035em] text-ink"
              >
                Aún no tienes cuentas
              </h2>
              <p className="mt-2 max-w-xl text-sm leading-relaxed text-mist">
                Crea tu primera cuenta con «Nueva cuenta». Define su capital, su riesgo por
                operación y los activos que pertenecen a ella.
              </p>
              <button type="button" onClick={openCreate} className="btn-ghost mt-5 cursor-pointer px-4">
                <Plus className="size-4" aria-hidden="true" />
                Crear primera cuenta
              </button>
            </section>
          ) : (
            <div className="mt-6 grid items-start gap-4 sm:mt-7 xl:grid-cols-2 xl:gap-5">
              {portfolios.map((portfolio, index) => {
                const portfolioLinks = links
                  .filter((link) => link.portfolio_id === portfolio.id)
                  .sort((a, b) => a.asset.orden_intradia - b.asset.orden_intradia);
                const titleId = `portfolio-${portfolio.id}`;
                const ddTypeLabel = portfolio.tipo_dd_total === "trailing" ? "Trailing" : "Estático";
                const isActive = portfolio.id === activePortfolioId;

                return (
                  <article
                    key={portfolio.id}
                    className="surface-card rise-late overflow-hidden"
                    aria-labelledby={titleId}
                  >
                    <div className="hairline-top" aria-hidden="true" />

                    <div className="p-5 sm:p-6">
                      <div className="flex items-start justify-between gap-2 sm:gap-3">
                        <div className="flex min-w-0 flex-1 items-start gap-3 sm:gap-3.5">
                          <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl border border-mint/15 bg-mint/[0.05] text-mint/85">
                            <WalletCards className="size-[19px]" strokeWidth={1.75} aria-hidden="true" />
                          </span>
                          <div className="min-w-0">
                            <p className="eyebrow whitespace-nowrap text-faint">
                              Cuenta {String(index + 1).padStart(2, "0")}
                            </p>
                            <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1.5">
                              <h2
                                id={titleId}
                                className="min-w-0 max-w-full truncate text-[20px] font-semibold tracking-[-0.035em] text-ink sm:text-[21px]"
                                title={portfolio.nombre}
                              >
                                {portfolio.nombre}
                              </h2>
                              {isActive ? (
                                <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-mint/15 bg-mint/[0.05] px-2.5 py-1 font-mono text-[9px] font-medium uppercase tracking-[0.12em] text-mint/85">
                                  <span className="size-1.5 rounded-full bg-mint" aria-hidden="true" />
                                  Activa
                                </span>
                              ) : null}
                            </div>
                            <p className="mt-1 text-[11px] leading-relaxed text-dim">
                              Creada el {formatDateLong(portfolio.created_at.slice(0, 10))}
                            </p>
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center">
                          <button
                            type="button"
                            onClick={() => openEdit(portfolio)}
                            aria-label={`Editar cuenta ${portfolio.nombre}`}
                            title="Editar cuenta"
                            className="inline-flex size-10 items-center justify-center rounded-xl text-dim transition-colors duration-150 hover:bg-mint/[0.07] hover:text-mint focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mint/55"
                          >
                            <Pencil className="size-[15px]" strokeWidth={1.85} aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openDelete(portfolio)}
                            aria-label={`Eliminar cuenta ${portfolio.nombre}`}
                            title="Eliminar cuenta"
                            className="inline-flex size-10 items-center justify-center rounded-xl text-dim transition-colors duration-150 hover:bg-coral/[0.08] hover:text-[#ffb5aa] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral/55"
                          >
                            <Trash2 className="size-[15px]" strokeWidth={1.85} aria-hidden="true" />
                          </button>
                        </div>
                      </div>

                      <dl className="mt-5 grid grid-cols-1 divide-y divide-line overflow-hidden rounded-2xl border border-line bg-[#080d0a] sm:grid-cols-3 sm:divide-x sm:divide-y-0">
                        <div className="flex items-center justify-between gap-3 px-4 py-3 sm:block sm:py-4">
                          <dt className="text-[10.5px] font-medium text-dim">Capital base</dt>
                          <dd className="whitespace-nowrap font-mono text-[15px] font-medium tracking-[-0.035em] text-ink tabular-nums sm:mt-1.5 sm:text-[17px]">
                            {formatCurrency(portfolio.capital_base, portfolio.moneda)}
                          </dd>
                        </div>
                        <div className="flex items-center justify-between gap-3 px-4 py-3 sm:block sm:py-4">
                          <dt className="text-[10.5px] font-medium text-dim">Riesgo por operación</dt>
                          <dd className="whitespace-nowrap font-mono text-[15px] font-medium tracking-[-0.035em] text-ink tabular-nums sm:mt-1.5 sm:text-[17px]">
                            {formatPercent(portfolio.riesgo_por_operacion, {
                              fraction: true,
                              decimals: 2,
                            })}
                          </dd>
                        </div>
                        <div className="flex items-center justify-between gap-3 px-4 py-3 sm:block sm:py-4">
                          <dt className="text-[10.5px] font-medium text-dim">Moneda</dt>
                          <dd className="font-mono text-[15px] font-medium uppercase tracking-[0.06em] text-ink sm:mt-1.5 sm:text-[17px]">
                            {portfolio.moneda}
                          </dd>
                        </div>
                      </dl>

                      <dl className="mt-5 space-y-3.5">
                        <div className="flex items-center justify-between gap-4">
                          <dt className="flex items-center gap-2.5 text-[12.5px] text-mist">
                            <span className="flex size-6 items-center justify-center rounded-lg border border-line bg-white/[0.02] text-mint/75">
                              <Layers className="size-[12px]" strokeWidth={1.9} aria-hidden="true" />
                            </span>
                            Interés compuesto
                          </dt>
                          <dd
                            className={cn(
                              "inline-flex items-center gap-1.5 text-[12px] font-medium",
                              portfolio.interes_compuesto ? "text-ink" : "text-mist",
                            )}
                          >
                            <span
                              className={cn(
                                "size-1.5 rounded-full",
                                portfolio.interes_compuesto ? "bg-mint" : "bg-faint",
                              )}
                              aria-hidden="true"
                            />
                            {portfolio.interes_compuesto ? "Activado" : "Desactivado"}
                          </dd>
                        </div>

                        <div className="flex items-center justify-between gap-4">
                          <dt className="flex items-center gap-2.5 text-[12.5px] text-mist">
                            <span className="flex size-6 items-center justify-center rounded-lg border border-line bg-white/[0.02] text-mint/75">
                              <Percent className="size-[12px]" strokeWidth={1.9} aria-hidden="true" />
                            </span>
                            Drawdown diario máximo
                          </dt>
                          <dd
                            className={cn(
                              "text-[12px] font-medium",
                              portfolio.max_daily_dd_pct === null
                                ? "text-mist"
                                : "font-mono text-ink tabular-nums",
                            )}
                          >
                            {portfolio.max_daily_dd_pct === null
                              ? "Sin definir"
                              : formatPercent(portfolio.max_daily_dd_pct, {
                                  decimals: portfolio.max_daily_dd_pct % 1 === 0 ? 0 : 2,
                                })}
                          </dd>
                        </div>

                        <div className="flex items-center justify-between gap-4">
                          <dt className="flex items-center gap-2.5 text-[12.5px] text-mist">
                            <span className="flex size-6 items-center justify-center rounded-lg border border-line bg-white/[0.02] text-mint/75">
                              <ArrowDownRight className="size-[12px]" strokeWidth={1.9} aria-hidden="true" />
                            </span>
                            Drawdown total máximo
                          </dt>
                          <dd className="flex flex-wrap items-center justify-end gap-2 text-[12px] font-medium">
                            <span
                              className={cn(
                                portfolio.max_total_dd_pct === null
                                  ? "text-mist"
                                  : "font-mono text-ink tabular-nums",
                              )}
                            >
                              {portfolio.max_total_dd_pct === null
                                ? "Sin definir"
                                : formatPercent(portfolio.max_total_dd_pct, {
                                    decimals: portfolio.max_total_dd_pct % 1 === 0 ? 0 : 2,
                                  })}
                            </span>
                            <span className="rounded-md border border-line bg-white/[0.025] px-1.5 py-0.5 font-mono text-[9px] font-medium uppercase tracking-[0.1em] text-dim">
                              {ddTypeLabel}
                            </span>
                          </dd>
                        </div>
                      </dl>

                      <div className="mt-5 border-t border-line pt-5">
                        <div className="flex items-center justify-between gap-3">
                          <p className="eyebrow text-faint">Activos vinculados</p>
                          <span className="text-[10.5px] text-dim">
                            {portfolioLinks.length} {portfolioLinks.length === 1 ? "activo" : "activos"}
                          </span>
                        </div>

                        {portfolioLinks.length > 0 ? (
                          <ul className="mt-3 flex flex-wrap gap-2">
                            {portfolioLinks.map((link) => (
                              <li key={link.id}>
                                <span
                                  title={`${link.asset.simbolo} · R:R objetivo ${formatRR(link.asset.rr_objetivo)}${
                                    link.activo_en_simulacion ? "" : " · fuera de simulación"
                                  }`}
                                  className={cn(
                                    "inline-flex items-center gap-2 rounded-full border px-3 py-1.5 font-mono text-[11px] font-medium",
                                    link.activo_en_simulacion
                                      ? "border-line bg-white/[0.025] text-ink"
                                      : "border-line bg-transparent text-dim",
                                  )}
                                >
                                  <span
                                    className={cn(
                                      "size-1.5 rounded-full",
                                      link.activo_en_simulacion ? "bg-mint" : "bg-faint",
                                    )}
                                    aria-hidden="true"
                                  />
                                  {link.asset.simbolo}
                                  {!link.activo_en_simulacion ? (
                                    <span className="font-sans text-[9px] font-medium uppercase tracking-[0.09em] text-gold/65">
                                      Pausado
                                    </span>
                                  ) : null}
                                </span>
                              </li>
                            ))}
                          </ul>
                        ) : (
                          <p className="mt-3 text-xs text-dim">
                            Sin activos vinculados. Edita la cuenta para añadir alguno.
                          </p>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}

              <aside className="surface-card hidden overflow-hidden p-5 sm:p-6 xl:block">
                <div className="flex items-center gap-2.5">
                  <ShieldCheck className="size-4 text-mint/80" aria-hidden="true" />
                  <p className="eyebrow text-mint/75">Aislamiento por usuario</p>
                </div>
                <h2 className="mt-3 text-[18px] font-semibold tracking-[-0.03em] text-ink">
                  Tus reglas, solo tuyas.
                </h2>
                <p className="mt-2 text-[13px] leading-[1.75] text-mist">
                  El esquema admite varias cuentas por usuario. Cada portafolio, vínculo y
                  operación está protegido con Row Level Security: la base de datos solo devuelve
                  las filas que pertenecen a tu sesión.
                </p>
                <div className="mt-5 rounded-[16px] border border-line bg-[#080d0a] px-4 py-3.5">
                  <p className="font-mono text-[9px] font-medium uppercase tracking-[0.15em] text-faint">
                    Cómo se lee una cuenta
                  </p>
                  <ul className="mt-3 space-y-2.5 text-[12px] leading-relaxed text-mist">
                    <li className="flex gap-2.5">
                      <span className="mt-[7px] size-1 shrink-0 rounded-full bg-mint/70" aria-hidden="true" />
                      <span>El riesgo se guarda como fracción: 0,01 es 1 %.</span>
                    </li>
                    <li className="flex gap-2.5">
                      <span className="mt-[7px] size-1 shrink-0 rounded-full bg-mint/70" aria-hidden="true" />
                      <span>Un límite de drawdown vacío significa «sin definir».</span>
                    </li>
                    <li className="flex gap-2.5">
                      <span className="mt-[7px] size-1 shrink-0 rounded-full bg-mint/70" aria-hidden="true" />
                      <span>Los activos pausados no participan en la simulación.</span>
                    </li>
                  </ul>
                </div>
                <p className="mt-4 flex items-start gap-2 text-[10.5px] leading-relaxed text-dim">
                  <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
                  <span>
                    Al eliminar una cuenta se borran también sus vínculos y todas sus operaciones.
                    Esta acción no se puede deshacer.
                  </span>
                </p>
              </aside>
            </div>
          )}

          <dialog
            ref={dialogRef}
            aria-labelledby="portfolio-dialog-title"
            className="asset-dialog m-auto max-h-none w-[calc(100%-1rem)] max-w-[600px] overflow-hidden rounded-[26px] border border-line bg-[#0a100d] p-0 text-ink shadow-[0_32px_90px_-24px_rgba(0,0,0,0.95)] sm:w-[calc(100%-2rem)]"
            onClose={() => {
              if (!isSaving) setModal(null);
            }}
            onCancel={(event) => {
              if (isSaving) event.preventDefault();
            }}
            onClick={(event) => {
              if (event.target === event.currentTarget && !isSaving) setModal(null);
            }}
          >
            {modal?.mode === "delete" ? (
              <div className="p-5 sm:p-6">
                <div className="flex items-start justify-between gap-4">
                  <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl border border-coral/20 bg-coral/[0.08] text-coral">
                    <Trash2 className="size-[19px]" strokeWidth={1.8} aria-hidden="true" />
                  </span>
                  <button
                    type="button"
                    onClick={closeModal}
                    disabled={isSaving}
                    aria-label="Cerrar confirmación de borrado de cuenta"
                    className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl text-dim transition-colors hover:bg-white/[0.04] hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mint/55 disabled:opacity-40"
                  >
                    <X className="size-[18px]" strokeWidth={1.8} aria-hidden="true" />
                  </button>
                </div>

                <p className="eyebrow mt-4 text-coral/80">Eliminar cuenta</p>
                <h2
                  id="portfolio-dialog-title"
                  className="mt-2 text-[23px] font-semibold leading-tight tracking-[-0.04em] text-ink"
                >
                  ¿Eliminar «{modal.portfolio.nombre}»?
                </h2>
                <p className="mt-2 text-[12.5px] leading-[1.75] text-mist">
                  Se eliminarán también los vínculos con activos y <strong className="font-semibold text-ink">todas las operaciones</strong>{" "}
                  de esta cuenta. El resto de cuentas no se toca. Esta acción no se puede deshacer.
                </p>

                <div className="surface-inset mt-4 flex items-center justify-between gap-4 px-4 py-3">
                  <div className="min-w-0">
                    <p className="truncate text-[13px] font-semibold text-ink">{modal.portfolio.nombre}</p>
                    <p className="mt-1 text-[10.5px] text-dim">
                      {modal.portfolio.moneda} · riesgo{" "}
                      {formatPercent(modal.portfolio.riesgo_por_operacion, { fraction: true, decimals: 2 })}
                    </p>
                  </div>
                  <p className="shrink-0 font-mono text-[14px] font-medium text-ink tabular-nums">
                    {formatCurrency(modal.portfolio.capital_base, modal.portfolio.moneda)}
                  </p>
                </div>

                {errors.form ? (
                  <div
                    role="alert"
                    className="mt-4 flex items-start gap-2.5 rounded-2xl border border-coral/20 bg-coral/[0.065] px-4 py-3 text-[12px] leading-relaxed text-[#ffc1b8]"
                  >
                    <TriangleAlert className="mt-0.5 size-4 shrink-0 text-coral" aria-hidden="true" />
                    <p>{errors.form}</p>
                  </div>
                ) : null}

                <div className="mt-5 flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
                  <button
                    type="button"
                    onClick={closeModal}
                    disabled={isSaving}
                    className="btn-ghost w-full cursor-pointer px-5 sm:w-auto"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    onClick={handleDelete}
                    disabled={isSaving}
                    className="inline-flex min-h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-[14px] border border-coral/30 bg-coral/[0.12] px-5 text-[13.5px] font-bold text-[#ffc1b8] transition-colors duration-150 hover:border-coral/45 hover:bg-coral/[0.17] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral/55 disabled:cursor-wait disabled:opacity-55 sm:w-auto"
                  >
                    {isSaving ? (
                      <>
                        <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
                        Eliminando…
                      </>
                    ) : (
                      <>
                        <Trash2 className="size-4" strokeWidth={1.9} aria-hidden="true" />
                        Eliminar cuenta
                      </>
                    )}
                  </button>
                </div>
              </div>
            ) : modal ? (
              <div className="flex max-h-[calc(100dvh-1.5rem)] flex-col sm:max-h-[min(92dvh,880px)]">
                <div className="flex shrink-0 items-start justify-between gap-4 border-b border-line px-5 py-4 sm:px-6 sm:py-5">
                  <div>
                    <p className="eyebrow text-mint/75">
                      {modal.mode === "edit" ? "Editar cuenta" : "Nueva cuenta"}
                    </p>
                    <h2
                      id="portfolio-dialog-title"
                      className="mt-1.5 text-[22px] font-semibold leading-tight tracking-[-0.04em] text-ink"
                    >
                      {modal.mode === "edit" ? `Ajusta ${modal.portfolio.nombre}` : "Abre una nueva cuenta"}
                    </h2>
                    <p className="mt-1 text-[12px] leading-relaxed text-mist">
                      Capital, riesgo, reglas de drawdown y activos que pertenecen a esta cuenta.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={closeModal}
                    disabled={isSaving}
                    aria-label="Cerrar formulario de cuenta"
                    className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl text-dim transition-colors hover:bg-white/[0.04] hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mint/55 disabled:opacity-40"
                  >
                    <X className="size-[18px]" strokeWidth={1.8} aria-hidden="true" />
                  </button>
                </div>

                <form onSubmit={handleSave} noValidate className="flex min-h-0 flex-1 flex-col">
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

                    <div>
                      <label htmlFor="pf-name" className="mb-2 block text-[12.5px] font-semibold text-[#d2ded6]">
                        Nombre
                      </label>
                      <input
                        id="pf-name"
                        name="nombre"
                        type="text"
                        value={form.nombre}
                        onChange={(event) => updateField("nombre", event.target.value)}
                        maxLength={80}
                        autoComplete="off"
                        placeholder="Cuenta Fondo"
                        disabled={isSaving}
                        aria-invalid={Boolean(errors.nombre)}
                        aria-describedby={errors.nombre ? "pf-name-error" : undefined}
                        className="field h-[52px] min-h-[52px] px-4 text-[14px]"
                      />
                      {errors.nombre ? <FieldError id="pf-name-error">{errors.nombre}</FieldError> : null}
                    </div>

                    <div className="mt-4 grid grid-cols-2 gap-3 sm:gap-4">
                      <div>
                        <label htmlFor="pf-capital" className="mb-2 block text-[12.5px] font-semibold text-[#d2ded6]">
                          Capital base
                        </label>
                        <input
                          id="pf-capital"
                          name="capital_base"
                          type="number"
                          inputMode="decimal"
                          min="0.01"
                          step="0.01"
                          value={form.capital_base}
                          onChange={(event) => updateField("capital_base", event.target.value)}
                          disabled={isSaving}
                          aria-invalid={Boolean(errors.capital_base)}
                          aria-describedby={errors.capital_base ? "pf-capital-error" : "pf-capital-hint"}
                          className="field h-[52px] min-h-[52px] px-4 font-mono text-[14px] font-medium"
                        />
                        {errors.capital_base ? (
                          <FieldError id="pf-capital-error">{errors.capital_base}</FieldError>
                        ) : (
                          <p id="pf-capital-hint" className="mt-1.5 text-[10.5px] leading-relaxed text-dim">
                            En la moneda de la cuenta.
                          </p>
                        )}
                      </div>

                      <div>
                        <label htmlFor="pf-risk" className="mb-2 block text-[12.5px] font-semibold text-[#d2ded6]">
                          Riesgo por operación
                        </label>
                        <div className="relative">
                          <input
                            id="pf-risk"
                            name="riesgo_pct"
                            type="number"
                            inputMode="decimal"
                            min="0.001"
                            max="100"
                            step="0.01"
                            value={form.riesgo_pct}
                            onChange={(event) => updateField("riesgo_pct", event.target.value)}
                            disabled={isSaving}
                            aria-invalid={Boolean(errors.riesgo_pct)}
                            aria-describedby={errors.riesgo_pct ? "pf-risk-error" : "pf-risk-hint"}
                            className="field h-[52px] min-h-[52px] pl-4 pr-10 font-mono text-[14px] font-medium"
                          />
                          <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 font-mono text-[12px] text-dim">
                            %
                          </span>
                        </div>
                        {errors.riesgo_pct ? (
                          <FieldError id="pf-risk-error">{errors.riesgo_pct}</FieldError>
                        ) : (
                          <p id="pf-risk-hint" className="mt-1.5 text-[10.5px] leading-relaxed text-dim">
                            1 = 1 % del capital.
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="mt-4 grid grid-cols-2 gap-3 sm:gap-4">
                      <div>
                        <label htmlFor="pf-currency" className="mb-2 block text-[12.5px] font-semibold text-[#d2ded6]">
                          Moneda
                        </label>
                        <input
                          id="pf-currency"
                          name="moneda"
                          type="text"
                          value={form.moneda}
                          onChange={(event) =>
                            updateField("moneda", event.target.value.toUpperCase().slice(0, 3))
                          }
                          maxLength={3}
                          autoComplete="off"
                          autoCapitalize="characters"
                          spellCheck={false}
                          placeholder="USD"
                          disabled={isSaving}
                          aria-invalid={Boolean(errors.moneda)}
                          aria-describedby={errors.moneda ? "pf-currency-error" : "pf-currency-hint"}
                          className="field h-[52px] min-h-[52px] px-4 font-mono text-[14px] font-medium uppercase tracking-[0.08em]"
                        />
                        {errors.moneda ? (
                          <FieldError id="pf-currency-error">{errors.moneda}</FieldError>
                        ) : (
                          <p id="pf-currency-hint" className="mt-1.5 text-[10.5px] text-dim">
                            Código ISO de 3 letras.
                          </p>
                        )}
                      </div>

                      <fieldset>
                        <legend className="mb-2 block text-[12.5px] font-semibold text-[#d2ded6]">
                          Interés compuesto
                        </legend>
                        <div className="grid h-[52px] grid-cols-2 gap-2">
                          {(
                            [
                              { value: "si", label: "Sí" },
                              { value: "no", label: "No" },
                            ] as const
                          ).map((option) => {
                            const selected = form.interes_compuesto === option.value;
                            return (
                              <label
                                key={option.value}
                                className={cn(
                                  "flex min-h-[52px] cursor-pointer items-center justify-center rounded-[14px] border text-[12.5px] font-semibold transition-colors duration-150 focus-within:ring-2 focus-within:ring-mint/50",
                                  selected
                                    ? "border-mint/40 bg-mint/[0.08] text-mint"
                                    : "border-line bg-[#080d0a] text-mist hover:border-line-strong",
                                )}
                              >
                                <input
                                  type="radio"
                                  name="interes_compuesto"
                                  value={option.value}
                                  checked={selected}
                                  onChange={() => updateField("interes_compuesto", option.value)}
                                  className="sr-only"
                                />
                                {option.label}
                              </label>
                            );
                          })}
                        </div>
                      </fieldset>
                    </div>

                    <div className="mt-4 grid grid-cols-2 gap-3 sm:gap-4">
                      <div>
                        <label htmlFor="pf-dd-daily" className="mb-2 block text-[12.5px] font-semibold text-[#d2ded6]">
                          Drawdown diario <span className="font-normal text-dim">(opcional)</span>
                        </label>
                        <div className="relative">
                          <input
                            id="pf-dd-daily"
                            name="max_daily_dd_pct"
                            type="number"
                            inputMode="decimal"
                            min="0.01"
                            max="100"
                            step="0.01"
                            value={form.max_daily_dd_pct}
                            onChange={(event) => updateField("max_daily_dd_pct", event.target.value)}
                            disabled={isSaving}
                            placeholder="Sin límite"
                            aria-invalid={Boolean(errors.max_daily_dd_pct)}
                            aria-describedby={errors.max_daily_dd_pct ? "pf-dd-daily-error" : "pf-dd-daily-hint"}
                            className="field h-[52px] min-h-[52px] pl-4 pr-10 font-mono text-[14px] font-medium"
                          />
                          <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 font-mono text-[12px] text-dim">
                            %
                          </span>
                        </div>
                        {errors.max_daily_dd_pct ? (
                          <FieldError id="pf-dd-daily-error">{errors.max_daily_dd_pct}</FieldError>
                        ) : (
                          <p id="pf-dd-daily-hint" className="mt-1.5 text-[10.5px] leading-relaxed text-dim">
                            Vacío = sin definir.
                          </p>
                        )}
                      </div>

                      <div>
                        <label htmlFor="pf-dd-total" className="mb-2 block text-[12.5px] font-semibold text-[#d2ded6]">
                          Drawdown total <span className="font-normal text-dim">(opcional)</span>
                        </label>
                        <div className="relative">
                          <input
                            id="pf-dd-total"
                            name="max_total_dd_pct"
                            type="number"
                            inputMode="decimal"
                            min="0.01"
                            max="100"
                            step="0.01"
                            value={form.max_total_dd_pct}
                            onChange={(event) => updateField("max_total_dd_pct", event.target.value)}
                            disabled={isSaving}
                            placeholder="Sin límite"
                            aria-invalid={Boolean(errors.max_total_dd_pct)}
                            aria-describedby={errors.max_total_dd_pct ? "pf-dd-total-error" : "pf-dd-total-hint"}
                            className="field h-[52px] min-h-[52px] pl-4 pr-10 font-mono text-[14px] font-medium"
                          />
                          <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 font-mono text-[12px] text-dim">
                            %
                          </span>
                        </div>
                        {errors.max_total_dd_pct ? (
                          <FieldError id="pf-dd-total-error">{errors.max_total_dd_pct}</FieldError>
                        ) : (
                          <p id="pf-dd-total-hint" className="mt-1.5 text-[10.5px] leading-relaxed text-dim">
                            Vacío = sin definir.
                          </p>
                        )}
                      </div>
                    </div>

                    <fieldset className="mt-4">
                      <legend className="mb-2 text-[12.5px] font-semibold text-[#d2ded6]">
                        Tipo de drawdown total
                      </legend>
                      <div className="grid grid-cols-2 gap-2.5">
                        {(
                          [
                            {
                              value: "estatico",
                              title: "Estático",
                              description: "Se mide sobre el capital base.",
                            },
                            {
                              value: "trailing",
                              title: "Trailing",
                              description: "Sigue al máximo histórico.",
                            },
                          ] as const
                        ).map((option) => {
                          const selected = form.tipo_dd_total === option.value;
                          return (
                            <label
                              key={option.value}
                              className={cn(
                                "flex min-h-[60px] cursor-pointer items-start gap-2.5 rounded-[16px] border p-3.5 transition-colors duration-150 focus-within:ring-2 focus-within:ring-mint/50",
                                selected
                                  ? "border-mint/35 bg-mint/[0.065]"
                                  : "border-line bg-[#080d0a] hover:border-line-strong",
                              )}
                            >
                              <input
                                type="radio"
                                name="tipo_dd_total"
                                value={option.value}
                                checked={selected}
                                onChange={() => updateField("tipo_dd_total", option.value)}
                                className="sr-only"
                              />
                              <span
                                className={cn(
                                  "mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full border",
                                  selected ? "border-mint bg-transparent" : "border-line-strong",
                                )}
                                aria-hidden="true"
                              >
                                {selected ? <span className="size-2 rounded-full bg-mint" /> : null}
                              </span>
                              <span className="min-w-0">
                                <span className="block text-[12px] font-semibold text-ink">
                                  {option.title}
                                </span>
                                <span className="mt-1 block text-[10.5px] leading-snug text-dim">
                                  {option.description}
                                </span>
                              </span>
                            </label>
                          );
                        })}
                      </div>
                    </fieldset>

                    <fieldset className="mt-4">
                      <legend className="mb-2 text-[12.5px] font-semibold text-[#d2ded6]">
                        Activos vinculados
                      </legend>
                      {sortedAssets.length === 0 ? (
                        <p className="rounded-2xl border border-line bg-[#080d0a] px-4 py-3 text-[12px] text-dim">
                          El catálogo está vacío. Crea activos en la sección Activos y vuelve aquí
                          para vincularlos.
                        </p>
                      ) : (
                        <>
                          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                            {sortedAssets.map((asset) => {
                              const checked = form.linkedAssetIds.includes(asset.id);
                              return (
                                <label
                                  key={asset.id}
                                  className={cn(
                                    "flex min-h-[48px] cursor-pointer items-center gap-3 rounded-[14px] border px-3.5 py-2.5 transition-colors duration-150 focus-within:ring-2 focus-within:ring-mint/50",
                                    checked
                                      ? "border-mint/25 bg-mint/[0.045]"
                                      : "border-line bg-[#080d0a] hover:border-line-strong",
                                  )}
                                >
                                  <input
                                    type="checkbox"
                                    checked={checked}
                                    onChange={() => toggleAsset(asset.id)}
                                    className="size-4 shrink-0 accent-[#84efb3]"
                                  />
                                  <span className="min-w-0 flex-1 font-mono text-[12.5px] font-semibold text-ink">
                                    {asset.simbolo}
                                  </span>
                                  <span className="shrink-0 font-mono text-[10px] text-dim">
                                    {formatRR(asset.rr_objetivo)}
                                  </span>
                                </label>
                              );
                            })}
                          </div>
                          <p className="mt-2 text-[10.5px] leading-relaxed text-dim">
                            Los activos nuevos se vinculan dentro de la simulación. Puedes
                            activarlos o pausarlos desde el panel o /analitica.
                          </p>
                        </>
                      )}
                    </fieldset>
                  </div>

                  <div className="flex shrink-0 flex-col-reverse gap-2.5 border-t border-line bg-[#0a100d] px-5 py-4 sm:flex-row sm:justify-end sm:px-6">
                    <button
                      type="button"
                      onClick={closeModal}
                      disabled={isSaving}
                      className="btn-ghost w-full cursor-pointer px-5 sm:w-auto"
                    >
                      Cancelar
                    </button>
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
                          {modal.mode === "edit" ? "Guardar cambios" : "Crear cuenta"}
                        </>
                      )}
                    </button>
                  </div>
                </form>
              </div>
            ) : null}
          </dialog>
        </>
      )}
    </div>
  );
}
