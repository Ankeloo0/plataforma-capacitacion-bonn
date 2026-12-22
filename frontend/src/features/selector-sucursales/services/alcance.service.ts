import { apiClient } from '../../../services/api/client';
import type { SucursalResumen } from '../../auth/types/auth.types';

export const alcanceService = {
  //el superusuario recibe las activas de SAB; un administrador, las suyas
  async listarSucursales(): Promise<SucursalResumen[]> {
    const { data } = await apiClient.get<SucursalResumen[]>('/sucursales');
    return data;
  },
};
