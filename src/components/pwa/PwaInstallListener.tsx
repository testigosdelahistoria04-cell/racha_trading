"use client";

import { useEffect } from "react";
import {
  announceAppInstalled,
  announceInstallPrompt,
  clearStoredInstallPrompt,
  storeInstallPrompt,
} from "@/lib/pwa/install";

/**
 * Escucha `beforeinstallprompt` desde el primer render para no perder la
 * oportunidad de instalar. El botón de Ajustes consume el evento guardado.
 */
export function PwaInstallListener() {
  useEffect(() => {
    function handleInstallPrompt(event: Event) {
      storeInstallPrompt(event);
      announceInstallPrompt();
    }

    function handleAppInstalled() {
      clearStoredInstallPrompt();
      announceAppInstalled();
    }

    window.addEventListener("beforeinstallprompt", handleInstallPrompt);
    window.addEventListener("appinstalled", handleAppInstalled);

    return () => {
      window.removeEventListener("beforeinstallprompt", handleInstallPrompt);
      window.removeEventListener("appinstalled", handleAppInstalled);
    };
  }, []);

  return null;
}
