"use client";

import {
  CandlestickChart,
  Check,
  Info,
  LoaderCircle,
  Pencil,
  Plus,
  TriangleAlert,
  X,
} from "lucide-react";
import { useRouter } from "next/navigation";
import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import { PageHeader } from "@/components/ui/PageHeader";
import { WorkspaceErrorState } from "@/components/ui/WorkspaceErrorState";
import type { WorkspaceError } from "@/lib/data/workspace";
import { cn, formatRR } from "@/lib/format";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import type { Asset } from "@/types/trading";

type AssetsManagerProps = {
  initialAssets: Asset[];
  loadError: WorkspaceError | null;
};

type AssetFormState = {
  simbolo: string;
  rr_objetivo: string;
  desplazamiento_dia: "0" | "1";
  orden_intradia: string;
};

type FormErrors = Partial<
  Record<"simbolo" | "rr_objetivo" | "orden_intradia" | "form", string>
>;

type ModalState =
  | { mode: "create" }
  | { mode: "edit"; asset: Asset }
  | null;

const ASSET_COLUMNS = "id, simbolo, rr_objetivo, desplazamiento_dia, orden_intradia";

function sortAssets(assets: readonly Asset[]): Asset[] {
  return [...assets].sort(
    (a, b) =>
      a.orden_intradia - b.orden_intradia ||
      a.simbolo.localeCompare(b.simbolo) ||
      a.id - b.id,
  );
}

function normalizeAsset(row: Asset): Asset {
  return {
    id: Number(row.id),
    simbolo: String(row.simbolo ?? "").toUpperCase(),
    rr_objetivo: Number(row.rr_objetivo),
    desplazamiento_dia: Number(row.desplazamiento_dia) === 1 ? 1 : 0,
    orden_intradia: Number(row.orden_intradia),
  };
}

function nextOrder(assets: readonly Asset[]): number {
  if (assets.length === 0) return 1;
  return Math.min(9999, Math.max(...assets.map((asset) => asset.orden_intradia)) + 1);
}

function emptyForm(assets: readonly Asset[]): AssetFormState {
  return {
    simbolo: "",
    rr_objetivo: "0.5",
    desplazamiento_dia: "1",
    orden_intradia: String(nextOrder(assets)),
  };
}

function formFromAsset(asset: Asset): AssetFormState {
  return {
    simbolo: asset.simbolo,
    rr_objetivo: String(asset.rr_objetivo),
    desplazamiento_dia: asset.desplazamiento_dia === 1 ? "1" : "0",
    orden_intradia: String(asset.orden_intradia),
  };
}

function describeAssetSaveError(error: { code?: string | null; message?: string | null }): FormErrors {
  const code = error.code ?? "";
  const message = (error.message ?? "").toLowerCase();

  if (code === "23505" || message.includes("duplicate key") || message.includes("assets_simbolo_key")) {
    return { simbolo: "Ya existe un activo con ese símbolo. El símbolo es único en el catálogo." };
  }

  if (code === "23514" || message.includes("check constraint")) {
    return {
      form: "Algún valor no cumple las reglas del catálogo. Revisa el R:R, el desplazamiento y el orden intradía.",
    };
  }

  if (
    code === "42501" ||
    code === "PGRST301" ||
    message.includes("row-level security") ||
    message.includes("permission denied") ||
    message.includes("not permitted")
  ) {
    return {
      form: "No tienes permiso para guardar activos. Ejecuta el parche SQL de permisos de assets en Supabase y vuelve a intentarlo.",
    };
  }

  if (code === "23502") {
    return { form: "Faltan datos obligatorios para guardar el activo." };
  }

  console.error("[racha] Error guardando activo:", code, error.message);
  return {
    form: "No pudimos guardar el activo. Revisa tu conexión e inténtalo de nuevo en unos segundos.",
  };
}

function offsetLabels(offset: number): { short: string; full: string } {
  return offset === 1
    ? { short: "Día siguiente", full: "Cuenta para el día siguiente" }
    : { short: "Mismo día", full: "Cuenta para el mismo día" };
}

