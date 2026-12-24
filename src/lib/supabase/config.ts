/**
 * Configuración pública de Supabase.
 *
 * Solo se leen las claves `NEXT_PUBLIC_*` (URL del proyecto y clave anon /
 * publishable). La `service_role` nunca debe llegar al navegador.
 */
export type SupabaseConfig = {
  url: string;
  anonKey: string;
};

const PLACEHOLDER_HOSTS = new Set([
  "tu-proyecto.supabase.co",
  "your-project.supabase.co",
  // URL genérica que no apunta a ningún proyecto real.
  "supabase.co",
]);
const PLACEHOLDER_KEYS = new Set([
  "tu_clave_anon_publica",
  "tu_clave_anon",
  "your-anon-key",
  "your_anon_key",
  "pega_aqui_tu_publishable_key_completa",
]);

export function getSupabaseConfig(): SupabaseConfig | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();

  if (!url || !anonKey) return null;
  if (PLACEHOLDER_KEYS.has(anonKey.toLowerCase())) return null;

  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
    if (PLACEHOLDER_HOSTS.has(parsed.hostname)) return null;
    return { url: parsed.origin, anonKey };
  } catch {
    return null;
  }
}

export function isSupabaseConfigured(): boolean {
  return getSupabaseConfig() !== null;
}

/** Host público del proyecto, útil para mostrarlo en Ajustes. */
export function getSupabaseProjectHost(): string | null {
  const config = getSupabaseConfig();
  if (!config) return null;

  try {
    return new URL(config.url).host;
  } catch {
    return null;
  }
}
