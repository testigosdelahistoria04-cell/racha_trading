"use client";

import { ChevronDown, LoaderCircle, WalletCards } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTransition, type ChangeEvent } from "react";
import { writeClientActivePortfolioCookie } from "@/lib/portfolio/active";
import type { Portfolio } from "@/types/trading";

type AccountSwitcherProps = {
  portfolios: Pick<Portfolio, "id" | "nombre">[];
  selectedId: string;
  /** Ruta que se recarga con ?cuenta=…; por defecto, el panel. */
  basePath?: string;
};

/**
 * Selector de cuenta activa. Cambia el parámetro `?cuenta=` del panel para que
 * el Server Component vuelva a consultar las operaciones de esa cuenta.
 */
export function AccountSwitcher({
  portfolios,
  selectedId,
  basePath = "/",
}: AccountSwitcherProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  if (portfolios.length === 0) return null;

  function handleChange(event: ChangeEvent<HTMLSelectElement>) {
    const nextId = event.target.value;
    const safeBase = basePath.startsWith("/") ? basePath : "/";
    writeClientActivePortfolioCookie(nextId);

    startTransition(() => {
      router.push(`${safeBase}?cuenta=${encodeURIComponent(nextId)}`, { scroll: false });
    });
  }

  return (
    <div className="flex w-full flex-col gap-2 sm:w-auto sm:items-end">
      <span className="hidden font-mono text-[9px] font-medium uppercase tracking-[0.17em] text-faint sm:block">
        Cuenta activa
      </span>
      <div className="relative flex h-12 w-full min-w-[220px] items-center gap-2.5 rounded-2xl border border-line bg-[#090f0c] pl-3.5 pr-2 transition-[border-color,box-shadow] duration-150 focus-within:border-mint/35 focus-within:ring-4 focus-within:ring-mint/[0.07] sm:w-auto">
        <WalletCards className="size-4 shrink-0 text-mint" strokeWidth={1.9} aria-hidden="true" />
        <label htmlFor="account-switcher" className="sr-only">
          Cuenta activa
        </label>
        <select
          id="account-switcher"
          value={selectedId}
          onChange={handleChange}
          disabled={isPending || portfolios.length <= 1}
          aria-busy={isPending}
          className="h-full min-w-0 flex-1 cursor-pointer appearance-none truncate bg-transparent pr-7 text-[13px] font-semibold tracking-[-0.01em] text-ink outline-none disabled:cursor-default disabled:opacity-100"
        >
          {portfolios.map((portfolio) => (
            <option key={portfolio.id} value={portfolio.id} className="bg-[#0a100d] text-ink">
              {portfolio.nombre}
            </option>
          ))}
        </select>
        {isPending ? (
          <LoaderCircle
            className="pointer-events-none absolute right-3.5 top-1/2 size-4 -translate-y-1/2 animate-spin text-mint"
            aria-hidden="true"
          />
        ) : (
          <ChevronDown
            className="pointer-events-none absolute right-3.5 top-1/2 size-4 -translate-y-1/2 text-dim"
            strokeWidth={1.8}
            aria-hidden="true"
          />
        )}
      </div>
    </div>
  );
}
