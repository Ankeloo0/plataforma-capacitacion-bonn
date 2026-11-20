import type { ConteoAvance, EvaluacionDelEmpleado } from './aprendizaje.repository.js';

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
//pendientes: temas con una evaluacion que se puede presentar y aun no esta aprobada
export function estadoDeTemas(
  temas: { id: string; materiales: { id: string }[] }[],
  completados: Set<string>,
  pendientes: Set<string> = new Set(),
): Map<string, EstadoTema> {
  const estados = new Map<string, EstadoTema>();
  let anterioresCompletos = true;
  for (const tema of temas) {
    const completo = tema.materiales.every((m) => completados.has(m.id)) && !pendientes.has(tema.id);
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

export const ESTADOS_EVALUACION = {
  BLOQUEADA: 'BLOQUEADA',
  DISPONIBLE: 'DISPONIBLE',
  EN_CURSO: 'EN_CURSO',
  APROBADA: 'APROBADA',
  AGOTADA: 'AGOTADA',
} as const;
export type EstadoEvaluacion = (typeof ESTADOS_EVALUACION)[keyof typeof ESTADOS_EVALUACION];

export type EvaluacionConEstado = EvaluacionDelEmpleado & { estado: EstadoEvaluacion; intentosRestantes: number | null };

//null = ilimitados. Si bajan el maximo despues de presentarla no queda en negativo
export function intentosRestantes(e: { maxIntentos: number | null; adicionales: number; usados: number }): number | null {
  if (e.maxIntentos === null) return null;
  return Math.max(0, e.maxIntentos + e.adicionales - e.usados);
}

//la de un tema, al completar sus materiales; la final, al completar todos los temas
export function evaluacionHabilitada(
  temaId: string | null,
  temas: { id: string; materiales: { id: string }[] }[],
  estados: Map<string, EstadoTema>,
  completados: Set<string>,
): boolean {
  if (temaId === null) return temas.every((t) => estados.get(t.id) === ESTADOS_TEMA.COMPLETADO);
  const tema = temas.find((t) => t.id === temaId);
  if (!tema || estados.get(temaId) === ESTADOS_TEMA.BLOQUEADO) return false;
  return tema.materiales.every((m) => completados.has(m.id));
}

//un intento ya abierto se puede terminar aunque despues agreguen contenido al tema
export function estadoDeEvaluacion(e: EvaluacionDelEmpleado, habilitada: boolean): EstadoEvaluacion {
  if (e.aprobada) return ESTADOS_EVALUACION.APROBADA;
  if (e.intentoAbiertoId) return ESTADOS_EVALUACION.EN_CURSO;
  if (!habilitada) return ESTADOS_EVALUACION.BLOQUEADA;
  if (intentosRestantes(e) === 0) return ESTADOS_EVALUACION.AGOTADA;
  return ESTADOS_EVALUACION.DISPONIBLE;
}
