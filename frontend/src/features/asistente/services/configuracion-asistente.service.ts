import { apiClient } from '../../../services/api/client';
import type { ConfiguracionAsistente, DatosConexion, DatosConfiguracion, ResultadoPrueba } from '../types/asistente.types';

//la api espera al proveedor hasta 15 s: aqui un poco mas, para recibir su mensaje
const LIMITE_PRUEBA_MS = 20_000;

export const configuracionAsistenteService = {
  async obtener(): Promise<ConfiguracionAsistente> {
    const { data } = await apiClient.get<ConfiguracionAsistente>('/configuracion/asistente');
    return data;
  },

  async guardar(datos: DatosConfiguracion): Promise<ConfiguracionAsistente> {
    const { data } = await apiClient.put<ConfiguracionAsistente>('/configuracion/asistente', datos);
    return data;
  },

  async probar(datos: DatosConexion): Promise<ResultadoPrueba> {
    const { data } = await apiClient.post<ResultadoPrueba>('/configuracion/asistente/probar', datos, { timeout: LIMITE_PRUEBA_MS });
    return data;
  },
};
