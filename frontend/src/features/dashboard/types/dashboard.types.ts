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

export type NivelDesglose = 'empresa' | 'marca' | 'sucursal' | 'area' | 'puesto';

//un grupo del desglose; los porcentajes se calculan aqui sobre los conteos
export interface FilaDesglose {
  //id de SAB del grupo
  id: number;
  nombre: string;
  //a hoy
  cumplimientoObligatorios: Proporcion;
  vencidas: number;
  participacion: Proporcion;
  //del periodo
  certificados: number;
  horas: number;
  aprobacionPrimerIntento: Proporcion;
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
  areas: { id: number; nombre: string }[];
  //las areas donde alguien tiene ese puesto: en SAB el area es de la persona, no del puesto
  puestos: { id: number; nombre: string; areaIds: number[] }[];
  cursos: { id: string; titulo: string }[];
}

export type Atajo = 'mes' | 'mes-anterior' | 'tres-meses' | 'ano' | 'rango';

//los filtros de la pagina (en la url); empresa, marca y sucursal vienen de la barra superior
export interface FiltrosDashboard {
  seccion: SeccionDashboard;
  //en toda la plataforma, el superusuario compara por empresa o por marca. areaId y puestoId son ids de SAB en texto, como en la url
  por: 'empresa' | 'marca';
  atajo: Atajo;
  desde: string;
  hasta: string;
  areaId: string;
  puestoId: string;
  cursoId: string;
}

//las tres pestanas del dashboard, una por pregunta
export type SeccionDashboard = 'cumplimiento' | 'actividad' | 'cursos' | 'comparativo';

//listas para actuar, top 5
export type TipoLista = 'por-vencer' | 'rezagados' | 'menor-finalizacion' | 'abandono' | 'reprobacion' | 'consultados' | 'mayor-avance';

export interface CursoPorVencer {
  id: string;
  titulo: string;
  venceEl: string;
  empleados: number;
}

export interface EmpleadoRezagado {
  sabUsuarioId: number;
  nombre: string;
  puesto: string | null;
  sucursal: string;
  vencidas: number;
  sinIniciar: number;
}

export interface CursoFinalizacion {
  id: string;
  titulo: string;
  completadas: number;
  asignadas: number;
}

export interface CursoAbandono {
  id: string;
  titulo: string;
  abandonadas: number;
  enProceso: number;
}

export interface EvaluacionReprobacion {
  id: string;
  titulo: string;
  curso: string;
  intentos: number;
  reprobados: number;
  intentosParaAprobar: number | null;
}

export interface MaterialConsultado {
  id: string;
  titulo: string;
  curso: string;
  consultas: number;
  empleados: number;
}

export interface EmpleadoAvance {
  sabUsuarioId: number;
  nombre: string;
  puesto: string | null;
  sucursal: string;
  avance: number;
  cursos: number;
}

export interface FilasPorLista {
  'por-vencer': CursoPorVencer[];
  rezagados: EmpleadoRezagado[];
  'menor-finalizacion': CursoFinalizacion[];
  abandono: CursoAbandono[];
  reprobacion: EvaluacionReprobacion[];
  consultados: MaterialConsultado[];
  'mayor-avance': EmpleadoAvance[];
}
