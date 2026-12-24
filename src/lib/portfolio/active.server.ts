import { cookies } from "next/headers";
import { ACTIVE_PORTFOLIO_COOKIE, chooseActivePortfolio } from "./active";

/**
 * Resuelve la cuenta activa en servidor: primero `?cuenta=`, después la cookie
 * persistente y, por último, el primer portafolio del usuario.
 */
export async function resolveActivePortfolio<T extends { id: string }>(
  portfolios: readonly T[],
  requestedId?: string | null,
): Promise<T | null> {
  const cookieStore = await cookies();
  const fromCookie = cookieStore.get(ACTIVE_PORTFOLIO_COOKIE)?.value;
  return chooseActivePortfolio(portfolios, requestedId?.trim() || undefined, fromCookie);
}
