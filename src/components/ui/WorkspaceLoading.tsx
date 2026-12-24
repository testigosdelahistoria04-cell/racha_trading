import type { CSSProperties } from "react";
import { cn } from "@/lib/format";

export type WorkspaceLoadingVariant =
  | "panel"
  | "accounts"
  | "assets"
  | "analytics"
  | "history"
  | "settings"
  | "generic";

const LOADING_LABELS: Record<WorkspaceLoadingVariant, string> = {
  panel: "el panel",
  accounts: "las cuentas",
  assets: "los activos",
  analytics: "el análisis",
  history: "el historial",
  settings: "los ajustes",
  generic: "la página",
};

function Bone({ className, style }: { className?: string; style?: CSSProperties }) {
  return <span style={style} className={cn("block rounded-lg bg-white/[0.055]", className)} />;
}

function HeaderSkeleton({ actions = 1 }: { actions?: 0 | 1 | 2 }) {
  return (
    <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0 flex-1">
        <Bone className="h-2.5 w-24 rounded-full bg-mint/[0.09]" />
        <Bone className="mt-4 h-8 w-[min(100%,23rem)] rounded-xl sm:h-10" />
        <Bone className="mt-4 h-3 w-[min(100%,32rem)]" />
        <Bone className="mt-2 h-3 w-[min(72%,25rem)]" />
      </div>
      {actions > 0 ? (
        <div className="flex w-full shrink-0 items-center gap-2.5 sm:w-auto">
          <Bone className="h-12 flex-1 rounded-2xl sm:w-44 sm:flex-none" />
          {actions === 2 ? <Bone className="hidden h-12 w-48 rounded-2xl sm:block" /> : null}
        </div>
      ) : null}
    </div>
  );
}

function StatSkeleton({ className }: { className?: string }) {
  return (
    <div className={cn("surface-card flex min-h-[115px] flex-col justify-between p-4 sm:p-5", className)}>
      <div className="flex items-center justify-between gap-3">
        <Bone className="h-2.5 w-20 rounded-full" />
        <Bone className="size-8 rounded-xl bg-mint/[0.06]" />
      </div>
      <div>
        <Bone className="h-6 w-16" />
        <Bone className="mt-2 h-2.5 w-28" />
      </div>
    </div>
  );
}

function SimulatorSkeleton() {
  return (
    <div className="surface-card mt-5 flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
      <div className="flex items-center gap-3">
        <Bone className="size-8 shrink-0 rounded-[10px]" />
        <div>
          <Bone className="h-2 w-24 rounded-full bg-mint/[0.09]" />
          <Bone className="mt-2 h-2.5 w-60 max-w-full" />
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        {[64, 70, 60, 68].map((width) => (
          <Bone key={width} className="h-10 rounded-full" style={{ width }} />
        ))}
      </div>
    </div>
  );
}

function LargeCardSkeleton({
  className,
  rows = 3,
  tall = false,
}: {
  className?: string;
  rows?: number;
  tall?: boolean;
}) {
  return (
    <div className={cn("surface-card overflow-hidden p-5 sm:p-6", tall ? "min-h-[280px]" : "min-h-[210px]", className)}>
      <div className="flex items-start justify-between gap-4">
        <div>
          <Bone className="h-2 w-20 rounded-full bg-mint/[0.075]" />
          <Bone className="mt-3 h-5 w-44 rounded-lg" />
          <Bone className="mt-2 h-2.5 w-56 max-w-full" />
        </div>
        <Bone className="size-9 shrink-0 rounded-xl" />
      </div>
      <div className="mt-6 space-y-3">
        {Array.from({ length: rows }).map((_, index) => (
          <div key={index} className="flex items-center justify-between gap-4">
            <div className="flex flex-1 items-center gap-3">
              <Bone className="size-8 shrink-0 rounded-[10px]" />
              <Bone className={cn("h-2.5", index % 2 === 0 ? "w-32" : "w-24")} />
            </div>
            <Bone className="h-2.5 w-14" />
          </div>
        ))}
      </div>
      {tall ? <Bone className="mt-6 h-28 w-full rounded-2xl bg-white/[0.03]" /> : null}
    </div>
  );
}

