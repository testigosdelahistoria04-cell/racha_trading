import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { BrandLockup } from "@/components/brand/Brand";

export default function NotFound() {
  return (
    <main className="login-canvas relative flex min-h-dvh flex-col items-center justify-center px-5 py-12">
      <div className="w-full max-w-[480px] text-center">
        <div className="flex justify-center">
          <BrandLockup href="/" size="md" />
        </div>

        <p className="eyebrow mt-12 text-mint/80">Error 404</p>
        <h1 className="mt-4 text-[clamp(2.4rem,8vw,3.6rem)] font-semibold leading-[0.98] tracking-[-0.06em] text-ink">
          Fuera del gráfico.
        </h1>
        <p className="mx-auto mt-4 max-w-sm text-[14px] leading-[1.75] text-mist">
          La página que buscas no existe o cambió de lugar. Tu diario sigue intacto en el panel.
        </p>

        <Link href="/" className="btn-primary mt-8 w-full sm:w-auto sm:px-7">
          <ArrowLeft className="size-4" aria-hidden="true" />
          Volver al panel
        </Link>
      </div>
    </main>
  );
}
