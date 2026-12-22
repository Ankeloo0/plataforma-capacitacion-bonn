import { apiClient } from '../../../services/api/client';
import type { ElementoSab } from '../../auth/types/auth.types';

//areas y puestos se administran en SAB: aqui solo se leen, con lo inactivo marcado
export const catalogoSabService = {
  async listarAreas(): Promise<ElementoSab[]> {
    const { data } = await apiClient.get<ElementoSab[]>('/areas');
    return data;
  },

  async listarPuestos(): Promise<ElementoSab[]> {
    const { data } = await apiClient.get<ElementoSab[]>('/puestos');
    return data;
  },
};