function RowListSkeleton({ rows }: { rows: number }) {
  return (
    <div className="surface-card mt-6 overflow-hidden">
      <div className="flex items-center justify-between border-b border-line px-5 py-4 sm:px-6">
        <Bone className="h-2.5 w-28 rounded-full" />
        <Bone className="h-2.5 w-32" />
      </div>
      <div className="divide-y divide-line">
        {Array.from({ length: rows }).map((_, index) => (
          <div key={index} className="flex items-center justify-between gap-4 px-5 py-4 sm:px-6">
            <div className="flex min-w-0 flex-1 items-center gap-3">
              <Bone className="size-9 shrink-0 rounded-[11px]" />
              <div className="min-w-0">
                <Bone className="h-2.5 w-24" />
                <Bone className="mt-2 h-2 w-32" />
              </div>
            </div>
            <Bone className="h-3 w-16 shrink-0" />
            <Bone className="hidden h-5 w-20 shrink-0 rounded-full sm:block" />
            <Bone className="size-8 shrink-0 rounded-lg" />
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * Esqueleto compartido por los `loading.tsx` privados. Se renderiza al instante
 * al pulsar un acceso: mismo ritmo visual que el contenido real, sin spinner
 * bloqueante ni cambios de layout bruscos.
 */
export function WorkspaceLoading({
  variant = "generic",
}: {
  variant?: WorkspaceLoadingVariant;
}) {
  return (
    <div role="status" aria-live="polite" aria-busy="true" className="pb-1">
      <span className="sr-only">Cargando {LOADING_LABELS[variant]}…</span>
      <div aria-hidden="true" className="animate-pulse motion-reduce:animate-none">
        <HeaderSkeleton actions={variant === "panel" || variant === "history" ? 2 : variant === "settings" ? 0 : 1} />

        {(variant === "panel" || variant === "generic") && (
          <>
            <SimulatorSkeleton />
            <div className="mt-4 grid grid-cols-2 gap-3 sm:mt-5 xl:grid-cols-4">
              {Array.from({ length: 4 }).map((_, index) => (
                <StatSkeleton key={index} />
              ))}
            </div>
            <div className="mt-4 grid gap-4 md:grid-cols-2 sm:mt-5">
              <LargeCardSkeleton tall rows={2} className="min-h-[300px]" />
              <LargeCardSkeleton tall rows={2} className="min-h-[300px]" />
            </div>
            <div className="mt-4 grid gap-4 xl:grid-cols-[minmax(0,1.62fr)_minmax(290px,0.88fr)] sm:mt-5">
              <LargeCardSkeleton tall rows={1} className="min-h-[320px]" />
              <LargeCardSkeleton rows={4} className="min-h-[320px]" />
            </div>
            <div className="mt-4 grid gap-4 xl:grid-cols-2 sm:mt-5">
              <RowListSkeleton rows={3} />
              <RowListSkeleton rows={3} />
            </div>
          </>
        )}

        {variant === "assets" && <RowListSkeleton rows={5} />}

        {variant === "history" && (
          <>
            <div className="surface-card mt-6 flex items-center gap-5 px-5 py-4 sm:px-6">
              <Bone className="h-3 w-28" />
              <Bone className="h-3 w-28" />
              <Bone className="h-3 w-24" />
            </div>
            <RowListSkeleton rows={6} />
          </>
        )}

        {variant === "accounts" && (
          <div className="mt-6 grid items-start gap-4 sm:mt-7 xl:grid-cols-2 xl:gap-5">
            <LargeCardSkeleton tall rows={4} className="min-h-[390px]" />
            <LargeCardSkeleton tall rows={4} className="min-h-[390px]" />
            <div className="surface-card hidden min-h-[240px] p-6 xl:block">
              <Bone className="h-2 w-32 rounded-full bg-mint/[0.075]" />
              <Bone className="mt-3 h-5 w-48 rounded-lg" />
              <Bone className="mt-3 h-2.5 w-full" />
              <Bone className="mt-2 h-2.5 w-5/6" />
              <Bone className="mt-6 h-28 w-full rounded-2xl bg-white/[0.03]" />
            </div>
          </div>
        )}

        {variant === "analytics" && (
          <>
            <SimulatorSkeleton />
            <div className="mt-4 grid grid-cols-2 gap-3 sm:mt-5 xl:grid-cols-4">
              {Array.from({ length: 4 }).map((_, index) => (
                <StatSkeleton key={index} />
              ))}
            </div>
            <div className="mt-4 grid gap-4 xl:grid-cols-[minmax(0,1.55fr)_minmax(290px,0.95fr)] sm:mt-5">
              <LargeCardSkeleton tall rows={1} className="min-h-[420px]" />
              <LargeCardSkeleton rows={5} className="min-h-[420px]" />
            </div>
            <div className="mt-4 grid gap-4 xl:grid-cols-2 sm:mt-5">
              <LargeCardSkeleton rows={4} />
              <LargeCardSkeleton rows={4} />
            </div>
          </>
        )}

        {variant === "settings" && (
          <div className="mt-7 grid items-start gap-4 sm:mt-8 xl:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] xl:gap-5">
            <div className="space-y-4 xl:space-y-5">
              <LargeCardSkeleton rows={3} className="min-h-[270px]" />
              <LargeCardSkeleton rows={3} className="min-h-[250px]" />
            </div>
            <div className="space-y-4 xl:space-y-5">
              <LargeCardSkeleton rows={4} className="min-h-[320px]" />
              <LargeCardSkeleton rows={4} className="min-h-[300px]" />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
