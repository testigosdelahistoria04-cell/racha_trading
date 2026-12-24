"use client";

import { ArrowRight, Eye, EyeOff, LoaderCircle, Lock, Mail, ShieldCheck, TriangleAlert } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useRef, useState, type FormEvent } from "react";
import { describeAuthError } from "@/lib/auth/redirect";
import { cn } from "@/lib/format";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

type LoginFormProps = {
  configured: boolean;
  nextPath: string;
};

export function LoginForm({ configured, nextPath }: LoginFormProps) {
  const router = useRouter();
  const emailId = useId();
  const passwordId = useId();
  const errorId = useId();
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSubmitting || !configured) return;

    setError(null);
    const cleanEmail = email.trim();

    if (!cleanEmail) {
      setError("Escribe tu correo electrónico para continuar.");
      emailRef.current?.focus();
      return;
    }

    if (!password) {
      setError("Escribe tu contraseña para continuar.");
      passwordRef.current?.focus();
      return;
    }

    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      setError(
        "Supabase aún no está configurado. Revisa tu archivo .env.local y reinicia la aplicación.",
      );
      return;
    }

    setIsSubmitting(true);

    try {
      const { error: authError } = await supabase.auth.signInWithPassword({
        email: cleanEmail,
        password,
      });

      if (authError) {
        setError(describeAuthError(authError));
        setIsSubmitting(false);
        return;
      }

      // La sesión ya vive en cookies; el proxy y el layout la validarán.
      router.replace(nextPath);
      router.refresh();
    } catch {
      setError(describeAuthError({ status: 0 }));
      setIsSubmitting(false);
    }
  }

  return (
    <div>
      <div className="mb-8">
        <p className="eyebrow inline-flex items-center gap-2.5 text-mint/80">
          <span className="size-1.5 rounded-full bg-mint shadow-[0_0_10px_rgba(132,239,179,0.75)]" />
          Acceso privado
        </p>
        <h1 className="mt-4 text-[2.35rem] font-semibold leading-[1.02] tracking-[-0.055em] text-ink sm:text-[2.75rem]">
          Vuelve a tu
          <br />
          <span className="text-mint">proceso.</span>
        </h1>
        <p className="mt-4 max-w-sm text-[0.95rem] leading-relaxed text-mist">
          Tu diario, tus cuentas y tus reglas en un mismo lugar. Inicia sesión para continuar.
        </p>
      </div>

      {!configured ? (
        <div
          role="status"
          className="mb-5 rounded-2xl border border-gold/20 bg-gold/[0.055] p-4"
        >
          <div className="flex gap-3">
            <TriangleAlert className="mt-0.5 size-4 shrink-0 text-gold" aria-hidden="true" />
            <div className="min-w-0">
              <p className="text-[13px] font-bold text-[#f4dcaa]">Falta conectar Supabase</p>
              <p className="mt-1.5 text-xs leading-relaxed text-[#c4b38d]">
                Crea <code className="rounded bg-black/25 px-1 py-0.5 font-mono">.env.local</code> a
                partir de <code className="rounded bg-black/25 px-1 py-0.5 font-mono">.env.example</code>,
                añade la URL y la clave anon de tu proyecto, y reinicia el servidor.
              </p>
            </div>
          </div>
        </div>
      ) : null}

      <form onSubmit={handleSubmit} className="space-y-5" aria-describedby={error ? errorId : undefined}>
        <div>
          <label
            htmlFor={emailId}
            className="mb-2 block text-[13px] font-semibold tracking-[-0.005em] text-[#d2ded6]"
          >
            Correo electrónico
          </label>
          <div className="relative">
            <Mail
              className="pointer-events-none absolute left-4 top-1/2 size-[17px] -translate-y-1/2 text-dim"
              strokeWidth={1.8}
              aria-hidden="true"
            />
            <input
              ref={emailRef}
              id={emailId}
              name="email"
              type="email"
              inputMode="email"
              autoComplete="email"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              required
              disabled={isSubmitting}
              value={email}
              onChange={(event) => {
                setEmail(event.target.value);
                if (error) setError(null);
              }}
              placeholder="tu@correo.com"
              aria-invalid={error && !email.trim() ? true : undefined}
              className="field h-[52px] min-h-[52px] pl-11 pr-4"
            />
          </div>
        </div>

        <div>
          <div className="mb-2 flex items-center justify-between gap-3">
            <label
              htmlFor={passwordId}
              className="block text-[13px] font-semibold tracking-[-0.005em] text-[#d2ded6]"
            >
              Contraseña
            </label>
            <span className="font-mono text-[9px] uppercase tracking-[0.14em] text-faint">
              Solo tú
            </span>
          </div>
          <div className="relative">
            <Lock
              className="pointer-events-none absolute left-4 top-1/2 size-[17px] -translate-y-1/2 text-dim"
              strokeWidth={1.8}
              aria-hidden="true"
            />
            <input
              ref={passwordRef}
              id={passwordId}
              name="password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              required
              disabled={isSubmitting}
              value={password}
              onChange={(event) => {
                setPassword(event.target.value);
                if (error) setError(null);
              }}
              placeholder="Tu contraseña"
              aria-invalid={error && password.length === 0 && email.trim() ? true : undefined}
              className="field h-[52px] min-h-[52px] pl-11 pr-13"
            />
            <button
              type="button"
              onClick={() => setShowPassword((visible) => !visible)}
              aria-label={showPassword ? "Ocultar contraseña" : "Mostrar contraseña"}
              aria-pressed={showPassword}
              disabled={isSubmitting}
              className={cn(
                "absolute right-1.5 top-1/2 flex size-10 -translate-y-1/2 items-center justify-center rounded-xl text-dim",
                "transition-colors duration-150 hover:bg-white/[0.045] hover:text-ink",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mint/60 disabled:opacity-40",
              )}
            >
              {showPassword ? (
                <EyeOff className="size-[17px]" strokeWidth={1.8} aria-hidden="true" />
              ) : (
                <Eye className="size-[17px]" strokeWidth={1.8} aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        {error ? (
          <div
            id={errorId}
            role="alert"
            aria-live="assertive"
            className="flex items-start gap-2.5 rounded-2xl border border-coral/20 bg-coral/[0.065] px-4 py-3 text-[13px] leading-relaxed text-[#ffc1b8]"
          >
            <TriangleAlert className="mt-0.5 size-4 shrink-0 text-coral" aria-hidden="true" />
            <p>{error}</p>
          </div>
        ) : null}

        <button
          type="submit"
          disabled={!configured || isSubmitting}
          className="btn-primary group mt-1 w-full"
        >
          {isSubmitting ? (
            <>
              <LoaderCircle className="size-[18px] animate-spin" aria-hidden="true" />
              Verificando acceso…
            </>
          ) : (
            <>
              Entrar al panel
              <ArrowRight
                className="size-[18px] transition-transform duration-200 group-hover:translate-x-0.5"
                aria-hidden="true"
              />
            </>
          )}
        </button>
      </form>

      <div className="mt-7 flex items-center gap-3">
        <span className="h-px flex-1 bg-line" aria-hidden="true" />
        <ShieldCheck className="size-3.5 text-faint" aria-hidden="true" />
        <span className="h-px flex-1 bg-line" aria-hidden="true" />
      </div>

      <p className="mt-4 inline-flex w-full items-start justify-center gap-2 text-center text-[11.5px] leading-relaxed text-dim">
        <Lock className="mt-0.5 size-3 shrink-0" aria-hidden="true" />
        <span>
          Acceso restringido. Tu sesión se verifica con Supabase Auth y tus datos se aíslan con
          RLS.
        </span>
      </p>
    </div>
  );
}
