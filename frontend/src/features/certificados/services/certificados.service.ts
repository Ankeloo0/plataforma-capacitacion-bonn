import { apiClient } from '../../../services/api/client';
import type { Paginado } from '../../../types/api.types';
import type { Certificado, FiltrosCertificados } from '../types/certificados.types';

export const certificadosService = {
  async misCertificados(): Promise<Certificado[]> {
    const { data } = await apiClient.get<Certificado[]>('/mis-certificados');
    return data;
  },

  async listar(filtros: FiltrosCertificados): Promise<Paginado<Certificado>> {
    const { data } = await apiClient.get<Paginado<Certificado>>('/certificados', {
      params: { page: filtros.page, limit: filtros.limit, search: filtros.search || undefined },
    });
    return data;
  },
};

//un enlace y no una peticion: la sesion viaja en la cookie y el navegador se encarga de la descarga
export const urlPdfCertificado = (id: string) => `/api/v1/certificados/${id}/pdf`;
