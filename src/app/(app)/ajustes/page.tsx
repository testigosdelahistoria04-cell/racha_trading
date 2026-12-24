import { Database, Lock, ShieldCheck } from "lucide-react";
import { redirect } from "next/navigation";
import { SignOutButton } from "@/components/auth/SignOutButton";
import { ExportCsvCard } from "@/components/export/ExportCsvCard";
import { UserAvatar } from "@/components/layout/UserAvatar";
import { InstallAppCard } from "@/components/pwa/InstallAppCard";
import { PageHeader } from "@/components/ui/PageHeader";
import type { CsvExportRow } from "@/lib/csvExport";
import { getPortfolios, getTradesForPortfolio } from "@/lib/data/workspace";
import { resolveActivePortfolio } from "@/lib/portfolio/active.server";
import { getSupabaseProjectHost } from "@/lib/supabase/config";
import { getProxyValidatedSession } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Ajustes",
};

const securityItems = [
  {
    icon: Lock,
    title: "Aislamiento por usuario",
    description:
      "Las políticas RLS solo devuelven las filas que pertenecen a tu sesión. El catálogo de activos es compartido y editable desde la app.",
  },
  {
    icon: Database,
    title: "Datos reales, no demo",
    description:
      "La tabla de operaciones nace en cero. No hay backtests ni registros de ejemplo que ensucien tus métricas.",
  },
  {
    icon: ShieldCheck,
    title: "Capturas privadas",
    description:
      "El bucket trade-images es privado: cada archivo vive en una carpeta con tu identificador de usuario.",
  },
] as const;

