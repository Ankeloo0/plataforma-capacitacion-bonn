import { apiClient } from '../../../services/api/client';
import type { Paginado } from '../../../types/api.types';
import type { Asignado, DatosDestino, Destino, FiltrosAsignados, Repetidos } from '../types/destinos.types';

export const destinosService = {
  async listar(cursoId: string): Promise<Destino[]> {
    const { data } = await apiClient.get<Destino[]>(`/cursos/${cursoId}/destinos`);
    return data;
  },

  async repetidos(cursoId: string): Promise<Repetidos> {
    const { data } = await apiClient.get<Repetidos>(`/cursos/${cursoId}/destinos/repetidos`);
    return data;
  },

  async agregar(cursoId: string, datos: DatosDestino): Promise<Destino> {
    const { data } = await apiClient.post<Destino>(`/cursos/${cursoId}/destinos`, datos);
    return data;
  },

  async editar(id: string, datos: DatosDestino): Promise<Destino> {
    const { data } = await apiClient.put<Destino>(`/destinos/${id}`, datos);
    return data;
  },

  async retirar(id: string): Promise<void> {
    await apiClient.delete(`/destinos/${id}`);
  },

  async listarAsignados(cursoId: string, filtros: FiltrosAsignados): Promise<Paginado<Asignado>> {
    const { data } = await apiClient.get<Paginado<Asignado>>(`/cursos/${cursoId}/asignados`, {
      params: { page: filtros.page, limit: filtros.limit, search: filtros.search || undefined },
    });
    return data;
  },
};
