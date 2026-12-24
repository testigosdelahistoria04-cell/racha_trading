/** Nombre de la cookie que recuerda la cuenta activa entre páginas. */
export const ACTIVE_PORTFOLIO_COOKIE = "racha-cuenta";

/** Devuelve el primer portafolio que coincida con alguno de los ids candidatos; si no, el primero. */
export function chooseActivePortfolio<T extends { id: string }>(
  portfolios: readonly T[],
  ...candidateIds: Array<string | null | undefined>
): T | null {
  if (portfolios.length === 0) return null;

  for (const candidate of candidateIds) {
    if (!candidate) continue;
    const found = portfolios.find((portfolio) => portfolio.id === candidate);
    if (found) return found;
  }

  return portfolios[0];
}

/** Lee una cookie concreta en el navegador (p. ej. para resolver la cuenta activa al abrir un modal). */
export function readClientCookie(name: string): string | null {
  if (typeof document === "undefined") return null;

  const prefix = `${name}=`;
  const found = document.cookie
    .split("; ")
    .find((entry) => entry.startsWith(prefix));

  if (!found) return null;

  try {
    return decodeURIComponent(found.slice(prefix.length));
  } catch {
    return null;
  }
}

/** Persiste la cuenta activa en una cookie de un año (o la borra si se pasa null). */
export function writeClientActivePortfolioCookie(portfolioId: string | null): void {
  if (typeof document === "undefined") return;

  const secure = window.location.protocol === "https:" ? "; secure" : "";

  if (!portfolioId) {
    document.cookie = `${ACTIVE_PORTFOLIO_COOKIE}=; path=/; max-age=0; samesite=lax${secure}`;
    return;
  }

  document.cookie = `${ACTIVE_PORTFOLIO_COOKIE}=${encodeURIComponent(portfolioId)}; path=/; max-age=31536000; samesite=lax${secure}`;
}