export default async function SettingsPage() {
  const { user } = await getProxyValidatedSession();
  if (!user) redirect("/login");

  const email = user.email ?? "Cuenta privada";
  const projectHost = getSupabaseProjectHost();

  const portfoliosResult = await getPortfolios();
  const portfolios = portfoliosResult.data ?? [];
  const activePortfolio = await resolveActivePortfolio(portfolios);

  const tradesByPortfolio = await Promise.all(
    portfolios.map(async (portfolio) => ({
      portfolio,
      result: await getTradesForPortfolio(portfolio.id),
    })),
  );

  const allRows: CsvExportRow[] = [];
  let activeRows: CsvExportRow[] = [];
  let tradeError: string | null = null;

  for (const item of tradesByPortfolio) {
    if (item.result.error && !tradeError) tradeError = item.result.error.message;

    const rows: CsvExportRow[] = (item.result.data ?? []).map((trade) => ({
      cuenta: item.portfolio.nombre,
      fecha_operativa: trade.fecha_operativa,
      simbolo: trade.asset?.simbolo ?? "—",
      resultado_r: Number(trade.resultado_r),
      rr_planificado: Number(trade.rr_planificado),
      etiqueta_ejecucion: trade.etiqueta_ejecucion,
      notas: trade.notas,
      created_at: trade.created_at,
    }));

    allRows.push(...rows);
    if (activePortfolio?.id === item.portfolio.id) activeRows = rows;
  }

  const exportError = portfoliosResult.error?.message ?? tradeError;

  return (
    <div className="pb-1">
      <PageHeader
        eyebrow="Configuración"
        title={
          <>
            Tu cuenta, <span className="text-mint">tu app, tus datos.</span>
          </>
        }
        description="Sesión, instalación, privacidad y respaldo. Lo esencial, sin vueltas."
      />

      <div className="mt-7 grid items-start gap-4 sm:mt-8 xl:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] xl:gap-5">
        <div className="space-y-4 xl:space-y-5">
          {/* Sesión */}
          <section
            className="surface-card rise-late overflow-hidden"
            aria-labelledby="session-title"
          >
            <div className="hairline-top" aria-hidden="true" />
            <div className="p-5 sm:p-6">
              <div className="flex items-center justify-between gap-3">
                <p className="eyebrow text-mint/75">Sesión activa</p>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-mint/15 bg-mint/[0.05] px-2.5 py-1 font-mono text-[9px] font-medium uppercase tracking-[0.12em] text-mint/85">
                  <span className="size-1.5 rounded-full bg-mint" aria-hidden="true" />
                  Verificada
                </span>
              </div>

              <div className="mt-5 flex items-center gap-4">
                <UserAvatar email={email} className="size-14 text-[18px]" />
                <div className="min-w-0">
                  <h2
                    id="session-title"
                    className="text-[20px] font-semibold tracking-[-0.035em] text-ink"
                  >
                    Cuenta personal
                  </h2>
                  <p
                    className="mt-1 truncate font-mono text-[11.5px] text-mist"
                    title={email}
                  >
                    {email}
                  </p>
                </div>
              </div>

              <dl className="mt-5 divide-y divide-line overflow-hidden rounded-2xl border border-line bg-[#080d0a]">
                <div className="flex items-center justify-between gap-4 px-4 py-3">
                  <dt className="text-[11.5px] text-dim">Acceso</dt>
                  <dd className="text-[12px] font-semibold text-ink">Correo y contraseña</dd>
                </div>
                <div className="flex items-center justify-between gap-4 px-4 py-3">
                  <dt className="text-[11.5px] text-dim">Proveedor</dt>
                  <dd className="text-[12px] font-semibold text-ink">Supabase Auth</dd>
                </div>
                <div className="flex items-center justify-between gap-4 px-4 py-3">
                  <dt className="text-[11.5px] text-dim">Renovación de sesión</dt>
                  <dd className="text-[12px] font-semibold text-ink">Automática</dd>
                </div>
              </dl>

              <p className="mt-3 text-[11px] leading-[1.7] text-dim">
                Al cerrar sesión se limpian las cookies de acceso de este dispositivo y vuelves a
                la pantalla de inicio.
              </p>

              <SignOutButton className="mt-5" />
            </div>
          </section>

          <div className="rise-later">
            <InstallAppCard />
          </div>
        </div>

        <div className="space-y-4 xl:space-y-5">
        {/* Privacidad */}
        <section
          className="surface-card rise-later overflow-hidden"
          aria-labelledby="privacy-title"
        >
          <div className="hairline-top" aria-hidden="true" />
          <div className="p-5 sm:p-6">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="eyebrow text-mint/75">Privacidad</p>
                <h2
                  id="privacy-title"
                  className="mt-2 text-[19px] font-semibold tracking-[-0.03em] text-ink"
                >
                  Tus datos son solo tuyos.
                </h2>
              </div>
              <span className="flex size-10 shrink-0 items-center justify-center rounded-[13px] border border-mint/15 bg-mint/[0.045] text-mint/80">
                <ShieldCheck className="size-[18px]" strokeWidth={1.75} aria-hidden="true" />
              </span>
            </div>

            <p className="mt-3 text-[13px] leading-[1.75] text-mist">
              Racha no vende ni comparte tu historial. Cada consulta se ejecuta con tu sesión y
              las políticas RLS de tu propio proyecto de Supabase.
            </p>

            <ul className="mt-6 space-y-4">
              {securityItems.map((item) => {
                const Icon = item.icon;

                return (
                  <li key={item.title} className="flex items-start gap-3">
                    <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-[10px] border border-line bg-white/[0.02] text-mint/75">
                      <Icon className="size-[14px]" strokeWidth={1.85} aria-hidden="true" />
                    </span>
                    <div>
                      <p className="text-[12.5px] font-semibold tracking-[-0.01em] text-ink">
                        {item.title}
                      </p>
                      <p className="mt-1 text-[11.5px] leading-[1.7] text-dim">
                        {item.description}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>

          <div className="border-t border-line bg-white/[0.012] px-5 py-3.5 sm:px-6">
            <div className="flex items-center justify-between gap-4 text-[11px]">
              <span className="shrink-0 text-dim">Proyecto Supabase</span>
              <span
                className="min-w-0 truncate font-mono text-[10.5px] text-mist"
                title={projectHost ?? undefined}
              >
                {projectHost ?? "No conectado"}
              </span>
            </div>
          </div>
        </section>

          <div className="rise-later">
            <ExportCsvCard
              activePortfolioName={activePortfolio?.nombre ?? null}
              activeRows={activeRows}
              allRows={allRows}
              totalAccounts={portfolios.length}
              error={exportError}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
