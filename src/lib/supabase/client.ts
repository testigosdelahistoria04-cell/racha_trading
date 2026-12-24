"use client";

import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getSupabaseConfig } from "./config";

let browserClient: SupabaseClient | null = null;

/**
 * Cliente de Supabase para Client Components.
 *
 * `createBrowserClient` guarda la sesión en cookies para que el servidor y el
 * proxy puedan leerla. Se reutiliza una sola instancia en el navegador.
 */
export function getSupabaseBrowserClient(): SupabaseClient | null {
  if (browserClient) return browserClient;

  const config = getSupabaseConfig();
  if (!config) return null;

  browserClient = createBrowserClient(config.url, config.anonKey);
  return browserClient;
}
