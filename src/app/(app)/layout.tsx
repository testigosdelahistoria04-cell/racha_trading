import { redirect } from "next/navigation";
import { AppShell } from "@/components/layout/AppShell";
import { getPortfolioAssetLinks, getPortfolios } from "@/lib/data/workspace";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { getServerSession } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

/**
 * Layout de todas las rutas privadas. El proxy ya filtra, pero aquí se vuelve
 * a validar la sesión contra Supabase Auth antes de renderizar datos.
 */
export default async function ProtectedLayout({ children }: { children: React.ReactNode }) {
  if (!isSupabaseConfigured()) {
    redirect("/login");
  }

  const { user } = await getServerSession();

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
