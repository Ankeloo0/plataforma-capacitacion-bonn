import { apiClient } from '../../../services/api/client';
import type { Paginado } from '../../../types/api.types';
import type { FiltrosMisCursos, MiCurso, MiCursoDetalle } from '../types/aprendizaje.types';

export const aprendizajeService = {
  async listar(filtros: FiltrosMisCursos): Promise<Paginado<MiCurso>> {
    const { data } = await apiClient.get<Paginado<MiCurso>>('/mis-cursos', {
      params: {
        page: filtros.page,
        limit: filtros.limit,
        search: filtros.search || undefined,
        obligatorio: filtros.filtro === 'obligatorios' || undefined,
        porVencer: filtros.filtro === 'porVencer' || undefined,
      },
    });
    return data;
  },

  async obtener(id: string): Promise<MiCursoDetalle> {
    const { data } = await apiClient.get<MiCursoDetalle>(`/mis-cursos/${id}`);
    return data;
  },
};
