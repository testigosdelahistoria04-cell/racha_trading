"use client";

import { LoaderCircle } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { BrandLockup } from "@/components/brand/Brand";
import { AppShell } from "@/components/layout/AppShell";
import { QuickTradeProvider } from "@/components/trades/QuickTradeProvider";
import { WorkspaceErrorState } from "@/components/ui/WorkspaceErrorState";
import { WorkspaceProvider, useWorkspace } from "./WorkspaceProvider";

function WorkspaceStatusScreen({
  message,
  error,
}: {
  message: string;
  error?: ReactNode;
}) {
  return (
    <div className="app-backdrop relative flex min-h-dvh flex-col items-center justify-center px-5 py-10">
      <div className="relative w-full max-w-md">
        <div className="mb-6 flex justify-center">
          <BrandLockup size="md" />
        </div>
        {error ?? (
          <div
            role="status"
            aria-busy="true"
            className="surface-card flex flex-col items-center gap-3 px-6 py-7 text-center"
          >
            <LoaderCircle className="size-5 animate-spin text-mint" aria-hidden="true" />
            <p className="text-[13px] font-semibold text-ink">{message}</p>
            <div className="h-1 w-36 overflow-hidden rounded-full bg-white/[0.05]" aria-hidden="true">
              <div className="h-full w-2/3 animate-pulse rounded-full bg-mint/60" />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * El layout privado es estático: no lee cookies ni consulta Supabase. El
 * workspace se carga una sola vez en el navegador y las rutas hijas son
 * Client Components estáticos alimentados por este contexto.
 */
function WorkspaceGate({ children }: { children: ReactNode }) {
  const router = useRouter();
  const { status, error, userEmail } = useWorkspace();

  useEffect(() => {
    if (status === "unauthenticated") {
      router.replace("/login");
    }
  }, [status, router]);

  if (status === "loading") {
    return <WorkspaceStatusScreen message="Cargando tu espacio de trabajo…" />;
  }

  if (status === "unauthenticated") {
    return <WorkspaceStatusScreen message="Tu sesión terminó. Llevándote al acceso…" />;
  }

  if (status === "error" || !userEmail) {
    return (
      <WorkspaceStatusScreen
        message="No pudimos cargar tu espacio"
        error={
          error ? (
            <WorkspaceErrorState error={error} />
          ) : (
            <p className="surface-card px-5 py-4 text-center text-[13px] text-mist">
              No pudimos identificar tu sesión. Recarga la página para volver a intentarlo.
            </p>
          )
        }
      />
    );
  }

  return (
    <QuickTradeProvider>
      <AppShell userEmail={userEmail}>{children}</AppShell>
    </QuickTradeProvider>
  );
}

export function WorkspaceShell({ children }: { children: ReactNode }) {
  return (
    <WorkspaceProvider>
      <WorkspaceGate>{children}</WorkspaceGate>
    </WorkspaceProvider>
  );
}
