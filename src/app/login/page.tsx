import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { BrandLockup } from "@/components/brand/Brand";
import { LoginForm } from "@/components/auth/LoginForm";
import { sanitizeNextPath } from "@/lib/auth/redirect";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { getServerSession } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Iniciar sesión",
  description: "Entra a tu diario de trading Racha.",
};

export const dynamic = "force-dynamic";

type LoginPageProps = {
  searchParams: Promise<{ next?: string | string[] }>;
};

const principles = [
  {
    number: "01",
    title: "Multi-cuenta",
    description: "Cada cuenta conserva su capital, su riesgo y sus reglas.",
  },
  {
    number: "02",
    title: "Todo en R",
    description: "Resultados comparables, sin ruido ni atajos.",
  },
  {
    number: "03",
    title: "Solo lo real",
    description: "Tu diario arranca vacío. Sin backtests ni datos de demo.",
  },
] as const;

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const params = await searchParams;
  const nextParam = Array.isArray(params.next) ? params.next[0] : params.next;
  const nextPath = sanitizeNextPath(nextParam);
  const configured = isSupabaseConfigured();

  if (configured) {
    const { user } = await getServerSession();
    if (user) redirect(nextPath);
  }

  return (
    <main className="login-canvas grid min-h-dvh w-full grid-cols-1 lg:grid-cols-[1.06fr_minmax(460px,0.94fr)]">
      {/* Relato de marca: visible desde escritorio. En móvil manda el formulario. */}
      <section className="relative hidden min-h-dvh flex-col justify-between overflow-hidden border-r border-white/[0.055] px-12 py-11 lg:flex xl:px-18 xl:py-13 2xl:px-24">
        <div
          className="login-story-grid pointer-events-none absolute inset-0 -z-0 opacity-45"
          aria-hidden="true"
        />
        <div
          className="pointer-events-none absolute right-[-8rem] top-[9rem] -z-0 h-[32rem] w-[32rem] rounded-full border border-mint/[0.07]"
          aria-hidden="true"
        >
          <div className="absolute inset-12 rounded-full border border-mint/[0.055]" />
          <div className="absolute inset-24 rounded-full border border-mint/[0.045]" />
        </div>

        <header className="relative z-10 flex items-center justify-between gap-6">
          <BrandLockup href="/" size="lg" />
          <span className="inline-flex items-center gap-2 rounded-full border border-white/[0.075] bg-white/[0.025] px-3 py-1.5 font-mono text-[9px] font-medium uppercase tracking-[0.15em] text-mist/80">
            <span className="size-1.5 rounded-full bg-mint shadow-[0_0_8px_rgba(132,239,179,0.7)]" />
            PWA instalable
          </span>
        </header>

        <div className="relative z-10 my-12 max-w-[660px]">
          <div className="rise">
            <p className="eyebrow flex items-center gap-3 text-mint/80">
              <span className="h-px w-7 bg-mint/45" aria-hidden="true" />
              Disciplina sobre intuición
            </p>
            <h1 className="mt-6 text-[clamp(3.4rem,5.4vw,5.8rem)] font-semibold leading-[0.95] tracking-[-0.067em] text-ink">
              Opera con
              <br />
              intención.
              <br />
              <span className="text-mint">Revisa con datos.</span>
            </h1>
            <p className="mt-7 max-w-[31rem] text-[1.02rem] leading-[1.72] text-mist">
              Un diario para el trader que quiere entender su ventaja: cada operación, su riesgo y
              su resultado, sin adornos.
            </p>
          </div>

          <div className="rise-later mt-11 grid max-w-[590px] grid-cols-3 gap-5">
            {principles.map((principle) => (
              <div key={principle.number} className="border-l border-line-strong pl-4">
                <span className="font-mono text-[10px] font-medium tracking-[0.12em] text-mint/65">
                  {principle.number}
                </span>
                <p className="mt-2.5 text-[13px] font-bold tracking-[-0.01em] text-ink">
                  {principle.title}
                </p>
                <p className="mt-1.5 text-[11.5px] leading-[1.6] text-dim">
                  {principle.description}
                </p>
              </div>
            ))}
          </div>
        </div>

        <footer className="relative z-10 flex items-center justify-between gap-6 border-t border-white/[0.065] pt-6">
          <p className="font-mono text-[9px] font-medium uppercase tracking-[0.19em] text-dim">
            Registrar · Revisar · Ajustar
          </p>
          <p className="text-[11px] text-dim">Hecho para operar con calma.</p>
        </footer>
      </section>

      {/* Formulario de acceso. */}
      <section className="relative flex min-h-dvh flex-col bg-[#070b09]/75 px-5 pb-6 pt-7 sm:px-10 sm:pb-8 sm:pt-9 lg:px-14 lg:pb-8 lg:pt-10 xl:px-20 2xl:px-24">
        <header className="flex items-center justify-between gap-4 lg:hidden">
          <BrandLockup href="/" size="md" showTagline={false} />
          <span className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.07] bg-white/[0.025] px-2.5 py-1.5 font-mono text-[9px] uppercase tracking-[0.12em] text-dim">
            <span className="size-1.5 rounded-full bg-mint" aria-hidden="true" />
            Acceso privado
          </span>
        </header>

        <div className="flex flex-1 items-center justify-center py-10 sm:py-12 lg:py-6">
          <div className="rise-late w-full max-w-[404px]">
            <LoginForm configured={configured} nextPath={nextPath} />
          </div>
        </div>

        <footer className="mx-auto flex w-full max-w-[404px] items-center justify-between gap-3 text-[10.5px] text-faint">
          <span>© {new Date().getFullYear()} Racha</span>
          <span className="font-mono text-[9px] uppercase tracking-[0.16em]">
            Tu proceso · Tus datos
          </span>
        </footer>
      </section>
    </main>
  );
}
