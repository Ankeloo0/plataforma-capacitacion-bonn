import { apiClient } from '../../../services/api/client';
import type { Paginado } from '../../../types/api.types';
import type { Conversacion, ConversacionDetalle } from '../types/asistente.types';

//la api espera al modelo hasta 45 s: aqui un poco mas, para recibir su mensaje
const LIMITE_RESPUESTA_MS = 55_000;

export const asistenteService = {
  async disponible(): Promise<boolean> {
    const { data } = await apiClient.get<{ disponible: boolean }>('/asistente/estado');
    return data.disponible;
  },

  async listar(page: number): Promise<Paginado<Conversacion>> {
    const { data } = await apiClient.get<Paginado<Conversacion>>('/asistente/conversaciones', { params: { page, limit: 20 } });
    return data;
  },

  async obtener(id: string): Promise<ConversacionDetalle> {
    const { data } = await apiClient.get<ConversacionDetalle>(`/asistente/conversaciones/${id}`);
    return data;
  },

  //sin id empieza una conversacion nueva
  async preguntar(id: string | null, pregunta: string): Promise<ConversacionDetalle> {
    const ruta = id ? `/asistente/conversaciones/${id}/mensajes` : '/asistente/conversaciones';
    const { data } = await apiClient.post<ConversacionDetalle>(ruta, { pregunta }, { timeout: LIMITE_RESPUESTA_MS });
    return data;
  },
};
