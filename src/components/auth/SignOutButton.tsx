"use client";

import { LoaderCircle, LogOut } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { cn } from "@/lib/format";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

type SignOutButtonProps = {
  variant?: "full" | "icon";
  className?: string;
};

/**
 * Cierra la sesión en Supabase (con intento local como respaldo) y vuelve al
 * login. El router se refresca para no dejar árboles RSC con datos anteriores.
 */
export function SignOutButton({ variant = "full", className }: SignOutButtonProps) {
  const router = useRouter();
  const [isSigningOut, setIsSigningOut] = useState(false);

  async function handleSignOut() {
    if (isSigningOut) return;
    setIsSigningOut(true);

    const supabase = getSupabaseBrowserClient();

    try {
      if (supabase) {
        const { error } = await supabase.auth.signOut();
        if (error) {
          // Si el servidor no responde, al menos se limpia la sesión local.
          await supabase.auth.signOut({ scope: "local" });
        }
      }
    } catch {
      try {
        await supabase?.auth.signOut({ scope: "local" });
      } catch {
        // La navegación siguiente mostrará el estado real de la sesión.
      }
    }

    router.replace("/login");
    router.refresh();
  }

  if (variant === "icon") {
    return (
      <button
        type="button"
        onClick={handleSignOut}
        disabled={isSigningOut}
        aria-label="Cerrar sesión"
        title="Cerrar sesión"
        className={cn(
          "inline-flex size-10 shrink-0 items-center justify-center rounded-xl text-dim",
          "transition-colors duration-150 hover:bg-coral/[0.08] hover:text-[#ffb5aa]",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mint/60",
          "disabled:cursor-wait disabled:opacity-50",
          className,
        )}
      >
        {isSigningOut ? (
          <LoaderCircle className="size-[17px] animate-spin" aria-hidden="true" />
        ) : (
          <LogOut className="size-[17px]" strokeWidth={1.8} aria-hidden="true" />
        )}
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={handleSignOut}
      disabled={isSigningOut}
      className={cn(
        "inline-flex min-h-12 w-full items-center justify-center gap-2.5 rounded-[14px] border border-line bg-white/[0.02] px-4",
        "text-[13px] font-semibold text-mist transition-colors duration-150",
        "hover:border-coral/25 hover:bg-coral/[0.06] hover:text-[#ffbcb2]",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mint/60",
        "disabled:cursor-wait disabled:opacity-55",
        className,
      )}
    >
      {isSigningOut ? (
        <LoaderCircle className="size-[17px] animate-spin" aria-hidden="true" />
      ) : (
        <LogOut className="size-[17px]" strokeWidth={1.8} aria-hidden="true" />
      )}
      {isSigningOut ? "Cerrando sesión…" : "Cerrar sesión"}
    </button>
  );
}
