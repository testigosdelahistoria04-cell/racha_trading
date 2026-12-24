/**
 * Devuelve un destino interno seguro para después del login.
 * Rechaza URLs absolutas, protocol-relative y cualquier intento de salir del sitio.
 */
export function sanitizeNextPath(value: string | null | undefined): string {
  if (!value) return "/";
  if (value.length > 512) return "/";
  if (!value.startsWith("/") || value.startsWith("//")) return "/";
  if (value.includes("\\") || /[\u0000-\u001f\u007f]/.test(value)) return "/";
  if (value === "/login" || value.startsWith("/login?") || value.startsWith("/login/")) return "/";

  try {
    const parsed = new URL(value, "https://racha.local");
    if (parsed.origin !== "https://racha.local") return "/";
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return "/";
  }
}

type AuthErrorLike = {
  message?: string;
  code?: string;
  status?: number;
};

/** Traduce errores de Supabase Auth a mensajes claros, sin filtrar detalles. */
export function describeAuthError(error: AuthErrorLike): string {
  const code = error.code ?? "";
  const message = (error.message ?? "").toLowerCase();

  if (code === "invalid_credentials" || message.includes("invalid login credentials")) {
    return "El correo o la contraseña no son correctos. Vuelve a intentarlo.";
  }

  if (code === "email_not_confirmed" || message.includes("email not confirmed")) {
    return "Tu correo aún no está confirmado. Confírmalo o pide al administrador que active tu cuenta.";
  }

  if (code === "user_banned" || message.includes("user is banned")) {
    return "Esta cuenta está temporalmente bloqueada. Contacta al administrador.";
  }

  if (code === "over_request_rate_limit" || error.status === 429 || message.includes("rate limit")) {
    return "Demasiados intentos en poco tiempo. Espera unos minutos y vuelve a probar.";
  }

  if (error.status === 0 || message.includes("failed to fetch") || message.includes("network")) {
    return "No pudimos conectar con el servicio de acceso. Revisa tu conexión e inténtalo de nuevo.";
  }

  return "No pudimos iniciar sesión en este momento. Inténtalo de nuevo en unos segundos.";
}
