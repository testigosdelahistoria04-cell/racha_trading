import { redirect } from "next/navigation";
import { AppShell } from "@/components/layout/AppShell";
import { getPortfolioAssetLinks, getPortfolios } from "@/lib/data/workspace";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { getProxyValidatedSession } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

/**
 * Layout de todas las rutas privadas. El proxy ya validó y refrescó la sesión
 * contra Supabase Auth en esta petición; aquí la reutilizamos con getSession()
 * para evitar un segundo viaje de red. Si no hay sesión, se redirige igualmente.
 * Las consultas de layout y página se comparten mediante el caché de React.
 */
export default async function ProtectedLayout({ children }: { children: React.ReactNode }) {
  if (!isSupabaseConfigured()) {
    redirect("/login");
  }

  const { user } = await getProxyValidatedSession();

  if (!user) {
    redirect("/login");
  }

  const [portfoliosResult, linksResult] = await Promise.all([
    getPortfolios(),
    getPortfolioAssetLinks(),
  ]);

  return (
    <AppShell
      userEmail={user.email ?? "Cuenta privada"}
      portfolios={portfoliosResult.data ?? []}
      links={linksResult.data ?? []}
    >
      {children}
    </AppShell>
  );
}
