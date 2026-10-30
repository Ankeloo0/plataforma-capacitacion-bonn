import { apiClient } from '../../../services/api/client';
import type { DatosEvaluacion, DatosPregunta, Evaluacion, EvaluacionResumen, Pregunta } from '../types/evaluaciones.types';

// Evaluaciones de un curso y sus preguntas. Cada cambio se guarda al momento.
export const evaluacionesService = {
  async listar(cursoId: string): Promise<EvaluacionResumen[]> {
    const { data } = await apiClient.get<EvaluacionResumen[]>(`/cursos/${cursoId}/evaluaciones`);
    return data;
  },

  async obtener(id: string): Promise<Evaluacion> {
    const { data } = await apiClient.get<Evaluacion>(`/evaluaciones/${id}`);
    return data;
  },

  async crearFinal(cursoId: string, datos: DatosEvaluacion): Promise<Evaluacion> {
    const { data } = await apiClient.post<Evaluacion>(`/cursos/${cursoId}/evaluacion-final`, datos);
    return data;
  },

  async crearDeTema(temaId: string, datos: DatosEvaluacion): Promise<Evaluacion> {
    const { data } = await apiClient.post<Evaluacion>(`/temas/${temaId}/evaluacion`, datos);
    return data;
  },

  // actualizadoEn: el que se leyo; si alguien guardo antes, 409 CURSO_MODIFICADO
  async actualizar(id: string, datos: DatosEvaluacion, actualizadoEn: string): Promise<Evaluacion> {
    const { data } = await apiClient.patch<Evaluacion>(`/evaluaciones/${id}`, { ...datos, actualizadoEn });
    return data;
  },

  async eliminar(id: string): Promise<void> {
    await apiClient.delete(`/evaluaciones/${id}`);
  },

  async crearPregunta(evaluacionId: string, datos: DatosPregunta): Promise<Pregunta> {
    const { data } = await apiClient.post<Pregunta>(`/evaluaciones/${evaluacionId}/preguntas`, datos);
    return data;
  },

  // Se envia completa: sus opciones reemplazan a las anteriores
  async actualizarPregunta(id: string, datos: DatosPregunta, actualizadoEn: string): Promise<Pregunta> {
    const { data } = await apiClient.patch<Pregunta>(`/preguntas/${id}`, { ...datos, actualizadoEn });
    return data;
  },

  async cambiarActivoPregunta(id: string, activo: boolean): Promise<void> {
    await apiClient.post(`/preguntas/${id}/${activo ? 'activar' : 'desactivar'}`);
  },

  async eliminarPregunta(id: string): Promise<void> {
    await apiClient.delete(`/preguntas/${id}`);
  },
};
