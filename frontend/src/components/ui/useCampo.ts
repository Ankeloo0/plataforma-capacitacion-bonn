import { useId } from 'react';

// Ids de un campo de formulario y a que texto apunta aria-describedby: al error si hay,
// si no a la ayuda, mas lo que agregue quien usa el campo
export function useCampo(id: string | undefined, ayuda?: string, error?: string, descritoPorExterno?: string) {
  const idGenerado = useId();
  const idCampo = id ?? idGenerado;
  const idAyuda = `${idCampo}-ayuda`;
  const idError = `${idCampo}-error`;
  const propio = error ? idError : ayuda ? idAyuda : undefined;
  const descritoPor = [propio, descritoPorExterno].filter(Boolean).join(' ') || undefined;
  return { idCampo, idAyuda, idError, descritoPor };
}
