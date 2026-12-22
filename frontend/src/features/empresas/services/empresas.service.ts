import { apiClient } from '../../../services/api/client';
import type { ConfiguracionEmpresa, Empresa } from '../types/empresas.types';

//las empresas se dan de alta en SAB; aqui se listan completas y solo se configuran sus certificados
export const empresasService = {
  async listar(): Promise<Empresa[]> {
    const { data } = await apiClient.get<Empresa[]>('/empresas');
    return data;
  },

  async obtener(id: number): Promise<Empresa> {
    const { data } = await apiClient.get<Empresa>(`/empresas/${id}`);
    return data;
  },

  async configurar(id: number, datos: ConfiguracionEmpresa): Promise<Empresa> {
    const { data } = await apiClient.patch<Empresa>(`/empresas/${id}`, datos);
    return data;
  },

  async cambiarImagen(id: number, campo: 'logo' | 'firma', archivo: File): Promise<Empresa> {
    const formulario = new FormData();
    formulario.append('imagen', archivo);
    const { data } = await apiClient.put<Empresa>(`/empresas/${id}/${campo}`, formulario);
    return data;
  },

  async quitarImagen(id: number, campo: 'logo' | 'firma'): Promise<Empresa> {
    const { data } = await apiClient.delete<Empresa>(`/empresas/${id}/${campo}`);
    return data;
  },
};
