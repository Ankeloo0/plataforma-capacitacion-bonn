import { apiClient } from '../../../services/api/client';
import type { Paginado } from '../../../types/api.types';
import type { EvaluacionAgotada, Intento, IntentoDelHistorial, MiEvaluacion, ResultadoIntento } from '../types/intentos.types';

export const intentosService = {
  async miEvaluacion(evaluacionId: string): Promise<MiEvaluacion> {
    const { data } = await apiClient.get<MiEvaluacion>(`/evaluaciones/${evaluacionId}/mi-evaluacion`);
    return data;
  },

  //si ya tiene uno abierto, devuelve ese
  async iniciar(evaluacionId: string): Promise<Intento> {
    const { data } = await apiClient.post<Intento>(`/evaluaciones/${evaluacionId}/intentos`);
    return data;
  },

  async responder(intentoId: string, preguntaId: string, opcionIds: string[]): Promise<void> {
    await apiClient.put(`/intentos/${intentoId}/respuestas/${preguntaId}`, { opcionIds });
  },

  async enviar(intentoId: string): Promise<ResultadoIntento> {
    const { data } = await apiClient.post<ResultadoIntento>(`/intentos/${intentoId}/enviar`);
    return data;
  },

  async historial(sabUsuarioId: number, page: number, limit: number): Promise<Paginado<IntentoDelHistorial>> {
    const { data } = await apiClient.get<Paginado<IntentoDelHistorial>>(`/empleados/${sabUsuarioId}/intentos`, { params: { page, limit } });
    return data;
  },

  async agotadas(sabUsuarioId: number): Promise<EvaluacionAgotada[]> {
    const { data } = await apiClient.get<EvaluacionAgotada[]>(`/empleados/${sabUsuarioId}/evaluaciones-agotadas`);
    return data;
  },

  async otorgar(evaluacionId: string, sabUsuarioId: number, cantidad: number): Promise<void> {
    await apiClient.post(`/evaluaciones/${evaluacionId}/intentos-adicionales`, { sabUsuarioId, cantidad });
  },
};
