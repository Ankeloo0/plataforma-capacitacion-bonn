import { IsISO8601, IsOptional, IsUUID, Matches } from 'class-validator';

const FECHA = /^\d{4}-\d{2}-\d{2}$/;

//los indicadores de estado son a hoy y no usan las fechas; los de flujo, si
export class DashboardFiltrosDto {
  @IsOptional()
  @IsUUID('all', { message: 'La empresa no es válida.' })
  empresaId?: string;

  @IsOptional()
  @IsUUID('all', { message: 'La marca no es válida.' })
  marcaId?: string;

  @IsOptional()
  @IsUUID('all', { message: 'La sucursal no es válida.' })
  sucursalId?: string;

  @IsOptional()
  @IsUUID('all', { message: 'El área no es válida.' })
  areaId?: string;

  @IsOptional()
  @IsUUID('all', { message: 'El puesto no es válido.' })
  puestoId?: string;

  @IsOptional()
  @IsUUID('all', { message: 'El curso no es válido.' })
  cursoId?: string;

  //sin fechas, el mes en curso
  @IsOptional()
  @IsISO8601({ strict: true }, { message: 'La fecha inicial no es válida.' })
  @Matches(FECHA, { message: 'La fecha inicial debe tener el formato AAAA-MM-DD.' })
  desde?: string;

  @IsOptional()
  @IsISO8601({ strict: true }, { message: 'La fecha final no es válida.' })
  @Matches(FECHA, { message: 'La fecha final debe tener el formato AAAA-MM-DD.' })
  hasta?: string;
}

export interface Proporcion {
  parte: number;
  total: number;
}

export interface Periodo {
  desde: string;
  hasta: string;
}

export class ResumenDashboardDto {
  periodo: Periodo;
  periodoAnterior: Periodo;
  contexto: { empleadosActivos: number; cursosConAsignaciones: number; areasConEmpleados: number };
  //estado, a hoy
  cumplimientoObligatorios: Proporcion;
  vencidas: { asignaciones: number; empleados: number };
  finalizacion: Proporcion;
  estados: { sinIniciar: number; enProceso: number; completadas: number; vencidas: number };
  //flujo, en el periodo y en el anterior
  certificados: { actual: number; anterior: number };
  horas: { actual: number; anterior: number };
  aprobacionPrimerIntento: { actual: Proporcion; anterior: Proporcion };
  diasParaCompletar: number | null;
}

export class AreaDashboardDto {
  id: string;
  nombre: string;
  cumplimientoObligatorios: Proporcion;
  participacion: Proporcion;
  promedioCalificacion: number | null;
  intentosCalificados: number;
}

export class MesDashboardDto {
  //AAAA-MM
  mes: string;
  certificados: number;
  horas: number;
}

export class CursoTiempoDto {
  id: string;
  titulo: string;
  diasPromedio: number;
  certificados: number;
}

export class OpcionesDashboardDto {
  areas: { id: string; nombre: string }[];
  puestos: { id: string; nombre: string; areaId: string }[];
  cursos: { id: string; titulo: string }[];
}
