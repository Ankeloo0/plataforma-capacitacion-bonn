import { apiClient } from '../../../services/api/client';
import type { Permiso } from '../../auth/types/auth.types';
import type { CatalogoPermisos, PermisosPersona, PersonaPermisos } from '../types/permisos.types';

//a las personas se les nombra con su id de SAB
export const permisosService = {
  async catalogo(): Promise<CatalogoPermisos> {
    const { data } = await apiClient.get<CatalogoPermisos>('/permisos/catalogo');
    return data;
  },

  async persona(sabUsuarioId: number): Promise<PersonaPermisos> {
    const { data } = await apiClient.get<PersonaPermisos>(`/empleados/${sabUsuarioId}`);
    return data;
  },

  async obtener(sabUsuarioId: number): Promise<PermisosPersona> {
    const { data } = await apiClient.get<PermisosPersona>(`/empleados/${sabUsuarioId}/permisos`);
    return data;
  },

  //lista completa: lo que no venga se quita
  async guardar(sabUsuarioId: number, permisos: Permiso[]): Promise<PermisosPersona> {
    const { data } = await apiClient.put<PermisosPersona>(`/empleados/${sabUsuarioId}/permisos`, { permisos });
    return data;
  },
};
