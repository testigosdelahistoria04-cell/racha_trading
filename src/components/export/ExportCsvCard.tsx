"use client";

import { Check, Database, Download, Info } from "lucide-react";
import { useEffect, useState } from "react";
import { cn } from "@/lib/format";
import {
  buildCsvFilename,
  buildTradesCsv,
  type CsvExportRow,
} from "@/lib/csvExport";
import { getBogotaDateTime } from "@/lib/tradingAnalytics";

type ExportCsvCardProps = {
  activePortfolioName: string | null;
  activeRows: CsvExportRow[];
  allRows: CsvExportRow[];
  totalAccounts: number;
  error?: string | null;
};

/**
 * Respaldo en un toque: genera el CSV en el navegador (sin backend extra), lo
 * descarga con BOM UTF-8 + separador `;` y no toca imágenes ni Storage.
 */
export function ExportCsvCard({
  activePortfolioName,
  activeRows,
  allRows,
  totalAccounts,
  error,
}: ExportCsvCardProps) {
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), 3600);
    return () => window.clearTimeout(timer);
  }, [notice]);

  function download(rows: CsvExportRow[], scope: "cuenta" | "todas") {
    if (rows.length === 0) return;

    try {
      const date = getBogotaDateTime(new Date()).date;
      const csv = buildTradesCsv(rows);
      const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = buildCsvFilename(
        scope,
        date,
        scope === "cuenta" ? activePortfolioName : null,
      );
      link.rel = "noopener";
      link.style.display = "none";
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1500);
      setNotice(
        scope === "cuenta"
          ? `Descargando ${rows.length} ${rows.length === 1 ? "operación" : "operaciones"} de «${activePortfolioName ?? "Cuenta"}».`
          : `Descargando ${rows.length} ${rows.length === 1 ? "operación" : "operaciones"} de todas las cuentas.`,
      );
    } catch (caught) {
      console.error("[racha] Error generando CSV:", caught);
      setNotice("No se pudo generar el CSV en este navegador.");
    }
  }

  const activeLabel = !activePortfolioName
    ? "Sin cuenta activa"
    : activeRows.length === 0
      ? "Cuenta activa sin operaciones"
      : activePortfolioName;

  return (
    <section className="surface-card overflow-hidden" aria-labelledby="backup-title">
      <div className="p-5 sm:p-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="eyebrow text-mint/75">Respaldo</p>
            <h2
              id="backup-title"
              className="mt-2 text-[19px] font-semibold tracking-[-0.03em] text-ink"
            >
              Tus operaciones, fuera de la app.
            </h2>
          </div>
          <span className="flex size-10 shrink-0 items-center justify-center rounded-[13px] border border-mint/15 bg-mint/[0.045] text-mint/80">
            <Database className="size-[18px]" strokeWidth={1.75} aria-hidden="true" />
          </span>
        </div>

        <p className="mt-3 text-[13px] leading-[1.75] text-mist">
          Descarga un CSV ligero con tus operaciones reales, sin capturas ni imágenes. Se genera en
          tu dispositivo, con BOM UTF-8 y separador punto y coma para abrirlo directo en Excel.
        </p>

        {error ? (
          <p
            role="alert"
            className="mt-4 rounded-2xl border border-coral/20 bg-coral/[0.065] px-4 py-3 text-[12px] leading-relaxed text-[#ffc1b8]"
          >
            {error}
          </p>
        ) : (
          <div className="mt-5 space-y-2.5">
            <button
              type="button"
              onClick={() => download(activeRows, "cuenta")}
              disabled={activeRows.length === 0 || !activePortfolioName}
              title={
                activeRows.length === 0
                  ? "No hay operaciones en la cuenta activa para exportar"
                  : "Descargar CSV de la cuenta activa"
              }
              className={cn(
                "flex min-h-[64px] w-full items-center justify-between gap-3 rounded-[18px] border px-4 py-3 text-left transition-colors duration-150",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mint/55",
                activeRows.length > 0 && activePortfolioName
                  ? "border-mint/25 bg-mint/[0.07] hover:border-mint/40 hover:bg-mint/[0.105]"
                  : "cursor-not-allowed border-line bg-white/[0.015] opacity-60",
              )}
            >
              <span className="flex min-w-0 items-center gap-3">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-xl border border-mint/20 bg-mint/[0.08] text-mint">
                  <Download className="size-4" strokeWidth={1.9} aria-hidden="true" />
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-[12.5px] font-semibold text-ink">
                    {activeLabel}
                  </span>
                  <span className="mt-0.5 block text-[10.5px] text-dim">
                    {activeRows.length} {activeRows.length === 1 ? "operación" : "operaciones"} ·
                    CSV
                  </span>
                </span>
              </span>
              <span className="shrink-0 font-mono text-[9px] font-medium uppercase tracking-[0.12em] text-mint/75">
                Exportar
              </span>
            </button>

            <button
              type="button"
              onClick={() => download(allRows, "todas")}
              disabled={allRows.length === 0}
              title={
                allRows.length === 0
                  ? "No hay operaciones para exportar"
                  : "Descargar CSV con todas las cuentas"
              }
              className={cn(
                "flex min-h-[60px] w-full items-center justify-between gap-3 rounded-[18px] border px-4 py-3 text-left transition-colors duration-150",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mint/55",
                allRows.length > 0
                  ? "border-line bg-white/[0.022] hover:border-line-strong hover:bg-white/[0.04]"
                  : "cursor-not-allowed border-line bg-white/[0.015] opacity-60",
              )}
            >
              <span className="flex min-w-0 items-center gap-3">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-xl border border-line bg-white/[0.025] text-mist">
                  <Download className="size-4" strokeWidth={1.8} aria-hidden="true" />
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-[12.5px] font-semibold text-ink">
                    Todas las cuentas
                  </span>
                  <span className="mt-0.5 block text-[10.5px] text-dim">
                    {allRows.length} {allRows.length === 1 ? "operación" : "operaciones"} ·{" "}
                    {totalAccounts} {totalAccounts === 1 ? "cuenta" : "cuentas"} · CSV
                  </span>
                </span>
              </span>
              <span className="shrink-0 font-mono text-[9px] font-medium uppercase tracking-[0.12em] text-dim">
                Exportar
              </span>
            </button>
          </div>
        )}

        {notice ? (
          <p
            role="status"
            aria-live="polite"
            className="mt-3 flex items-start gap-2 rounded-xl border border-mint/15 bg-mint/[0.05] px-3 py-2.5 text-[11.5px] leading-relaxed text-mint/90"
          >
            <Check className="mt-0.5 size-3.5 shrink-0" strokeWidth={2} aria-hidden="true" />
            <span>{notice}</span>
          </p>
        ) : null}

        <div className="mt-4 flex items-start gap-2 text-[10.5px] leading-relaxed text-faint">
          <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
          <span>
            Incluye cuenta, fecha operativa, activo, resultado en R, plan R:R, etiqueta, notas y
            fecha de creación. No se exportan imágenes.
          </span>
        </div>
      </div>
    </section>
  );
}
