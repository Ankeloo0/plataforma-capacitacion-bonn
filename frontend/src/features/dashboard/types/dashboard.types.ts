export interface Proporcion {
  parte: number;
  total: number;
}

export interface Periodo {
  desde: string;
  hasta: string;
}

export interface ResumenDashboard {
  periodo: Periodo;
  periodoAnterior: Periodo;
  contexto: { empleadosActivos: number; cursosConAsignaciones: number; areasConEmpleados: number };
  cumplimientoObligatorios: Proporcion;
  vencidas: { asignaciones: number; empleados: number };
  finalizacion: Proporcion;
  estados: { sinIniciar: number; enProceso: number; completadas: number; vencidas: number };
  certificados: { actual: number; anterior: number };
  horas: { actual: number; anterior: number };
  aprobacionPrimerIntento: { actual: Proporcion; anterior: Proporcion };
  diasParaCompletar: number | null;
}

export interface AreaDashboard {
  id: string;
  nombre: string;
  cumplimientoObligatorios: Proporcion;
  participacion: Proporcion;
  promedioCalificacion: number | null;
  intentosCalificados: number;
}

export interface MesDashboard {
  mes: string;
  certificados: number;
  horas: number;
}

export interface CursoTiempo {
  id: string;
  titulo: string;
  diasPromedio: number;
  certificados: number;
}

export interface OpcionesDashboard {
  areas: { id: string; nombre: string }[];
  puestos: { id: string; nombre: string; areaId: string }[];
  cursos: { id: string; titulo: string }[];
}

export type Atajo = 'mes' | 'mes-anterior' | 'tres-meses' | 'ano' | 'rango';

//los filtros de la pagina (en la url); empresa, marca y sucursal vienen de la barra superior
export interface FiltrosDashboard {
  atajo: Atajo;
  desde: string;
  hasta: string;
  areaId: string;
  puestoId: string;
  cursoId: string;
}
