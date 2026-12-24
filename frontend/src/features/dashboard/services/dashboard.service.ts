import { apiClient } from '../../../services/api/client';
import type { Paginado } from '../../../types/api.types';
import type { FiltroSucursales } from '../../selector-sucursales/utils/seleccion';
import type { CursoTiempo, FilaDesglose, FilasPorLista, MesDashboard, OpcionesDashboard, NivelDesglose, Periodo, ResumenDashboard, TipoLista } from '../types/dashboard.types';

export interface ConsultaDashboard extends FiltroSucursales {
  periodo: Periodo;
  areaId?: string;
  puestoId?: string;
  cursoId?: string;
}

function parametros(c: ConsultaDashboard) {
  return {
    empresaId: c.empresaId,
    marcaId: c.marcaId,
    sucursalId: c.sucursalId,
    areaId: c.areaId || undefined,
    puestoId: c.puestoId || undefined,
    cursoId: c.cursoId || undefined,
    desde: c.periodo.desde,
    hasta: c.periodo.hasta,
  };
}

async function pedir<T>(ruta: string, consulta: ConsultaDashboard): Promise<T> {
  const { data } = await apiClient.get<T>(`/dashboard/${ruta}`, { params: parametros(consulta) });
  return data;
}

export const dashboardService = {
  resumen: (c: ConsultaDashboard) => pedir<ResumenDashboard>('resumen', c),
  async desglose(nivel: NivelDesglose, c: ConsultaDashboard): Promise<FilaDesglose[]> {
    const { data } = await apiClient.get<FilaDesglose[]>('/dashboard/desglose', { params: { ...parametros(c), nivel } });
    return data;
  },
  tendencias: (c: ConsultaDashboard) => pedir<MesDashboard[]>('tendencias', c),
  tiempos: (c: ConsultaDashboard) => pedir<CursoTiempo[]>('tiempos', c),
  //por paginas; la API da 5 por omision
  async lista<T extends TipoLista>(tipo: T, c: ConsultaDashboard, pagina: { page: number; limit: number }): Promise<Paginado<FilasPorLista[T][number]>> {
    const { data } = await apiClient.get<Paginado<FilasPorLista[T][number]>>(`/dashboard/listas/${tipo}`, { params: { ...parametros(c), ...pagina } });
    return data;
  },

  //los cursos dependen del area y el puesto elegidos
  async opciones(sucursales: FiltroSucursales, filtros: { areaId?: string; puestoId?: string } = {}): Promise<OpcionesDashboard> {
    const params = { ...sucursales, areaId: filtros.areaId || undefined, puestoId: filtros.puestoId || undefined };
    const { data } = await apiClient.get<OpcionesDashboard>('/dashboard/opciones', { params });
    return data;
  },
};
