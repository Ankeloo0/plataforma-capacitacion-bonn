import { apiClient } from '../../../services/api/client';
import type { Periodo } from '../../dashboard/types/dashboard.types';
import type { FiltroSucursales } from '../../selector-sucursales/utils/seleccion';
import type { EmpleadoEncontrado, FormatoReporte, NivelComparativo, TipoReporte } from '../types/reportes.types';

export interface ConsultaReporte extends FiltroSucursales {
  periodo?: Periodo;
  areaId?: string;
  puestoId?: string;
  cursoId?: string;
  incluirBajas?: boolean;
  //el historial es de una persona, por su id de SAB
  sabUsuarioId?: number;
  nivel?: NivelComparativo;
}

//un reporte grande tarda mas que una consulta normal
const ESPERA_REPORTE_MS = 120_000;

//el navegador guarda el archivo sin salir de la pagina
function guardarArchivo(contenido: Blob, nombre: string): void {
  const url = URL.createObjectURL(contenido);
  const enlace = document.createElement('a');
  enlace.href = url;
  enlace.download = nombre;
  document.body.append(enlace);
  enlace.click();
  enlace.remove();
  //algunos navegadores leen el blob despues del clic; liberarlo de inmediato puede dejar el archivo vacio
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const reportesService = {
  //se pide con axios y no con un enlace: asi un error (sucursal ajena, demasiadas filas) se muestra en la pagina
  async descargar(tipo: TipoReporte, c: ConsultaReporte, formato: FormatoReporte = 'pdf'): Promise<void> {
    const params = {
      formato,
      empresaId: c.empresaId,
      marcaId: c.marcaId,
      sucursalId: c.sucursalId,
      areaId: c.areaId || undefined,
      puestoId: c.puestoId || undefined,
      cursoId: c.cursoId || undefined,
      desde: c.periodo?.desde,
      hasta: c.periodo?.hasta,
      incluirBajas: c.incluirBajas || undefined,
      sabUsuarioId: c.sabUsuarioId,
      nivel: c.nivel,
    };
    const respuesta = await apiClient.get<Blob>(`/reportes/${tipo}`, { params, responseType: 'blob', timeout: ESPERA_REPORTE_MS });
    const disposicion = String(respuesta.headers['content-disposition'] ?? '');
    const nombre = /filename="([^"]+)"/.exec(disposicion)?.[1] ?? `reporte-${tipo}.${formato}`;
    guardarArchivo(respuesta.data, nombre);
  },

  async buscarEmpleados(buscar: string, sucursales: FiltroSucursales): Promise<EmpleadoEncontrado[]> {
    const { data } = await apiClient.get<EmpleadoEncontrado[]>('/reportes/empleados', { params: { buscar, ...sucursales } });
    return data;
  },
};
