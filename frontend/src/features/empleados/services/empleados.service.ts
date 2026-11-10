import type { FiltroSucursales } from '../../selector-sucursales/utils/seleccion';
import { apiClient } from '../../../services/api/client';
import type { Paginado } from '../../../types/api.types';
import type { ResumenEmpleado } from '../../aprendizaje/types/aprendizaje.types';
import type { CursoAsignable, DatosEmpleado, Empleado, FiltrosEmpleados } from '../types/empleados.types';

// Activar, desactivar, desbloquear y restablecer usan /usuarios con el usuarioId del empleado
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
        activo: filtros.activo === 'todos' ? undefined : filtros.activo,
      },
    });
    return data;
  },

  async resumen(id: string): Promise<ResumenEmpleado> {
    const { data } = await apiClient.get<ResumenEmpleado>(`/empleados/${id}/resumen`);
    return data;
  },

  async obtener(id: string): Promise<Empleado> {
    const { data } = await apiClient.get<Empleado>(`/empleados/${id}`);
    return data;
  },

  async crear(datos: DatosEmpleado & { passwordTemporal: string }): Promise<Empleado> {
    const { data } = await apiClient.post<Empleado>('/empleados', datos);
    return data;
  },

  async actualizar(id: string, datos: DatosEmpleado): Promise<Empleado> {
    const { data } = await apiClient.patch<Empleado>(`/empleados/${id}`, datos);
    return data;
  },

  async cambiarFoto(id: string, foto: File): Promise<Empleado> {
    const formulario = new FormData();
    formulario.append('foto', foto);
    const { data } = await apiClient.put<Empleado>(`/empleados/${id}/foto`, formulario);
    return data;
  },

  async quitarFoto(id: string): Promise<Empleado> {
    const { data } = await apiClient.delete<Empleado>(`/empleados/${id}/foto`);
    return data;
  },

  async restablecerPassword(usuarioId: string, passwordTemporal: string): Promise<void> {
    await apiClient.post(`/usuarios/${usuarioId}/restablecer-password`, { passwordTemporal });
  },

  async cambiarEstado(usuarioId: string, activo: boolean): Promise<void> {
    await apiClient.post(`/usuarios/${usuarioId}/${activo ? 'activar' : 'desactivar'}`);
  },

  async desbloquear(usuarioId: string): Promise<void> {
    await apiClient.post(`/usuarios/${usuarioId}/desbloquear`);
  },

  async cursosAsignables(id: string, search: string, limit: number): Promise<Paginado<CursoAsignable>> {
    const { data } = await apiClient.get<Paginado<CursoAsignable>>(`/empleados/${id}/cursos-asignables`, {
      params: { limit, search: search || undefined },
    });
    return data;
  },

  // Un destino de empleado en cada curso, todos o ninguno
  async asignarCursos(id: string, cursoIds: string[], diasParaCompletar?: number): Promise<void> {
    await apiClient.post(`/empleados/${id}/cursos`, { cursoIds, diasParaCompletar });
  },
};
