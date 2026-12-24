import { ArrowUpRight } from "lucide-react";
import Link from "next/link";
import { cn, formatRR } from "@/lib/format";
import type { PortfolioAssetLink } from "@/types/trading";

type AccountAssetsCardProps = {
  links: PortfolioAssetLink[];
};

/** Lista de activos vinculados a la cuenta activa, con su regla de jornada. */
export function AccountAssetsCard({ links }: AccountAssetsCardProps) {
  return (
    <section
      className="surface-card flex h-full flex-col overflow-hidden"
      aria-labelledby="account-assets-title"
    >
      <div className="flex items-start justify-between gap-4 px-5 pb-3 pt-5 sm:px-6 sm:pt-6">
        <div>
          <p className="eyebrow text-mint/75">Universo</p>
          <h2
            id="account-assets-title"
            className="mt-2 text-[19px] font-semibold tracking-[-0.03em] text-ink"
          >
            Activos de la cuenta
          </h2>
          <p className="mt-1.5 text-[13px] leading-relaxed text-mist">
            Qué instrumentos sigues y cómo se ordenan.
          </p>
        </div>

        <Link
          href="/activos"
          prefetch={true}
          className="group inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-full border border-line px-3 py-1.5 text-[11px] font-semibold text-mist transition-colors duration-150 hover:border-line-strong hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mint/55"
        >
          Catálogo
          <ArrowUpRight
            className="size-3.5 transition-transform duration-200 group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
            strokeWidth={1.9}
            aria-hidden="true"
          />
        </Link>
      </div>

      {links.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center px-6 py-9 text-center">
          <p className="text-[13.5px] font-semibold text-ink">Sin activos vinculados</p>
          <p className="mt-2 max-w-[260px] text-xs leading-relaxed text-dim">
            Esta cuenta todavía no tiene instrumentos asignados.
          </p>
        </div>
      ) : (
        <ul className="mt-1 px-5 sm:px-6">
          {links.map((link) => {
            const { asset, activo_en_simulacion: isActive } = link;
            const offsetLabel =
              asset.desplazamiento_dia === 1 ? "Día siguiente" : "Mismo día";

            return (
              <li
                key={link.id}
                className="flex flex-wrap items-center gap-x-3 gap-y-2.5 border-t border-line py-[0.9rem] first:border-t-0"
              >
                <div className="flex min-w-0 flex-1 items-center gap-3">
                  <span
                    className={cn(
                      "flex size-9 shrink-0 items-center justify-center rounded-[11px] border font-mono text-[10px] font-medium tabular-nums",
                      isActive
                        ? "border-mint/15 bg-mint/[0.055] text-mint/90"
                        : "border-line bg-white/[0.02] text-dim",
                    )}
                    title={`Orden intradía ${asset.orden_intradia}`}
                  >
                    {String(asset.orden_intradia).padStart(2, "0")}
                  </span>
                  <div className="min-w-0">
                    <p className="font-mono text-[13px] font-semibold tracking-[0.005em] text-ink">
                      {asset.simbolo}
                    </p>
                    <p className="mt-0.5 text-[10.5px] text-dim">
                      Objetivo{" "}
                      <span className="text-mist/90">{formatRR(asset.rr_objetivo)}</span>
                    </p>
                  </div>
                </div>

                <span
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-medium",
                    isActive
                      ? "border-line bg-white/[0.022] text-mist/90"
                      : "border-gold/15 bg-gold/[0.05] text-gold/80",
                  )}
                >
                  <span
                    className={cn(
                      "size-1.5 rounded-full",
                      isActive ? "bg-mint" : "bg-gold/70",
                    )}
                    aria-hidden="true"
                  />
                  {isActive ? offsetLabel : "Pausado"}
                </span>
              </li>
            );
          })}
        </ul>
      )}

      <div className="mt-auto border-t border-line bg-white/[0.012] px-5 py-3.5 text-[11px] leading-[1.6] text-dim sm:px-6">
        El orden intradía desempata activos dentro de una misma fecha operativa.
      </div>
    </section>
  );
}
