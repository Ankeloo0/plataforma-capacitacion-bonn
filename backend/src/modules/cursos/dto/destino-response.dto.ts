import { ReferenciaSabDto } from '../../../common/dto/referencia.dto.js';
import type { PersonaAsignada } from '../../asignaciones/asignaciones.repository.js';
import type { PersonaSab } from '../../sab/sab.repository.js';
import type { DestinoDetalle } from '../destinos.repository.js';
import type { TipoDestino } from '../entities/curso-destino.entity.js';

export class SucursalDestinoDto extends ReferenciaSabDto {
  empresa: string;
}

export class EmpleadoDestinoDto {
  sabUsuarioId: number;
  nombre: string;
  numeroEmpleado: string;
}

export class EmpleadoRepetidoDto {
  sabUsuarioId: number;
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

//solo viene la referencia de su tipo; area y puesto si el destino filtra por ellos
export class DestinoResponseDto {
  id: string;
  tipo: TipoDestino;
  empresa: ReferenciaSabDto | null;
  marca: ReferenciaSabDto | null;
  sucursal: SucursalDestinoDto | null;
  empleado: EmpleadoDestinoDto | null;
  area: ReferenciaSabDto | null;
  puesto: ReferenciaSabDto | null;
  //null = sin plazo, o el curso usa fecha fija
  diasParaCompletar: number | null;
  //empleados activos a los que llega; al administrador solo se le cuentan los de sus sucursales
  empleados: number;
  //si quien consulta puede retirarlo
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
      empleado: d.empleado
        ? { sabUsuarioId: d.empleado.sabUsuarioId, nombre: d.empleado.nombre, numeroEmpleado: d.empleado.numeroEmpleado }
        : null,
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

//un empleado que recibe el curso, con los destinos por los que le llega
export class AsignadoResponseDto {
  sabUsuarioId: number;
  nombres: string;
  apellidoPaterno: string;
  apellidoMaterno: string | null;
  numeroEmpleado: string;
  sucursal: string;
  empresa: string;
  puesto: string | null;
  area: string | null;
  //null solo si falta su fila de asignacion, la tarea diaria la agrega
  asignadoEn: string | null;
  //la que vale para el: la fija del curso o la de su asignacion. null = sin plazo
  fechaLimite: string | null;
  destinoIds: string[];

  static desde(a: PersonaAsignada, p: PersonaSab): AsignadoResponseDto {
    return {
      sabUsuarioId: a.sabUsuarioId,
      nombres: p.nombres,
      apellidoPaterno: p.apellidoPaterno,
      apellidoMaterno: p.apellidoMaterno,
      numeroEmpleado: String(p.noEmpleado),
      sucursal: p.sucursal,
      empresa: p.empresa,
      puesto: p.puesto,
      area: p.departamento,
      asignadoEn: a.asignadoEn?.toISOString() ?? null,
      fechaLimite: a.fechaLimite,
      destinoIds: a.destinoIds,
    };
  }
}

//un curso publicado que se puede asignar a un empleado; asignado = ya le llega por algun destino
export class CursoAsignableDto {
  id: string;
  titulo: string;
  portadaUrl: string | null;
  duracionHoras: number;
  esObligatorio: boolean;
  fechaLimite: string | null;
  asignado: boolean;
}
