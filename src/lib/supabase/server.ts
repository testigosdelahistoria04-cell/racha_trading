import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { cache } from "react";
import { getSupabaseConfig } from "./config";

/**
 * Cliente de Supabase para Server Components, Server Actions y Route Handlers.
 *
 * Se crea uno nuevo por petición y se memoiza con `cache` para que todas las
 * consultas de layout y página compartan el mismo cliente. El proxy se encarga
 * de refrescar la sesión; aquí, si un Server Component intenta escribir una
 * cookie, se ignora sin ruido.
 */
export const createSupabaseServerClient = cache(async () => {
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
});

/**
 * Sesión verificada contra Supabase Auth (`getUser()`). Es una petición de red
 * y sigue siendo la opción correcta en rutas públicas como `/login`, donde el
 * proxy no garantiza una validación previa. Se memoiza por petición.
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

/**
 * Sesión leída de las cookies, sin pedir de nuevo el usuario a Supabase Auth.
 *
 * Uso exclusivo dentro de `(app)`, después de que `proxy.ts` ejecutó
 * `getUser()` y refrescó la sesión en esta misma petición. `getSession()` lee
 * el resultado ya emitido por el proxy, así que no añade un viaje de ida y
 * vuelta por cada navegación. La autorización real de los datos sigue estando
 * en las políticas RLS de Postgres, que validan el JWT en cada consulta.
 */
export const getProxyValidatedSession = cache(async () => {
  const configured = getSupabaseConfig() !== null;
  if (!configured) {
    return { configured: false, user: null } as const;
  }

  try {
    const supabase = await createSupabaseServerClient();
    if (!supabase) return { configured: false, user: null } as const;

    const { data, error } = await supabase.auth.getSession();
    const user = error ? null : (data.session?.user ?? null);
    return { configured: true, user } as const;
  } catch {
    return { configured: true, user: null } as const;
  }
});
