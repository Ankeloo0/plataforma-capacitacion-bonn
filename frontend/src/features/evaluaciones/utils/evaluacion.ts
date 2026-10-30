import type { EvaluacionResumen, TipoPregunta } from '../types/evaluaciones.types';

export const TIPOS_PREGUNTA: Record<TipoPregunta, { etiqueta: string; descripcion: string }> = {
  UNICA: { etiqueta: 'Respuesta única', descripcion: 'El empleado elige una opción. Exactamente una es correcta.' },
  MULTIPLE: { etiqueta: 'Respuesta múltiple', descripcion: 'El empleado marca todas las correctas. Una o más lo son.' },
};

// "3 preguntas · 20 min · 2 intentos"; sin limites, solo las preguntas
export function resumenEvaluacion(evaluacion: EvaluacionResumen): string {
  const { preguntasActivas, preguntasPorIntento, tiempoLimiteMinutos, maxIntentos } = evaluacion;
  const partes = [preguntasActivas === 1 ? '1 pregunta' : `${preguntasActivas} preguntas`];
  if (preguntasPorIntento) partes.push(`${preguntasPorIntento} por intento`);
  if (tiempoLimiteMinutos) partes.push(`${tiempoLimiteMinutos} min`);
  if (maxIntentos) partes.push(maxIntentos === 1 ? '1 intento' : `${maxIntentos} intentos`);
  return partes.join(' · ');
}

// Lo que le falta para que el curso se pueda publicar, o null si esta completa
export function faltante(evaluacion: EvaluacionResumen): string | null {
  if (evaluacion.preguntasActivas === 0) return 'Sin preguntas';
  if (evaluacion.preguntasPorIntento && evaluacion.preguntasActivas < evaluacion.preguntasPorIntento) {
    const faltan = evaluacion.preguntasPorIntento - evaluacion.preguntasActivas;
    return faltan === 1 ? 'Falta 1 pregunta' : `Faltan ${faltan} preguntas`;
  }
  return null;
}
