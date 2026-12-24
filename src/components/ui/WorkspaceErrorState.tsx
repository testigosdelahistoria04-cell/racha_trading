import { RefreshCw, TriangleAlert } from "lucide-react";
import type { WorkspaceError } from "@/lib/data/workspace";

type WorkspaceErrorStateProps = {
  error: WorkspaceError;
};

/**
 * Estado de error para las consultas del espacio de trabajo.
 * «Reintentar» recarga la misma URL (href vacío) para no perder parámetros.
 */
export function WorkspaceErrorState({ error }: WorkspaceErrorStateProps) {
  const title =
    error.kind === "schema_missing"
      ? "Falta preparar la base de datos"
      : error.kind === "permission"
        ? "Tu sesión necesita renovarse"
        : "No pudimos abrir tu espacio";

  return (
    <section
      role="alert"
      className="surface-card rise-late overflow-hidden border-gold/15"
      aria-labelledby="workspace-error-title"
    >
      <div className="hairline-top" aria-hidden="true" />
      <div className="flex flex-col gap-5 p-5 sm:flex-row sm:items-start sm:justify-between sm:p-7">
        <div className="flex items-start gap-4">
          <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl border border-gold/20 bg-gold/[0.07] text-gold">
            <TriangleAlert className="size-[19px]" strokeWidth={1.8} aria-hidden="true" />
          </span>
          <div>
            <p className="eyebrow text-gold/80">
              {error.kind === "schema_missing" ? "Un paso pendiente" : "Algo no respondió"}
            </p>
            <h2
              id="workspace-error-title"
              className="mt-2 text-[19px] font-semibold tracking-[-0.025em] text-ink"
            >
              {title}
            </h2>
            <p className="mt-2 max-w-xl text-[13.5px] leading-relaxed text-mist">{error.message}</p>
          </div>
        </div>

        <a href="" className="btn-ghost shrink-0 self-start px-4">
          <RefreshCw className="size-3.5" aria-hidden="true" />
          Reintentar
        </a>
      </div>
    </section>
  );
}
