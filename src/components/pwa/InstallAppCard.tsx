"use client";

import { Check, Download, LoaderCircle, Smartphone } from "lucide-react";
import { useEffect, useState } from "react";
import { BrandMark } from "@/components/brand/Brand";
import {
  APP_INSTALLED_EVENT,
  INSTALL_PROMPT_READY_EVENT,
  announceAppInstalled,
  announceInstallPrompt,
  clearStoredInstallPrompt,
  getStoredInstallPrompt,
  isIosDevice,
  isStandaloneMode,
  storeInstallPrompt,
} from "@/lib/pwa/install";

const benefits = [
  "Acceso directo desde tu pantalla de inicio",
  "Se abre a pantalla completa, sin barra del navegador",
  "Mismo inicio de sesión y las mismas reglas RLS",
] as const;

/** Tarjeta de Ajustes para instalar la PWA con el prompt nativo o instrucciones. */
export function InstallAppCard() {
  const [isInstalled, setIsInstalled] = useState(false);
  const [canPrompt, setCanPrompt] = useState(false);
  const [isPrompting, setIsPrompting] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const [isIos, setIsIos] = useState(false);

  useEffect(() => {
    const media = window.matchMedia("(display-mode: standalone)");

    const syncInstalled = () => setIsInstalled(isStandaloneMode());
    const syncPrompt = () => setCanPrompt(Boolean(getStoredInstallPrompt()));

    const handlePrompt = (event: Event) => {
      storeInstallPrompt(event);
      setCanPrompt(true);
    };

    const handlePromptReady = () => syncPrompt();

    const handleInstalled = () => {
      clearStoredInstallPrompt();
      setCanPrompt(false);
      setIsInstalled(true);
      setShowHelp(false);
    };

    syncInstalled();
    syncPrompt();
    setIsIos(isIosDevice());

    media.addEventListener("change", syncInstalled);
    window.addEventListener("beforeinstallprompt", handlePrompt);
    window.addEventListener(INSTALL_PROMPT_READY_EVENT, handlePromptReady);
    window.addEventListener("appinstalled", handleInstalled);
    window.addEventListener(APP_INSTALLED_EVENT, handleInstalled);

    return () => {
      media.removeEventListener("change", syncInstalled);
      window.removeEventListener("beforeinstallprompt", handlePrompt);
      window.removeEventListener(INSTALL_PROMPT_READY_EVENT, handlePromptReady);
      window.removeEventListener("appinstalled", handleInstalled);
      window.removeEventListener(APP_INSTALLED_EVENT, handleInstalled);
    };
  }, []);

  async function handleInstall() {
    if (isInstalled || isPrompting) return;

    const promptEvent = getStoredInstallPrompt();

    if (!promptEvent) {
      setShowHelp((visible) => !visible);
      return;
    }

    setIsPrompting(true);

    try {
      await promptEvent.prompt();
      const choice = await promptEvent.userChoice;

      if (choice.outcome === "accepted") {
        setIsInstalled(true);
        announceAppInstalled();
      } else {
        setShowHelp(true);
      }
    } catch {
      setShowHelp(true);
    } finally {
      clearStoredInstallPrompt();
      setCanPrompt(false);
      setIsPrompting(false);
      announceInstallPrompt();
    }
  }

  const buttonLabel = isInstalled
    ? "Aplicación instalada"
    : isPrompting
      ? "Abriendo instalador…"
      : canPrompt
        ? "Instalar aplicación"
        : showHelp
          ? "Ocultar indicaciones"
          : "Cómo instalarla";

  return (
    <section className="surface-card overflow-hidden" aria-labelledby="install-app-title">
      <div className="flex items-start gap-4 p-5 pb-4 sm:p-6 sm:pb-4">
        <BrandMark className="size-12 shrink-0" />
        <div className="min-w-0">
          <p className="eyebrow text-mint/75">Aplicación</p>
          <h2
            id="install-app-title"
            className="mt-2 text-[19px] font-semibold tracking-[-0.03em] text-ink"
          >
            Llévate Racha contigo
          </h2>
          <p className="mt-2 text-[13px] leading-relaxed text-mist">
            Instálala en tu pantalla de inicio y ábrela como una app. Sin tienda ni descargas
            pesadas.
          </p>
        </div>
      </div>

      <div className="px-5 pb-5 sm:px-6 sm:pb-6">
        <ul className="space-y-2.5">
          {benefits.map((benefit) => (
            <li key={benefit} className="flex items-start gap-2.5 text-[12px] leading-relaxed text-mist">
              <span className="mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full border border-mint/20 bg-mint/[0.07] text-mint">
                <Check className="size-2.5" strokeWidth={2.5} aria-hidden="true" />
              </span>
              <span>{benefit}</span>
            </li>
          ))}
        </ul>

        <button
          type="button"
          onClick={handleInstall}
          disabled={isInstalled || isPrompting}
          aria-expanded={!isInstalled && !canPrompt ? showHelp : undefined}
          className="mt-5 inline-flex min-h-12 w-full items-center justify-center gap-2.5 rounded-[14px] border border-mint/20 bg-mint/[0.075] px-4 text-[13px] font-bold text-mint transition-colors duration-150 hover:border-mint/30 hover:bg-mint/[0.11] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mint/55 disabled:cursor-default disabled:border-line disabled:bg-white/[0.02] disabled:text-mist disabled:opacity-80"
        >
          {isInstalled ? (
            <Check className="size-4" strokeWidth={2.1} aria-hidden="true" />
          ) : isPrompting ? (
            <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
          ) : (
            <Smartphone className="size-4" strokeWidth={1.8} aria-hidden="true" />
          )}
          {buttonLabel}
        </button>

        {showHelp && !isInstalled ? (
          <div className="mt-3 rounded-2xl border border-line bg-[#080d0a] px-4 py-3.5 text-[12px] leading-[1.75] text-mist">
            <p className="flex items-center gap-2 font-semibold text-ink">
              <Download className="size-3.5 text-mint/80" aria-hidden="true" />
              {isIos ? "Instalar en iPhone o iPad" : "Instalar desde tu navegador"}
            </p>
            <p className="mt-1.5">
              {isIos
                ? "Abre Racha en Safari, pulsa el botón Compartir y elige «Añadir a pantalla de inicio»."
                : "Abre el menú del navegador (⋮ o ⋯) y elige «Instalar aplicación» o «Añadir a pantalla de inicio». En Chrome o Edge también verás el icono de instalar en la barra de direcciones."}
            </p>
          </div>
        ) : null}
      </div>
    </section>
  );
}
