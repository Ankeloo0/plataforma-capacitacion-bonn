import { apiClient } from '../../../services/api/client';
import type { EmpresaLogin, Perfil } from '../types/auth.types';

export const authService = {
  async iniciarSesion(empresaId: string, numeroEmpleado: string, password: string): Promise<Perfil> {
    const { data } = await apiClient.post<Perfil>('/auth/login', { empresaId, numeroEmpleado, password });
    return data;
  },

  async listarEmpresas(): Promise<EmpresaLogin[]> {
    const { data } = await apiClient.get<EmpresaLogin[]>('/auth/empresas');
    return data;
  },

  async cerrarSesion(): Promise<void> {
    await apiClient.post('/auth/logout');
  },

  async obtenerSesion(): Promise<Perfil> {
    const { data } = await apiClient.get<Perfil>('/auth/me');
    return data;
  },

  async entrarComo(empleadoId: string): Promise<Perfil> {
    const { data } = await apiClient.post<Perfil>(`/auth/entrar-como/${empleadoId}`);
    return data;
  },

  async volver(): Promise<Perfil> {
    const { data } = await apiClient.post<Perfil>('/auth/volver');
    return data;
  },

  async cambiarPassword(passwordActual: string, passwordNueva: string): Promise<Perfil> {
    const { data } = await apiClient.post<Perfil>('/auth/cambiar-password', { passwordActual, passwordNueva });
    return data;
  },
};
