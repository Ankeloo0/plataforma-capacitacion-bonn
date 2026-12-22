import { apiClient } from '../../../services/api/client';
import type { ConfiguracionMarca, Marca } from '../types/marcas.types';

//las marcas se dan de alta en SAB; aqui se listan completas y solo se configuran
export const marcasService = {
  async listar(): Promise<Marca[]> {
    const { data } = await apiClient.get<Marca[]>('/marcas');
    return data;
  },

  async configurar(id: number, datos: ConfiguracionMarca): Promise<Marca> {
    const { data } = await apiClient.patch<Marca>(`/marcas/${id}`, datos);
    return data;
  },
};
