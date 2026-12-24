"use client";

import { RefreshCw, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useEffect } from "react";

export default function ErrorBoundary({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("[racha] Error no controlado en la interfaz:", error);
  }, [error]);

  return (
    <main className="login-canvas relative flex min-h-dvh flex-col items-center justify-center px-5 py-12">
      <section className="surface-card w-full max-w-[500px] p-6 text-center sm:p-9" role="alert">
        <span className="mx-auto flex size-12 items-center justify-center rounded-2xl border border-gold/20 bg-gold/[0.07] text-gold">
          <TriangleAlert className="size-5" strokeWidth={1.8} aria-hidden="true" />
        </span>
        <p className="eyebrow mt-6 text-gold/80">Algo se detuvo</p>
        <h1 className="mt-3 text-[30px] font-semibold leading-[1.05] tracking-[-0.05em] text-ink">
          No pudimos pintar esta vista.
        </h1>
        <p className="mx-auto mt-3 max-w-sm text-[13.5px] leading-[1.75] text-mist">
          Tus datos siguen a salvo en Supabase. Prueba a recargar la vista; si el problema
          continúa, vuelve al panel.
        </p>
        <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:justify-center">
          <button type="button" onClick={reset} className="btn-primary px-6">
            <RefreshCw className="size-4" aria-hidden="true" />
            Reintentar
          </button>
          <Link href="/" className="btn-ghost px-6">
            Ir al panel
          </Link>
        </div>
      </section>
    </main>
  );
}