function AssetBadge({ asset }: { asset: Asset }) {
  return (
    <span className="flex size-10 shrink-0 items-center justify-center rounded-[12px] border border-mint/15 bg-mint/[0.05] font-mono text-[11px] font-medium tabular-nums text-mint/85">
      {String(asset.orden_intradia).padStart(2, "0")}
    </span>
  );
}

function OffsetChip({ asset }: { asset: Asset }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10.5px] font-medium",
        asset.desplazamiento_dia === 1
          ? "border-line bg-white/[0.025] text-mist"
          : "border-mint/15 bg-mint/[0.05] text-mint/85",
      )}
    >
      <span
        className={cn(
          "size-1.5 rounded-full",
          asset.desplazamiento_dia === 1 ? "bg-gold/70" : "bg-mint",
        )}
        aria-hidden="true"
      />
      {offsetLabels(asset.desplazamiento_dia).short}
    </span>
  );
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
 * Catálogo editable. Las altas y ediciones se hacen directamente contra la
 * tabla `assets` con la sesión del usuario; RLS decide si la escritura procede.
 */
export function AssetsManager({ initialAssets, loadError }: AssetsManagerProps) {
  const router = useRouter();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const symbolInputRef = useRef<HTMLInputElement>(null);

  const [assets, setAssets] = useState<Asset[]>(() => sortAssets(initialAssets));
  const [modal, setModal] = useState<ModalState>(null);
  const [form, setForm] = useState<AssetFormState>(() => emptyForm(initialAssets));
  const [errors, setErrors] = useState<FormErrors>({});
  const [isSaving, setIsSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    setAssets(sortAssets(initialAssets));
  }, [initialAssets]);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), 4500);
    return () => window.clearTimeout(timer);
  }, [notice]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (modal) {
      if (!dialog.open) dialog.showModal();
      document.body.style.overflow = "hidden";
      const timer = window.setTimeout(() => {
        symbolInputRef.current?.focus();
        symbolInputRef.current?.select();
      }, 60);

      return () => {
        window.clearTimeout(timer);
        if (dialog.open) dialog.close();
        document.body.style.overflow = "";
      };
    }

    if (dialog.open) dialog.close();
    document.body.style.overflow = "";
  }, [modal]);

  function openCreate() {
    setForm(emptyForm(assets));
    setErrors({});
    setNotice(null);
    setModal({ mode: "create" });
  }

  function openEdit(asset: Asset) {
    setForm(formFromAsset(asset));
    setErrors({});
    setNotice(null);
    setModal({ mode: "edit", asset });
  }

  function closeModal() {
    if (isSaving) return;
    setModal(null);
  }

  function updateField<K extends keyof AssetFormState>(field: K, value: AssetFormState[K]) {
    setForm((current) => ({ ...current, [field]: value }));
    setErrors((current) => {
      if (!current[field as keyof FormErrors] && !current.form) return current;
      const next = { ...current };
      delete next[field as keyof FormErrors];
      delete next.form;
      return next;
    });
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!modal || isSaving) return;

    const nextErrors: FormErrors = {};
    const symbol = form.simbolo.trim().toUpperCase();

    if (!symbol) {
      nextErrors.simbolo = "Escribe el símbolo del activo.";
    } else if (symbol.length > 20) {
      nextErrors.simbolo = "El símbolo admite como máximo 20 caracteres.";
    }

    const rrRaw = form.rr_objetivo.trim().replace(",", ".");
    const rr = Number(rrRaw);
    if (!rrRaw || !Number.isFinite(rr) || rr <= 0) {
      nextErrors.rr_objetivo = "El R:R objetivo debe ser mayor que 0. Ejemplo: 0.5 para 1:0.5.";
    } else if (rr > 99999.999) {
      nextErrors.rr_objetivo = "El R:R objetivo es demasiado grande.";
    } else if (Math.abs(rr * 1000 - Math.round(rr * 1000)) > 1e-7) {
      nextErrors.rr_objetivo = "Usa como máximo 3 decimales.";
    }

    const orderRaw = form.orden_intradia.trim();
    const order = Number(orderRaw);
    if (!orderRaw || !Number.isInteger(order) || order < 0 || order > 9999) {
      nextErrors.orden_intradia = "Usa un número entero entre 0 y 9999.";
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    setErrors({});
    setIsSaving(true);

    const payload = {
      simbolo: symbol,
      rr_objetivo: Math.round(rr * 1000) / 1000,
      desplazamiento_dia: form.desplazamiento_dia === "1" ? 1 : 0,
      orden_intradia: order,
    };

    try {
      const supabase = getSupabaseBrowserClient();
      if (!supabase) {
        setErrors({
          form: "Supabase no está configurado. Completa .env.local con tu proyecto real y reinicia la app.",
        });
        return;
      }

      const result =
        modal.mode === "edit"
          ? await supabase
              .from("assets")
              .update(payload)
              .eq("id", modal.asset.id)
              .select(ASSET_COLUMNS)
              .single()
          : await supabase.from("assets").insert(payload).select(ASSET_COLUMNS).single();

      if (result.error) {
        setErrors(describeAssetSaveError(result.error));
        return;
      }

      const saved = result.data as Asset | null;
      if (!saved) {
        setErrors({ form: "Supabase no devolvió el activo guardado. Recarga la página para ver el resultado." });
        return;
      }

      const normalized = normalizeAsset(saved);
      setAssets((current) =>
        sortAssets(
          modal.mode === "edit"
            ? current.map((asset) => (asset.id === normalized.id ? normalized : asset))
            : [...current, normalized],
        ),
      );
      setNotice(
        modal.mode === "edit"
          ? `${normalized.simbolo} actualizado. El cambio ya aplica a tus cuentas y al motor estadístico.`
          : `${normalized.simbolo} se agregó al catálogo.`,
      );
      setModal(null);
      router.refresh();
    } catch (error) {
      console.error("[racha] Error inesperado guardando activo:", error);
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
      Nuevo activo
    </button>
  ) : undefined;

  return (
    <div className="pb-1">
      <PageHeader
        eyebrow="Catálogo"
        title={
          <>
            Los activos <span className="text-mint">sobre la mesa.</span>
          </>
        }
        description="Crea y ajusta tus activos: objetivo de R:R, desplazamiento de jornada y orden dentro del día. Las reglas que ordenan tu lectura."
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

          <section className="surface-card rise-late mt-6 flex items-start gap-3.5 p-4 sm:mt-7 sm:p-5">
            <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-[10px] border border-mint/15 bg-mint/[0.05] text-mint/80">
              <Info className="size-3.5" strokeWidth={1.9} aria-hidden="true" />
            </span>
            <p className="max-w-4xl text-[12.5px] leading-[1.75] text-mist">
              <span className="font-semibold text-ink">
                {assets.length} {assets.length === 1 ? "instrumento" : "instrumentos"} en el catálogo.
              </span>{" "}
              Cada activo define su desplazamiento: <span className="font-medium text-ink">0</span>{" "}
              cuenta para el mismo día y <span className="font-medium text-ink">1</span> para el día
              siguiente. El orden intradía desempata los activos que caen en una misma fecha
              operativa.
            </p>
          </section>

          {assets.length === 0 ? (
            <section
              className="surface-card mt-4 p-6 sm:p-8"
              aria-labelledby="assets-empty-title"
            >
              <span className="flex size-12 items-center justify-center rounded-2xl border border-mint/15 bg-mint/[0.05] text-mint/85">
                <CandlestickChart className="size-5" strokeWidth={1.7} aria-hidden="true" />
              </span>
              <h2
                id="assets-empty-title"
                className="mt-5 text-[21px] font-semibold tracking-[-0.035em] text-ink"
              >
                El catálogo está vacío
              </h2>
              <p className="mt-2 max-w-xl text-sm leading-relaxed text-mist">
                Crea tu primer activo con el botón «Nuevo activo». Define su R:R objetivo, si
                cuenta para el mismo día o para el siguiente, y su orden dentro de la jornada.
              </p>
              <button type="button" onClick={openCreate} className="btn-ghost mt-5 cursor-pointer px-4">
                <Plus className="size-4" aria-hidden="true" />
                Crear primer activo
              </button>
            </section>
          ) : (
            <>
              {/* Tabla de escritorio */}
              <section
                className="surface-card mt-4 hidden overflow-hidden md:block"
                aria-label="Catálogo de activos"
              >
                <div className="grid grid-cols-[minmax(0,1.35fr)_0.85fr_1.05fr_0.55fr_88px] items-center gap-4 border-b border-line bg-white/[0.015] px-6 py-3.5">
                  {["Activo", "R:R objetivo", "Desplazamiento", "Orden", "Editar"].map(
                    (heading, index) => (
                      <p
                        key={heading}
                        className={cn(
                          "font-mono text-[9px] font-medium uppercase tracking-[0.16em] text-faint",
                          index >= 3 && "text-right",
                        )}
                      >
                        {heading}
                      </p>
                    ),
                  )}
                </div>

                <ul>
                  {assets.map((asset) => (
                    <li
                      key={asset.id}
                      className="grid grid-cols-[minmax(0,1.35fr)_0.85fr_1.05fr_0.55fr_88px] items-center gap-4 border-b border-line px-6 py-[1.05rem] transition-colors duration-150 last:border-b-0 hover:bg-white/[0.015]"
                    >
                      <div className="flex min-w-0 items-center gap-3.5">
                        <AssetBadge asset={asset} />
                        <div className="min-w-0">
                          <p className="truncate font-mono text-[15px] font-semibold tracking-[0.005em] text-ink">
                            {asset.simbolo}
                          </p>
                          <p className="mt-0.5 text-[11px] text-dim">
                            {asset.desplazamiento_dia === 1
                              ? "La jornada siguiente"
                              : "La misma jornada"}
                          </p>
                        </div>
                      </div>

                      <div>
                        <span className="rounded-lg border border-line bg-[#080d0a] px-2.5 py-1 font-mono text-[12px] font-medium text-ink tabular-nums">
                          {formatRR(asset.rr_objetivo)}
                        </span>
                      </div>

                      <div>
                        <OffsetChip asset={asset} />
                      </div>

                      <p className="text-right font-mono text-[12px] font-medium tabular-nums text-mist">
                        {String(asset.orden_intradia).padStart(2, "0")}
                      </p>

                      <div className="flex justify-end">
                        <button
                          type="button"
                          onClick={() => openEdit(asset)}
                          aria-label={`Editar ${asset.simbolo}`}
                          className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded-xl border border-line px-2.5 text-[11px] font-semibold text-mist transition-colors duration-150 hover:border-line-strong hover:bg-white/[0.03] hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mint/55"
                        >
                          <Pencil className="size-3.5" strokeWidth={1.9} aria-hidden="true" />
                          Editar
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              </section>

              {/* Tarjetas móviles */}
              <div className="mt-4 grid gap-3 sm:grid-cols-2 md:hidden">
                {assets.map((asset) => (
                  <article
                    key={asset.id}
                    className="surface-card p-4"
                    aria-label={`${asset.simbolo}: R:R objetivo ${formatRR(asset.rr_objetivo)}, ${offsetLabels(asset.desplazamiento_dia).full}, orden intradía ${asset.orden_intradia}`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-3">
                        <AssetBadge asset={asset} />
                        <div className="min-w-0">
                          <p className="truncate font-mono text-[15px] font-semibold tracking-[0.005em] text-ink">
                            {asset.simbolo}
                          </p>
                          <p className="mt-0.5 text-[10.5px] text-dim">
                            Orden intradía{" "}
                            <span className="font-mono text-mist">
                              {String(asset.orden_intradia).padStart(2, "0")}
                            </span>
                          </p>
                        </div>
                      </div>

                      <span className="shrink-0 rounded-lg border border-line bg-[#080d0a] px-2.5 py-1 font-mono text-[11px] font-medium text-ink tabular-nums">
                        {formatRR(asset.rr_objetivo)}
                      </span>
                    </div>

                    <div className="mt-4 flex items-center justify-between gap-3 border-t border-line pt-3.5">
                      <span className="text-[10px] font-medium uppercase tracking-[0.1em] text-faint">
                        Desplazamiento
                      </span>
                      <div className="flex items-center gap-2">
                        <OffsetChip asset={asset} />
                        <button
                          type="button"
                          onClick={() => openEdit(asset)}
                          aria-label={`Editar ${asset.simbolo}`}
                          className="inline-flex size-9 items-center justify-center rounded-[11px] border border-line text-mist transition-colors duration-150 hover:border-line-strong hover:bg-white/[0.03] hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mint/55"
                        >
                          <Pencil className="size-3.5" strokeWidth={1.9} aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  </article>
                ))}
              </div>

              <p className="mt-5 flex items-start gap-2 text-[11px] leading-relaxed text-faint">
                <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
                <span>
                  El orden intradía se usa para ordenar rachas dentro de una misma fecha. El
                  catálogo es compartido por los usuarios autenticados: los cambios que hagas se
                  ven en todas las cuentas.
                </span>
              </p>
            </>
          )}

          <dialog
            ref={dialogRef}
            aria-labelledby="asset-dialog-title"
            className="asset-dialog m-auto max-h-none w-[calc(100%-2rem)] max-w-[540px] overflow-hidden rounded-[24px] border border-line bg-[#0a100d] p-0 text-ink shadow-[0_32px_90px_-24px_rgba(0,0,0,0.95)]"
            onClose={() => setModal(null)}
            onCancel={(event) => {
              if (isSaving) event.preventDefault();
            }}
            onClick={(event) => {
              if (event.target === event.currentTarget && !isSaving) setModal(null);
            }}
          >
            {modal ? (
              <div className="max-h-[min(90dvh,760px)] overflow-y-auto">
                <div className="flex items-start justify-between gap-4 border-b border-line px-5 py-5 sm:px-6">
                  <div>
                    <p className="eyebrow text-mint/75">
                      {modal.mode === "edit" ? "Editar activo" : "Nuevo activo"}
                    </p>
                    <h2
                      id="asset-dialog-title"
                      className="mt-2 text-[22px] font-semibold leading-tight tracking-[-0.04em] text-ink"
                    >
                      {modal.mode === "edit"
                        ? `Ajusta ${modal.asset.simbolo}`
                        : "Añade un instrumento"}
                    </h2>
                    <p className="mt-1.5 text-[12.5px] leading-relaxed text-mist">
                      Define cómo se lee y se ordena dentro de tu operativa.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={closeModal}
                    disabled={isSaving}
                    aria-label="Cerrar formulario"
                    className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl text-dim transition-colors hover:bg-white/[0.04] hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mint/55 disabled:opacity-40"
                  >
                    <X className="size-[18px]" strokeWidth={1.8} aria-hidden="true" />
                  </button>
                </div>

                <form onSubmit={handleSubmit} noValidate className="px-5 py-5 sm:px-6">
                  {errors.form ? (
                    <div
                      role="alert"
                      className="mb-5 flex items-start gap-2.5 rounded-2xl border border-coral/20 bg-coral/[0.065] px-4 py-3 text-[12.5px] leading-relaxed text-[#ffc1b8]"
                    >
                      <TriangleAlert className="mt-0.5 size-4 shrink-0 text-coral" aria-hidden="true" />
                      <p>{errors.form}</p>
                    </div>
                  ) : null}

                  <div>
                    <label htmlFor="asset-symbol" className="mb-2 block text-[12.5px] font-semibold text-[#d2ded6]">
                      Símbolo
                    </label>
                    <input
                      ref={symbolInputRef}
                      id="asset-symbol"
                      name="simbolo"
                      type="text"
                      value={form.simbolo}
                      onChange={(event) => updateField("simbolo", event.target.value.toUpperCase())}
                      maxLength={20}
                      autoComplete="off"
                      autoCapitalize="characters"
                      spellCheck={false}
                      placeholder="NAS100"
                      aria-invalid={Boolean(errors.simbolo)}
                      aria-describedby={errors.simbolo ? "asset-symbol-error" : "asset-symbol-hint"}
                      className="field h-[52px] min-h-[52px] px-4 font-mono text-[14px] font-medium tracking-[0.03em] uppercase"
                    />
                    {errors.simbolo ? (
                      <FieldError id="asset-symbol-error">{errors.simbolo}</FieldError>
                    ) : (
                      <p id="asset-symbol-hint" className="mt-1.5 text-[10.5px] text-dim">
                        Hasta 20 caracteres. Se guarda en mayúsculas y no se repite en el catálogo.
                      </p>
                    )}
                  </div>

                  <div className="mt-4 grid grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="asset-rr" className="mb-2 block text-[12.5px] font-semibold text-[#d2ded6]">
                        R:R objetivo
                      </label>
                      <div className="relative">
                        <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 font-mono text-[11px] text-dim">
                          1:
                        </span>
                        <input
                          id="asset-rr"
                          name="rr_objetivo"
                          type="number"
                          inputMode="decimal"
                          min="0.001"
                          max="99999.999"
                          step="0.001"
                          value={form.rr_objetivo}
                          onChange={(event) => updateField("rr_objetivo", event.target.value)}
                          aria-invalid={Boolean(errors.rr_objetivo)}
                          aria-describedby={errors.rr_objetivo ? "asset-rr-error" : "asset-rr-hint"}
                          className="field h-[52px] min-h-[52px] pl-9 pr-4 font-mono text-[14px] font-medium"
                        />
                      </div>
                      {errors.rr_objetivo ? (
                        <FieldError id="asset-rr-error">{errors.rr_objetivo}</FieldError>
                      ) : (
                        <p id="asset-rr-hint" className="mt-1.5 text-[10.5px] leading-relaxed text-dim">
                          0.5 = 1:0.5 · 2 = 1:2. Hasta 3 decimales.
                        </p>
                      )}
                    </div>

                    <div>
                      <label htmlFor="asset-order" className="mb-2 block text-[12.5px] font-semibold text-[#d2ded6]">
                        Orden intradía
                      </label>
                      <input
                        id="asset-order"
                        name="orden_intradia"
                        type="number"
                        inputMode="numeric"
                        min="0"
                        max="9999"
                        step="1"
                        value={form.orden_intradia}
                        onChange={(event) => updateField("orden_intradia", event.target.value)}
                        aria-invalid={Boolean(errors.orden_intradia)}
                        aria-describedby={errors.orden_intradia ? "asset-order-error" : "asset-order-hint"}
                        className="field h-[52px] min-h-[52px] px-4 font-mono text-[14px] font-medium"
                      />
                      {errors.orden_intradia ? (
                        <FieldError id="asset-order-error">{errors.orden_intradia}</FieldError>
                      ) : (
                        <p id="asset-order-hint" className="mt-1.5 text-[10.5px] leading-relaxed text-dim">
                          Entero de 0 a 9999. Menor número = antes en la jornada.
                        </p>
                      )}
                    </div>
                  </div>

                  <fieldset className="mt-5">
                    <legend className="mb-2 text-[12.5px] font-semibold text-[#d2ded6]">
                      Desplazamiento de jornada
                    </legend>
                    <div className="grid grid-cols-2 gap-3">
                      {(
                        [
                          {
                            value: "0",
                            title: "Mismo día",
                            description: "Cuenta para la fecha de hoy.",
                          },
                          {
                            value: "1",
                            title: "Día siguiente",
                            description: "Cuenta para la fecha de mañana.",
                          },
                        ] as const
                      ).map((option) => {
                        const selected = form.desplazamiento_dia === option.value;
                        return (
                          <label
                            key={option.value}
                            className={cn(
                              "flex cursor-pointer items-start gap-2.5 rounded-[16px] border p-3.5 transition-colors duration-150 focus-within:ring-2 focus-within:ring-mint/50",
                              selected
                                ? "border-mint/35 bg-mint/[0.065]"
                                : "border-line bg-[#080d0a] hover:border-line-strong",
                            )}
                          >
                            <input
                              type="radio"
                              name="desplazamiento_dia"
                              value={option.value}
                              checked={selected}
                              onChange={() => updateField("desplazamiento_dia", option.value)}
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

                  <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
                    <button
                      type="button"
                      onClick={closeModal}
                      disabled={isSaving}
                      className="btn-ghost cursor-pointer px-5"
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
                          <Check className="size-4" strokeWidth={2.1} aria-hidden="true" />
                          {modal.mode === "edit" ? "Guardar cambios" : "Crear activo"}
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
