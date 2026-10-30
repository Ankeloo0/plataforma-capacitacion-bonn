import { ReferenciaDto } from '../../../common/dto/referencia.dto.js';
import type { EmpleadoAsignado } from '../../asignaciones/asignaciones.repository.js';
import type { DestinoDetalle } from '../destinos.repository.js';
import type { TipoDestino } from '../entities/curso-destino.entity.js';

export class SucursalDestinoDto extends ReferenciaDto {
  empresa: string;
}

export class PuestoDestinoDto extends ReferenciaDto {
  area: string;
}

export class EmpleadoDestinoDto {
  id: string;
  nombre: string;
  numeroEmpleado: string;
}

export class EmpleadoRepetidoDto {
  id: string;
  nombre: string;
  numeroEmpleado: string;
  sucursal: string;
  //todos los destinos del curso por los que le llega, en el orden en que se agregaron
  destinoIds: string[];
}

//solo los primeros; total dice cuantos son en realidad
export class RepetidosDto {
  total: number;
  empleados: EmpleadoRepetidoDto[];
}

// Solo viene la referencia de su tipo; area y puesto, si el destino filtra por ellos
export class DestinoResponseDto {
  id: string;
  tipo: TipoDestino;
  empresa: ReferenciaDto | null;
  marca: ReferenciaDto | null;
  sucursal: SucursalDestinoDto | null;
  empleado: EmpleadoDestinoDto | null;
  area: ReferenciaDto | null;
  puesto: PuestoDestinoDto | null;
  // null = sin plazo, o el curso usa fecha fija
  diasParaCompletar: number | null;
  // Empleados activos a los que llega; al administrador solo se le cuentan los de sus sucursales
  empleados: number;
  // Si quien consulta puede retirarlo
  puedeRetirar: boolean;
  creadoEn: string;
  creadoPor: string;
  //al agregarlo: a cuantos empleados les llego el curso por primera vez (0 si sigue en borrador)
  empleadosNuevos?: number;

  static desde(d: DestinoDetalle, puedeRetirar: boolean): DestinoResponseDto {
    return {
      id: d.id,
      tipo: d.tipo,
      empresa: d.empresa,
      marca: d.marca,
      sucursal: d.sucursal,
      empleado: d.empleado ? { id: d.empleado.id, nombre: d.empleado.nombre, numeroEmpleado: d.empleado.numeroEmpleado } : null,
      area: d.area,
      puesto: d.puesto,
      diasParaCompletar: d.diasParaCompletar,
      empleados: d.empleados,
      puedeRetirar,
      creadoEn: d.creadoEn.toISOString(),
      creadoPor: d.creadoPor,
    };
  }
}

// Un empleado que recibe el curso, con los destinos por los que le llega
export class AsignadoResponseDto {
  empleadoId: string;
  nombres: string;
  apellidoPaterno: string;
  apellidoMaterno: string | null;
  numeroEmpleado: string;
  sucursal: string;
  empresa: string;
  puesto: string;
  area: string;
  // null solo si falta su fila de asignacion; la tarea diaria la agrega
  asignadoEn: string | null;
  // La que vale para el: la fija del curso o la de su asignacion. null = sin plazo.
  fechaLimite: string | null;
  destinoIds: string[];

  static desde(a: EmpleadoAsignado): AsignadoResponseDto {
    return { ...a, asignadoEn: a.asignadoEn?.toISOString() ?? null };
  }
}

// Un curso publicado que se puede asignar a un empleado; asignado = ya le llega por algun destino
export class CursoAsignableDto {
  id: string;
  titulo: string;
  portadaUrl: string | null;
  duracionHoras: number;
  esObligatorio: boolean;
  fechaLimite: string | null;
  asignado: boolean;
}
