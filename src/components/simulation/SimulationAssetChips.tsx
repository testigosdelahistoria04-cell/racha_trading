"use client";

import { Layers, LoaderCircle } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useWorkspace } from "@/components/providers/WorkspaceProvider";
import { cn } from "@/lib/format";
import type { PortfolioAssetLink } from "@/types/trading";

function sortLinks(links: readonly PortfolioAssetLink[]): PortfolioAssetLink[] {
  return [...links].sort(
    (a, b) =>
      a.asset.orden_intradia - b.asset.orden_intradia ||
      a.asset.simbolo.localeCompare(b.asset.simbolo) ||
      a.id - b.id,
  );
}

/**
 * Interruptores táctiles de `portfolio_assets.activo_en_simulacion`. El cambio
 * se aplica de inmediato en WorkspaceProvider; la escritura y la revalidación
 * en segundo plano las gestiona el mismo provider.
 */
export function SimulationAssetChips({ className }: { className?: string }) {
  const { links, activePortfolioId, setSimulation } = useWorkspace();
  const [savingId, setSavingId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const items = useMemo(
    () =>
      activePortfolioId
        ? sortLinks(links.filter((link) => link.portfolio_id === activePortfolioId))
        : [],
    [links, activePortfolioId],
  );

  useEffect(() => {
    setError(null);
  }, [activePortfolioId]);

  if (items.length === 0) return null;

  const busy = savingId !== null;

  async function toggle(link: PortfolioAssetLink) {
    if (busy) return;

    setError(null);
    setSavingId(link.id);
    const result = await setSimulation(link.id, !link.activo_en_simulacion);
    if (result.error) setError(result.error.message);
    setSavingId(null);
  }

  return (
    <section
      aria-label="Activos en la simulación"
      className={cn("surface-card rise-late mt-5 px-4 py-3.5 sm:px-5", className)}
      aria-busy={busy}
    >
      <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
        <div className="flex min-w-0 items-start gap-3">
          <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-[10px] border border-mint/15 bg-mint/[0.05] text-mint/80">
            <Layers className="size-[15px]" strokeWidth={1.85} aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="eyebrow text-mint/75">Simulador en vivo</p>
            <p className="mt-1 text-[11.5px] leading-snug text-mist">
              Toca un activo para incluirlo o sacarlo de los KPIs, la salud y las gráficas.
            </p>
          </div>
        </div>

        <div
          role="group"
          aria-label="Activar o desactivar activos en la simulación"
          className="flex flex-wrap gap-2 xl:justify-end"
        >
          {items.map((link) => {
            const active = link.activo_en_simulacion;
            const isSavingThis = savingId === link.id;

            return (
              <button
                key={link.id}
                type="button"
                aria-pressed={active}
                aria-label={`${link.asset.simbolo}: ${active ? "incluido" : "excluido"} de la simulación. Tocar para ${active ? "excluir" : "incluir"}.`}
                title={`${link.asset.simbolo}: ${active ? "dentro" : "fuera"} de la simulación`}
                disabled={busy}
                onClick={() => toggle(link)}
                className={cn(
                  "inline-flex min-h-10 items-center gap-2 rounded-full border px-3 py-2 text-[12px] font-semibold transition-colors duration-150",
                  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mint/55 disabled:cursor-wait",
                  active
                    ? "border-mint/35 bg-mint/[0.09] text-mint hover:border-mint/50"
                    : "border-line bg-[#080d0a] text-dim hover:border-line-strong hover:text-mist",
                  isSavingThis && "opacity-70",
                )}
              >
                {isSavingThis ? (
                  <LoaderCircle className="size-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <span
                    className={cn("size-1.5 rounded-full", active ? "bg-mint" : "bg-faint")}
                    aria-hidden="true"
                  />
                )}
                <span className="font-mono tracking-[0.02em]">{link.asset.simbolo}</span>
                <span className="font-mono text-[9px] font-medium uppercase tracking-[0.08em] opacity-60">
                  {active ? "Dentro" : "Fuera"}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {error ? (
        <p role="alert" className="mt-3 text-[11.5px] leading-relaxed text-coral">
          {error}
        </p>
      ) : null}
    </section>
  );
}
