import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { cache } from "react";
import { getSupabaseConfig } from "./config";

/**
 * Cliente de Supabase para Server Components, Server Actions y Route Handlers.
 *
 * Se crea uno nuevo por petición. El proxy se encarga de refrescar la sesión;
 * aquí, si un Server Component intenta escribir una cookie, se ignora sin ruido.
 */
export async function createSupabaseServerClient() {
  const config = getSupabaseConfig();
  if (!config) return null;

  const cookieStore = await cookies();

  return createServerClient(config.url, config.anonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => {
            cookieStore.set(name, value, options);
          });
        } catch {
          // Los Server Components no pueden escribir cookies. El proxy ya
          // renovó la sesión antes de llegar aquí.
        }
      },
    },
  });
}

/**
 * Usuario autenticado de la petición actual. `getUser()` valida el token
 * contra Supabase Auth (no confía ciegamente en el contenido de la cookie).
 * Se memoiza por petición para evitar llamadas repetidas en layout + página.
 */
export const getServerSession = cache(async () => {
  const configured = getSupabaseConfig() !== null;
  if (!configured) {
    return { configured: false, user: null } as const;
  }

  try {
    const supabase = await createSupabaseServerClient();
    if (!supabase) return { configured: false, user: null } as const;

    const { data, error } = await supabase.auth.getUser();
    if (error) return { configured: true, user: null } as const;

    return { configured: true, user: data.user } as const;
  } catch {
    return { configured: true, user: null } as const;
  }
});
