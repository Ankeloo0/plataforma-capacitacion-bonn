import type { ConteoAvance } from './aprendizaje.repository.js';

export const ESTADOS_TEMA = { COMPLETADO: 'COMPLETADO', DISPONIBLE: 'DISPONIBLE', BLOQUEADO: 'BLOQUEADO' } as const;
export type EstadoTema = (typeof ESTADOS_TEMA)[keyof typeof ESTADOS_TEMA];

//hacia abajo, para no mostrar 100 % antes de terminar
export function porcentajeAvance(conteo: ConteoAvance): number {
  const total = conteo.materiales + conteo.evaluaciones;
  if (total === 0) return 0;
  return Math.floor(((conteo.completados + conteo.aprobadas) * 100) / total);
}

//sobre los temas visibles en orden: el primero sin completar esta disponible
//y los que siguen, bloqueados. Un tema completado sigue completado aunque uno anterior ya no lo este.
//La evaluacion del tema se exigira con los intentos; por ahora bastan sus materiales.
export function estadoDeTemas(temas: { id: string; materiales: { id: string }[] }[], completados: Set<string>): Map<string, EstadoTema> {
  const estados = new Map<string, EstadoTema>();
  let anterioresCompletos = true;
  for (const tema of temas) {
    const completo = tema.materiales.every((m) => completados.has(m.id));
    if (completo) estados.set(tema.id, ESTADOS_TEMA.COMPLETADO);
    else estados.set(tema.id, anterioresCompletos ? ESTADOS_TEMA.DISPONIBLE : ESTADOS_TEMA.BLOQUEADO);
    anterioresCompletos = anterioresCompletos && completo;
  }
  return estados;
}

//dentro de un tema los materiales se abren en orden: uno se desbloquea al completar los anteriores.
//uno ya completado sigue abierto; en un tema bloqueado, todos lo estan
export function materialesBloqueados(
  temas: { id: string; materiales: { id: string }[] }[],
  estados: Map<string, EstadoTema>,
  completados: Set<string>,
): Set<string> {
  const bloqueados = new Set<string>();
  for (const tema of temas) {
    let anterioresCompletos = estados.get(tema.id) !== ESTADOS_TEMA.BLOQUEADO;
    for (const material of tema.materiales) {
      const completo = completados.has(material.id);
      if (!completo && !anterioresCompletos) bloqueados.add(material.id);
      anterioresCompletos = anterioresCompletos && completo;
    }
  }
  return bloqueados;
}
