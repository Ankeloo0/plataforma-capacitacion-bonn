import { apiClient } from '../../../services/api/client';
import type { Perfil, ReferenciaSab } from '../types/auth.types';

export const authService = {
  async iniciarSesion(empresaId: number, numeroEmpleado: string, password: string): Promise<Perfil> {
    const { data } = await apiClient.post<Perfil>('/auth/login', { empresaId, numeroEmpleado, password });
    return data;
  },

  async listarEmpresas(): Promise<ReferenciaSab[]> {
    const { data } = await apiClient.get<ReferenciaSab[]>('/auth/empresas');
    return data;
  },

  async cerrarSesion(): Promise<void> {
    await apiClient.post('/auth/logout');
  },

  async obtenerSesion(): Promise<Perfil> {
    const { data } = await apiClient.get<Perfil>('/auth/me');
    return data;
  },

  async entrarComo(sabUsuarioId: number): Promise<Perfil> {
    const { data } = await apiClient.post<Perfil>(`/auth/entrar-como/${sabUsuarioId}`);
    return data;
  },

  async volver(): Promise<Perfil> {
    const { data } = await apiClient.post<Perfil>('/auth/volver');
    return data;
  },

};
