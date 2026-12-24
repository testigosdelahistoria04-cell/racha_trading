"use client";

import { useEffect, useRef } from "react";

/**
 * Abre/cierra un <dialog> nativo con showModal(): foco atrapado, Escape y
 * backdrop incluidos por el navegador. Bloquea el scroll del body mientras
 * está abierto y lo restaura al desmontar.
 */
export function useModalDialog(open: boolean) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;

    if (open) {
      if (!dialog.open) dialog.showModal();
      document.body.style.overflow = "hidden";

      return () => {
        if (dialog.open) dialog.close();
        document.body.style.overflow = "";
      };
    }

    if (dialog.open) dialog.close();
  }, [open]);

  return ref;
}
