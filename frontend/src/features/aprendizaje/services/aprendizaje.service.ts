import { apiClient } from '../../../services/api/client';
import type { Paginado } from '../../../types/api.types';
import type { FiltrosMisCursos, MiCurso, MiCursoDetalle, ResumenEmpleado } from '../types/aprendizaje.types';

export const aprendizajeService = {
  async resumen(): Promise<ResumenEmpleado> {
    const { data } = await apiClient.get<ResumenEmpleado>('/mis-cursos/resumen');
    return data;
  },

  async listar(filtros: FiltrosMisCursos): Promise<Paginado<MiCurso>> {
    const { data } = await apiClient.get<Paginado<MiCurso>>('/mis-cursos', {
      params: {
        page: filtros.page,
        limit: filtros.limit,
        search: filtros.search || undefined,
        obligatorio: filtros.filtro === 'obligatorios' || undefined,
        porVencer: filtros.filtro === 'porVencer' || undefined,
        enProceso: filtros.filtro === 'enProceso' || undefined,
        completados: filtros.filtro === 'completados' || undefined,
      },
    });
    return data;
  },

  async obtener(id: string): Promise<MiCursoDetalle> {
    const { data } = await apiClient.get<MiCursoDetalle>(`/mis-cursos/${id}`);
    return data;
  },

  // cada vez que abre un material
  async registrarConsulta(materialId: string): Promise<void> {
    await apiClient.post(`/mis-cursos/materiales/${materialId}/consulta`);
  },

  // el visor lo llama solo, segun el tipo del material
  async completar(materialId: string): Promise<void> {
    await apiClient.post(`/mis-cursos/materiales/${materialId}/completar`);
  },

  // el segundo del video donde se quedo. Va con fetch y keepalive, no con Axios: asi el navegador
  //termina la peticion aunque se cierre o recargue la pestana. Un error no interrumpe al empleado
  async guardarPosicion(materialId: string, segundos: number): Promise<void> {
    await fetch(`${apiClient.defaults.baseURL}/mis-cursos/materiales/${materialId}/posicion`, {
      method: 'PUT',
      keepalive: true,
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ segundos }),
    });
  },
};
