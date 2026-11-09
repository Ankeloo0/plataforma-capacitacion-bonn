import { apiClient } from '../../../services/api/client';
import type { Paginado } from '../../../types/api.types';
import type { Notificacion } from '../types/notificaciones.types';

export const notificacionesService = {
  async listar(filtros: { page: number; limit: number }): Promise<Paginado<Notificacion>> {
    const { data } = await apiClient.get<Paginado<Notificacion>>('/notificaciones', { params: filtros });
    return data;
  },

  async noLeidas(): Promise<number> {
    const { data } = await apiClient.get<{ total: number }>('/notificaciones/no-leidas/total');
    return data.total;
  },

  async leer(id: string): Promise<void> {
    await apiClient.post(`/notificaciones/${id}/leer`);
  },

  async leerTodas(): Promise<void> {
    await apiClient.post('/notificaciones/leer-todas');
  },
};
