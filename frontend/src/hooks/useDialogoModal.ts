import { useEffect, useRef } from 'react';

// Abre y cierra un <dialog> nativo segun `abierto`. Con showModal el navegador atrapa el foco,
// cierra con Escape y lo devuelve al elemento que lo abrio
export function useDialogoModal(abierto: boolean) {
  const dialogo = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const d = dialogo.current;
    if (!d) return;
    if (abierto && !d.open) d.showModal();
    if (!abierto && d.open) d.close();
  }, [abierto]);

  return dialogo;
}
