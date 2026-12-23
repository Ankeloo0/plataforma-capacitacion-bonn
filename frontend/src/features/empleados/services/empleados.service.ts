import type { FiltroSucursales } from '../../selector-sucursales/utils/seleccion';
import { apiClient } from '../../../services/api/client';
import type { Paginado } from '../../../types/api.types';
import type { ResumenEmpleado } from '../../aprendizaje/types/aprendizaje.types';
import type { CursoAsignable, Empleado, FiltrosEmpleados } from '../types/empleados.types';

//a las personas se les nombra con su id de SAB. altas, bajas y cambios se hacen en SAB
export const empleadosService = {
  //sucursales: lo elegido en la barra superior
  async listar(filtros: FiltrosEmpleados, sucursales: FiltroSucursales = {}): Promise<Paginado<Empleado>> {
    const { data } = await apiClient.get<Paginado<Empleado>>('/empleados', {
      params: {
        ...sucursales,
        page: filtros.page,
        limit: filtros.limit,
        search: filtros.search || undefined,
        areaId: filtros.areaId || undefined,
        puestoId: filtros.puestoId || undefined,
        rol: filtros.rol === 'todos' ? undefined : filtros.rol,
        activo: filtros.activo === 'todos' ? undefined : filtros.activo,
      },
    });
    return data;
  },

  async resumen(sabUsuarioId: number): Promise<ResumenEmpleado> {
    const { data } = await apiClient.get<ResumenEmpleado>(`/empleados/${sabUsuarioId}/resumen`);
    return data;
  },

  async obtener(sabUsuarioId: number): Promise<Empleado> {
    const { data } = await apiClient.get<Empleado>(`/empleados/${sabUsuarioId}`);
    return data;
  },

  async desbloquear(sabUsuarioId: number): Promise<void> {
    await apiClient.post(`/empleados/${sabUsuarioId}/desbloquear`);
  },

  async cerrarSesiones(sabUsuarioId: number): Promise<void> {
    await apiClient.post(`/empleados/${sabUsuarioId}/cerrar-sesiones`);
  },

  async cursosAsignables(sabUsuarioId: number, search: string, limit: number): Promise<Paginado<CursoAsignable>> {
    const { data } = await apiClient.get<Paginado<CursoAsignable>>(`/empleados/${sabUsuarioId}/cursos-asignables`, {
      params: { limit, search: search || undefined },
    });
    return data;
  },

  //un destino de empleado en cada curso, todos o ninguno
  async asignarCursos(sabUsuarioId: number, cursoIds: string[], diasParaCompletar?: number): Promise<void> {
    await apiClient.post(`/empleados/${sabUsuarioId}/cursos`, { cursoIds, diasParaCompletar });
  },
};
