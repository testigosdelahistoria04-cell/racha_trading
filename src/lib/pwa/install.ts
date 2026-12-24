"use client";

/**
 * Utilidades para el flujo de instalación de la PWA.
 * `beforeinstallprompt` solo existe en navegadores compatibles (Chromium);
 * en iOS Safari se muestran indicaciones manuales.
 */
export type BeforeInstallPromptEvent = Event & {
  readonly platforms: string[];
  readonly userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
  prompt: () => Promise<void>;
};

type WindowWithInstallPrompt = Window & {
  __rachaInstallPrompt?: BeforeInstallPromptEvent | null;
};

export const INSTALL_PROMPT_READY_EVENT = "racha:installprompt";
export const APP_INSTALLED_EVENT = "racha:appinstalled";

function installWindow(): WindowWithInstallPrompt | null {
  if (typeof window === "undefined") return null;
  return window as WindowWithInstallPrompt;
}

/** Guarda el evento nativo y evita que el navegador muestre su propio banner. */
export function storeInstallPrompt(event: Event): BeforeInstallPromptEvent {
  event.preventDefault();
  const promptEvent = event as BeforeInstallPromptEvent;
  const target = installWindow();
  if (target) target.__rachaInstallPrompt = promptEvent;
  return promptEvent;
}

export function getStoredInstallPrompt(): BeforeInstallPromptEvent | null {
  return installWindow()?.__rachaInstallPrompt ?? null;
}

export function clearStoredInstallPrompt(): void {
  const target = installWindow();
  if (target) target.__rachaInstallPrompt = null;
}

export function isStandaloneMode(): boolean {
  if (typeof window === "undefined") return false;

  const mediaStandalone = window.matchMedia("(display-mode: standalone)").matches;
  const navigatorStandalone = Boolean(
    (window.navigator as Navigator & { standalone?: boolean }).standalone,
  );

  return mediaStandalone || navigatorStandalone;
}

export function isIosDevice(): boolean {
  if (typeof navigator === "undefined") return false;

  const ua = navigator.userAgent.toLowerCase();
  const isAppleMobile = /iphone|ipad|ipod/.test(ua);
  const isIpadDesktopMode =
    navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1;

  return isAppleMobile || isIpadDesktopMode;
}

export function announceInstallPrompt(): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new Event(INSTALL_PROMPT_READY_EVENT));
}

export function announceAppInstalled(): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new Event(APP_INSTALLED_EVENT));
}
