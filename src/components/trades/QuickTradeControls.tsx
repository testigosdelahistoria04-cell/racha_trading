"use client";

import { Pencil, Plus, Trash2 } from "lucide-react";
import { cn, formatDateShort } from "@/lib/format";
import { useQuickTrade } from "./QuickTradeProvider";
import type { EditableTrade } from "./types";

/** Botón destacado (cabecera del panel, estados vacíos…). */
export function QuickTradeButton({
  className,
  label = "Registrar trade",
  fullWidth = false,
}: {
  className?: string;
  label?: string;
  fullWidth?: boolean;
}) {
  const { openNewTrade } = useQuickTrade();

  return (
    <button
      type="button"
      onClick={openNewTrade}
      className={cn(
        "btn-primary group cursor-pointer px-5",
        fullWidth ? "w-full" : "w-full sm:w-auto",
        className,
      )}
    >
      <Plus
        className="size-[18px] transition-transform duration-200 group-hover:rotate-90"
        strokeWidth={2.3}
        aria-hidden="true"
      />
      {label}
    </button>
  );
}

/** Botón flotante global para abrir el registro rápido desde cualquier página. */
export function QuickTradeFab() {
  const { openNewTrade } = useQuickTrade();

  return (
    <button
      type="button"
      onClick={openNewTrade}
      aria-label="Registrar trade"
      title="Registrar trade"
      className={cn(
        "group fixed bottom-[calc(5.55rem+env(safe-area-inset-bottom))] right-4 z-40 lg:hidden",
        "inline-flex min-h-12 items-center gap-2 rounded-2xl border border-mint/35 bg-[#0d2218]/95 px-3.5 pr-4",
        "text-[12.5px] font-bold tracking-[-0.01em] text-mint shadow-[0_16px_42px_-14px_rgba(0,0,0,0.95)] backdrop-blur-xl",
        "transition-[transform,background-color,border-color] duration-150 hover:border-mint/50 hover:bg-[#123022] active:scale-[0.98]",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mint/60 focus-visible:ring-offset-2 focus-visible:ring-offset-void",
      )}
    >
      <span className="flex size-6 items-center justify-center rounded-[9px] bg-mint text-[#052012]">
        <Plus className="size-4" strokeWidth={2.5} aria-hidden="true" />
      </span>
      <span>Registrar trade</span>
    </button>
  );
}

/** Acciones de una fila del diario: editar o eliminar con confirmación. */
export function TradeRowActions({
  trade,
  assetSymbol,
  className,
}: {
  trade: EditableTrade;
  assetSymbol?: string;
  className?: string;
}) {
  const { openEditTrade, openDeleteTrade } = useQuickTrade();
  const descriptor = `${assetSymbol ?? "activo"} del ${formatDateShort(trade.fecha_operativa)}`;

  return (
    <div className={cn("flex shrink-0 items-center gap-0.5", className)}>
      <button
        type="button"
        onClick={() => openEditTrade(trade)}
        aria-label={`Editar operación: ${descriptor}`}
        title="Editar operación"
        className="inline-flex size-10 items-center justify-center rounded-xl text-dim transition-colors duration-150 hover:bg-mint/[0.07] hover:text-mint focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mint/55"
      >
        <Pencil className="size-[15px]" strokeWidth={1.85} aria-hidden="true" />
      </button>
      <button
        type="button"
        onClick={() => openDeleteTrade(trade)}
        aria-label={`Eliminar operación: ${descriptor}`}
        title="Eliminar operación"
        className="inline-flex size-10 items-center justify-center rounded-xl text-dim transition-colors duration-150 hover:bg-coral/[0.08] hover:text-[#ffb5aa] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral/55"
      >
        <Trash2 className="size-[15px]" strokeWidth={1.85} aria-hidden="true" />
      </button>
    </div>
  );
}
