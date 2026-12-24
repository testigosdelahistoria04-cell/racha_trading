import type { NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/proxy";

/**
 * En Next.js 16 el antiguo `middleware` se llama `proxy`.
 * Se ejecuta antes de renderizar y mantiene la sesión de Supabase al día.
 */
export async function proxy(request: NextRequest) {
  return updateSession(request);
}

export const config = {
  matcher: [
    /*
     * Todo excepto archivos estáticos de Next, imágenes optimizadas y los
     * recursos públicos de la PWA. `updateSession` también los ignora por si
     * acaso, pero excluirlos aquí evita trabajo innecesario.
     */
    "/((?!_next/static|_next/image|favicon.ico|icon\\.svg|icons/|manifest\\.json|sw\\.js|offline\\.html|robots\\.txt|sitemap\\.xml).*)",
  ],
};
