import type { Atajo } from '../../dashboard/types/dashboard.types';

export type TipoReporte =
  | 'ejecutivo'
  | 'avance-empleados'
  | 'avance-areas'
  | 'evaluaciones'
  | 'cursos-completados'
  | 'pendientes'
  | 'certificados'
  | 'historial-empleado'
  | 'comparativo';

export type FiltroReporte = 'periodo' | 'area' | 'puesto' | 'curso' | 'bajas' | 'empleado' | 'nivel';

export type FormatoReporte = 'pdf' | 'xlsx';

export type NivelComparativo = 'empresa' | 'marca' | 'sucursal';

export interface DefinicionReporte {
  tipo: TipoReporte;
  titulo: string;
  descripcion: string;
  filtros: FiltroReporte[];
  soloSuperusuario?: boolean;
}

//lo que se elige en la pagina; empresa, marca y sucursal vienen de la barra superior
export interface FiltrosReporte {
  atajo: Atajo;
  desde: string;
  hasta: string;
  areaId: string;
  puestoId: string;
  cursoId: string;
  incluirBajas: boolean;
  nivel: NivelComparativo;
}

export interface EmpleadoEncontrado {
  sabUsuarioId: number;
  numero: string;
  nombre: string;
  sucursal: string;
  activo: boolean;
}
