import {
  ArrowDownRight,
  Info,
  Layers,
  Percent,
  ShieldCheck,
  type LucideIcon,
} from "lucide-react";
import type { ReactNode } from "react";
import { cn, formatCurrency, formatPercent } from "@/lib/format";
import type { Portfolio } from "@/types/trading";

function pctLabel(value: number | null): string {
  return value === null ? "Sin definir" : formatPercent(value, { decimals: value % 1 === 0 ? 0 : 2 });
}

function DnaRow({
  icon: Icon,
  label,
  children,
}: {
  icon: LucideIcon;
  label: string;
  children: ReactNode;
}) {
  return (
    <div className="flex items-start justify-between gap-4">
      <dt className="flex items-center gap-2.5 pt-0.5 text-[12.5px] leading-snug text-mist">
        <span className="flex size-6 shrink-0 items-center justify-center rounded-lg border border-line bg-white/[0.02] text-mint/75">
          <Icon className="size-[12px]" strokeWidth={1.9} aria-hidden="true" />
        </span>
        <span>{label}</span>
      </dt>
      <dd className="text-right text-[12.5px] font-semibold leading-snug text-ink">{children}</dd>
    </div>
  );
}

/** Resumen de las reglas que definen el tamaño y los límites de una cuenta. */
export function AccountDnaCard({ portfolio }: { portfolio: Portfolio }) {
  const riskAmount = portfolio.capital_base * portfolio.riesgo_por_operacion;
  const ddTypeLabel = portfolio.tipo_dd_total === "trailing" ? "Trailing" : "Estático";

  return (
    <aside
      className="surface-card flex flex-col overflow-hidden"
      aria-labelledby="account-dna-title"
    >
      <div className="flex flex-1 flex-col p-5 sm:p-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="eyebrow text-mint/75">Reglas</p>
            <h2
              id="account-dna-title"
              className="mt-2 text-[19px] font-semibold tracking-[-0.03em] text-ink"
            >
              ADN de la cuenta
            </h2>
          </div>
          <span className="flex size-10 shrink-0 items-center justify-center rounded-[13px] border border-mint/15 bg-mint/[0.045] text-mint/80">
            <Layers className="size-[17px]" strokeWidth={1.75} aria-hidden="true" />
          </span>
        </div>

        <div className="mt-5 rounded-[18px] border border-line bg-[#080d0a] px-4 py-4">
          <div className="flex items-center justify-between gap-3">
            <p className="text-[11px] font-medium text-dim">Capital base</p>
            <span className="rounded-lg border border-mint/15 bg-mint/[0.055] px-2 py-1 font-mono text-[9px] font-medium uppercase tracking-[0.13em] text-mint/85">
              {portfolio.moneda}
            </span>
          </div>
          <p className="mt-1.5 whitespace-nowrap font-mono text-[1.8rem] font-medium leading-none tracking-[-0.06em] text-ink tabular-nums">
            {formatCurrency(portfolio.capital_base, portfolio.moneda)}
          </p>
          <p className="mt-2.5 text-[11px] leading-snug text-dim">
            El punto de partida de tu gestión.
          </p>
        </div>

        <dl className="mt-5 space-y-[1.05rem]">
          <DnaRow icon={Percent} label="Riesgo por operación">
            <span className="block font-mono text-[13px] font-medium tabular-nums">
              {formatPercent(portfolio.riesgo_por_operacion, { fraction: true, decimals: 2 })}
            </span>
            <span className="mt-1 block text-[10.5px] font-normal text-dim">
              ≈ {formatCurrency(riskAmount, portfolio.moneda)} por idea
            </span>
          </DnaRow>

          <DnaRow icon={Layers} label="Interés compuesto">
            <span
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
            </span>
          </DnaRow>

          <DnaRow icon={ShieldCheck} label="Drawdown diario máx.">
            <span
              className={cn(
                "font-mono text-[12.5px] font-medium tabular-nums",
                portfolio.max_daily_dd_pct === null ? "font-sans text-mist" : "text-ink",
              )}
            >
              {pctLabel(portfolio.max_daily_dd_pct)}
            </span>
          </DnaRow>

          <DnaRow icon={ArrowDownRight} label="Drawdown total máx.">
            <span
              className={cn(
                "font-mono text-[12.5px] font-medium tabular-nums",
                portfolio.max_total_dd_pct === null ? "font-sans text-mist" : "text-ink",
              )}
            >
              {pctLabel(portfolio.max_total_dd_pct)}
            </span>
            <span className="mt-1 block text-[10px] font-normal text-dim">
              Tipo: {ddTypeLabel.toLowerCase()}
            </span>
          </DnaRow>
        </dl>
      </div>

      <div className="mt-auto border-t border-line bg-white/[0.012] px-5 py-3.5 sm:px-6">
        <p className="flex items-start gap-2 text-[11px] leading-[1.6] text-dim">
          <Info className="mt-0.5 size-3.5 shrink-0 text-faint" aria-hidden="true" />
          <span>Estas reglas son la base para dimensionar el riesgo de cada operación.</span>
        </p>
      </div>
    </aside>
  );
}
