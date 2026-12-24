"use client";

import { useEffect } from "react";

/**
 * Registra el service worker de la PWA.
 *
 * Solo se activa en producción: en desarrollo, el SW podría servir chunks
 * antiguos y ensuciar el hot reload. La app sigue siendo instalable al
 * desplegarla con `next build && next start`.
 */
export function ServiceWorkerRegistrar() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production") return;
    if (!("serviceWorker" in navigator)) return;

    let cancelled = false;

    const register = () => {
      if (cancelled) return;

      navigator.serviceWorker
        .register("/sw.js", { scope: "/" })
        .catch((error: unknown) => {
          console.warn("[racha] No se pudo registrar el service worker.", error);
        });
    };

    if (document.readyState === "complete") {
      register();
    } else {
      window.addEventListener("load", register, { once: true });
    }

    return () => {
      cancelled = true;
      window.removeEventListener("load", register);
    };
  }, []);

  return null;
}
