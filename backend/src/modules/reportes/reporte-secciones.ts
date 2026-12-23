import type { Proporcion, ResumenDashboardDto } from '../dashboard/dto/dashboard.dto.js';
import type { DesgloseDto, NivelDesglose } from '../dashboard/dto/desglose.dto.js';
import type {
  CursoAbandono,
  CursoFinalizacion,
  CursoPorVencer,
  EmpleadoAvance,
  EmpleadoRezagado,
  EvaluacionReprobacion,
  MaterialConsultado,
} from '../dashboard/listas.repository.js';
import { nombreCompleto, type PersonaSab } from '../sab/sab.repository.js';
import type { SeccionDatos, SeccionTabla } from './dto/reporte.dto.js';
import type { CursoDelEmpleado, FilaAvanceEmpleado, FilaCertificado, FilaCurso, FilaIntento, FilaPendiente } from './reportes.repository.js';

//convierte las filas de las consultas en las secciones que dibujan el pdf y el excel

const numero = new Intl.NumberFormat('es-MX', { maximumFractionDigits: 1 });

//porcentaje con un decimal; sin total no hay porcentaje
function porcentaje(p: Proporcion): number | null {
  return p.total ? Math.round((p.parte * 1000) / p.total) / 10 : null;
}

function textoProporcion(p: Proporcion): string {
  const valor = porcentaje(p);
  return valor === null ? 'Sin datos' : `${numero.format(valor)} % (${numero.format(p.parte)} de ${numero.format(p.total)})`;
}

const siNo = (valor: boolean) => (valor ? 'Sí' : 'No');
const resultado = (aprobado: boolean) => (aprobado ? 'Aprobado' : 'Reprobado');

export const NOMBRE_NIVEL: Record<NivelDesglose, string> = {
  empresa: 'Empresa',
  marca: 'Marca',
  sucursal: 'Sucursal',
  area: 'Área',
  puesto: 'Puesto',
};

export function indicadores(r: ResumenDashboardDto): SeccionDatos {
  const anterior = (actual: number, previo: number) => `${numero.format(actual)} (periodo anterior: ${numero.format(previo)})`;
  const aprobacion = porcentaje(r.aprobacionPrimerIntento.actual);
  const aprobacionAnterior = porcentaje(r.aprobacionPrimerIntento.anterior);
  return {
    tipo: 'datos',
    titulo: 'Indicadores',
    datos: [
      ['Empleados activos', numero.format(r.contexto.empleadosActivos)],
      ['Cursos con asignaciones', numero.format(r.contexto.cursosConAsignaciones)],
      ['Cumplimiento de obligatorios', textoProporcion(r.cumplimientoObligatorios)],
      ['Finalización de asignaciones', textoProporcion(r.finalizacion)],
      ['Asignaciones vencidas', `${numero.format(r.vencidas.asignaciones)} (${numero.format(r.vencidas.empleados)} empleados)`],
      ['Sin iniciar', numero.format(r.estados.sinIniciar)],
      ['En proceso', numero.format(r.estados.enProceso)],
      ['Completadas', numero.format(r.estados.completadas)],
      ['Certificados emitidos', anterior(r.certificados.actual, r.certificados.anterior)],
      ['Horas de capacitación', anterior(r.horas.actual, r.horas.anterior)],
      [
        'Aprobación al primer intento',
        `${aprobacion === null ? 'Sin datos' : `${numero.format(aprobacion)} %`} (periodo anterior: ${
          aprobacionAnterior === null ? 'sin datos' : `${numero.format(aprobacionAnterior)} %`
        })`,
      ],
      ['Días promedio para completar un curso', r.diasParaCompletar === null ? 'Sin datos' : numero.format(r.diasParaCompletar)],
    ],
  };
}

//el desglose del dashboard: lo usan el ejecutivo, el avance por area y el comparativo
export function tablaDesglose(nivel: NivelDesglose, filas: DesgloseDto[], titulo?: string): SeccionTabla {
  return {
    tipo: 'tabla',
    titulo,
    columnas: [
      { titulo: NOMBRE_NIVEL[nivel] },
      { titulo: 'Empleados', tipo: 'numero' },
      { titulo: 'Participación', tipo: 'porcentaje' },
      { titulo: 'Cumplimiento de obligatorios', tipo: 'porcentaje' },
      { titulo: 'Vencidas', tipo: 'numero' },
      { titulo: 'Certificados', tipo: 'numero' },
      { titulo: 'Horas', tipo: 'numero' },
      { titulo: 'Aprobación al primer intento', tipo: 'porcentaje' },
      { titulo: 'Calificación promedio', tipo: 'numero' },
    ],
    filas: filas.map((g) => [
      g.nombre,
      g.participacion.total,
      porcentaje(g.participacion),
      porcentaje(g.cumplimientoObligatorios),
      g.vencidas,
      g.certificados,
      g.horas,
      porcentaje(g.aprobacionPrimerIntento),
      g.promedioCalificacion,
    ]),
    vacio: 'No hay grupos con empleados activos.',
  };
}

export function tablaMeses(meses: { mes: string; certificados: number; horas: number }[]): SeccionTabla {
  return {
    tipo: 'tabla',
    titulo: 'Certificados y horas por mes',
    columnas: [{ titulo: 'Mes' }, { titulo: 'Certificados', tipo: 'numero' }, { titulo: 'Horas', tipo: 'numero' }],
    filas: meses.map((m) => [m.mes, m.certificados, m.horas]),
    vacio: 'Sin certificados.',
  };
}

export interface ListasEjecutivo {
  porVencer: CursoPorVencer[];
  rezagados: EmpleadoRezagado[];
  menorFinalizacion: CursoFinalizacion[];
  abandono: CursoAbandono[];
  reprobacion: EvaluacionReprobacion[];
  consultados: MaterialConsultado[];
  mayorAvance: EmpleadoAvance[];
}

//las listas para actuar del dashboard, top 5 cada una
export function tablasListas(l: ListasEjecutivo, diasAntesDeVencer: number): SeccionTabla[] {
  return [
    {
      tipo: 'tabla',
      titulo: `Cursos por vencer en los próximos ${diasAntesDeVencer} días`,
      columnas: [{ titulo: 'Curso' }, { titulo: 'Vence el', tipo: 'fecha' }, { titulo: 'Empleados sin completar', tipo: 'numero' }],
      filas: l.porVencer.map((c) => [c.titulo, c.venceEl, c.empleados]),
      vacio: 'Ningún curso vence en esos días.',
    },
    {
      tipo: 'tabla',
      titulo: 'Empleados rezagados',
      columnas: [{ titulo: 'Empleado' }, { titulo: 'Puesto' }, { titulo: 'Sucursal' }, { titulo: 'Vencidos', tipo: 'numero' }, { titulo: 'Sin iniciar', tipo: 'numero' }],
      filas: l.rezagados.map((e) => [e.nombre, e.puesto, e.sucursal, e.vencidas, e.sinIniciar]),
      vacio: 'Nadie tiene obligatorios vencidos o sin iniciar.',
    },
    {
      tipo: 'tabla',
      titulo: 'Cursos con menor finalización',
      columnas: [{ titulo: 'Curso' }, { titulo: 'Completadas', tipo: 'numero' }, { titulo: 'Asignadas', tipo: 'numero' }, { titulo: 'Finalización', tipo: 'porcentaje' }],
      filas: l.menorFinalizacion.map((c) => [c.titulo, c.completadas, c.asignadas, porcentaje({ parte: c.completadas, total: c.asignadas })]),
      vacio: 'Ningún curso tiene 5 asignaciones o más.',
    },
    {
      tipo: 'tabla',
      titulo: 'Cursos con abandono (en proceso, sin actividad en 30 días)',
      columnas: [{ titulo: 'Curso' }, { titulo: 'Sin actividad', tipo: 'numero' }, { titulo: 'En proceso', tipo: 'numero' }],
      filas: l.abandono.map((c) => [c.titulo, c.abandonadas, c.enProceso]),
      vacio: 'Sin abandono.',
    },
    {
      tipo: 'tabla',
      titulo: 'Evaluaciones con más reprobación en el periodo',
      columnas: [
        { titulo: 'Evaluación' },
        { titulo: 'Curso' },
        { titulo: 'Intentos', tipo: 'numero' },
        { titulo: 'Reprobados', tipo: 'numero' },
        { titulo: 'Intentos para aprobar', tipo: 'numero' },
      ],
      filas: l.reprobacion.map((e) => [e.titulo, e.curso, e.intentos, e.reprobados, e.intentosParaAprobar === null ? null : Math.round(e.intentosParaAprobar * 10) / 10]),
      vacio: 'Ninguna evaluación tiene 5 intentos o más con reprobados.',
    },
    {
      tipo: 'tabla',
      titulo: 'Materiales más consultados',
      columnas: [{ titulo: 'Material' }, { titulo: 'Curso' }, { titulo: 'Consultas', tipo: 'numero' }, { titulo: 'Empleados', tipo: 'numero' }],
      filas: l.consultados.map((m) => [m.titulo, m.curso, m.consultas, m.empleados]),
      vacio: 'Sin consultas.',
    },
    {
      tipo: 'tabla',
      titulo: 'Empleados con mayor avance',
      columnas: [{ titulo: 'Empleado' }, { titulo: 'Puesto' }, { titulo: 'Sucursal' }, { titulo: 'Avance', tipo: 'porcentaje' }, { titulo: 'Cursos', tipo: 'numero' }],
      filas: l.mayorAvance.map((e) => [e.nombre, e.puesto, e.sucursal, e.avance, e.cursos]),
      vacio: 'Sin avance.',
    },
  ];
}

export function tablaAvanceEmpleados(filas: FilaAvanceEmpleado[]): SeccionTabla {
  return {
    tipo: 'tabla',
    columnas: [
      { titulo: 'Núm.' },
      { titulo: 'Empleado' },
      { titulo: 'Sucursal' },
      { titulo: 'Área' },
      { titulo: 'Puesto' },
      { titulo: 'Asignados', tipo: 'numero' },
      { titulo: 'Completados', tipo: 'numero' },
      { titulo: 'En proceso', tipo: 'numero' },
      { titulo: 'Sin iniciar', tipo: 'numero' },
      { titulo: 'Vencidos', tipo: 'numero' },
      { titulo: 'Avance', tipo: 'porcentaje' },
    ],
    filas: filas.map((e) => [e.numero, e.nombre, e.sucursal, e.area, e.puesto, e.asignados, e.completados, e.enProceso, e.sinIniciar, e.vencidos, e.avance]),
    vacio: 'No hay empleados activos con estos filtros.',
  };
}

export function seccionesEvaluaciones(filas: FilaIntento[]): [SeccionDatos, SeccionTabla] {
  const aprobados = filas.filter((i) => i.aprobado).length;
  const promedio = filas.length ? filas.reduce((suma, i) => suma + i.calificacion, 0) / filas.length : null;
  return [
    {
      tipo: 'datos',
      titulo: 'Resumen',
      datos: [
        ['Intentos', numero.format(filas.length)],
        ['Aprobados', textoProporcion({ parte: aprobados, total: filas.length })],
        ['Calificación promedio', promedio === null ? 'Sin datos' : numero.format(promedio)],
      ],
    },
    {
      tipo: 'tabla',
      columnas: [
        { titulo: 'Núm.' },
        { titulo: 'Empleado' },
        { titulo: 'Sucursal' },
        { titulo: 'Curso' },
        { titulo: 'Evaluación' },
        { titulo: 'Fecha', tipo: 'fecha' },
        { titulo: 'Intento', tipo: 'numero' },
        { titulo: 'Calificación', tipo: 'numero' },
        { titulo: 'Resultado' },
      ],
      filas: filas.map((i) => [i.numero, i.nombre, i.sucursal, i.curso, i.evaluacion, i.fecha, i.intento, i.calificacion, resultado(i.aprobado)]),
      vacio: 'No hay evaluaciones presentadas en el periodo.',
    },
  ];
}

export function tablaCursos(filas: FilaCurso[]): SeccionTabla {
  return {
    tipo: 'tabla',
    columnas: [
      { titulo: 'Curso' },
      { titulo: 'Asignados', tipo: 'numero' },
      { titulo: 'Completados', tipo: 'numero' },
      { titulo: 'Finalización', tipo: 'porcentaje' },
      { titulo: 'Certificados en el periodo', tipo: 'numero' },
      { titulo: 'Días promedio para completar', tipo: 'numero' },
    ],
    filas: filas.map((c) => [
      c.curso,
      c.asignados,
      c.completados,
      porcentaje({ parte: c.completados, total: c.asignados }),
      c.certificadosPeriodo,
      c.diasPromedio === null ? null : Math.round(c.diasPromedio * 10) / 10,
    ]),
    vacio: 'No hay cursos asignados ni certificados con estos filtros.',
  };
}

export function tablaPendientes(filas: FilaPendiente[]): SeccionTabla {
  return {
    tipo: 'tabla',
    columnas: [
      { titulo: 'Núm.' },
      { titulo: 'Empleado' },
      { titulo: 'Sucursal' },
      { titulo: 'Puesto' },
      { titulo: 'Curso' },
      { titulo: 'Obligatorio' },
      { titulo: 'Estado' },
      { titulo: 'Fecha límite', tipo: 'fecha' },
      { titulo: 'Días de atraso', tipo: 'numero' },
    ],
    filas: filas.map((p) => [
      p.numero,
      p.nombre,
      p.sucursal,
      p.puesto,
      p.curso,
      siNo(p.obligatorio),
      p.diasAtraso !== null ? 'Vencido' : p.iniciada ? 'En proceso' : 'Sin iniciar',
      p.fechaLimite,
      p.diasAtraso,
    ]),
    vacio: 'No hay cursos pendientes.',
  };
}

export function seccionesCertificados(filas: FilaCertificado[]): [SeccionDatos, SeccionTabla] {
  const horas = filas.reduce((suma, c) => suma + c.horas, 0);
  return [
    {
      tipo: 'datos',
      titulo: 'Resumen',
      datos: [
        ['Certificados', numero.format(filas.length)],
        ['Horas', numero.format(horas)],
      ],
    },
    {
      tipo: 'tabla',
      columnas: [
        { titulo: 'Folio' },
        { titulo: 'Núm.' },
        { titulo: 'Empleado' },
        { titulo: 'Sucursal' },
        { titulo: 'Curso' },
        { titulo: 'Fecha', tipo: 'fecha' },
        { titulo: 'Horas', tipo: 'numero' },
        { titulo: 'Calificación', tipo: 'numero' },
      ],
      filas: filas.map((c) => [c.folio, c.numero, c.nombre, c.sucursal, c.curso, c.fecha, c.horas, c.calificacion]),
      vacio: 'No hay certificados emitidos en el periodo.',
    },
  ];
}

function estadoCurso(c: CursoDelEmpleado): string {
  if (c.completada) return 'Completado';
  if (c.vencido) return 'Vencido';
  return c.iniciada ? 'En proceso' : 'Sin iniciar';
}

export function seccionesHistorial(
  e: PersonaSab,
  cursos: CursoDelEmpleado[],
  intentos: Omit<FilaIntento, 'numero' | 'nombre' | 'sucursal'>[],
  certificados: Omit<FilaCertificado, 'numero' | 'nombre' | 'sucursal'>[],
): (SeccionDatos | SeccionTabla)[] {
  const horas = certificados.reduce((suma, c) => suma + c.horas, 0);
  return [
    {
      tipo: 'datos',
      titulo: 'Empleado',
      datos: [
        ['Número de empleado', String(e.noEmpleado)],
        ['Nombre', nombreCompleto(e)],
        ['Empresa', e.empresa],
        ['Marca', e.marca],
        ['Sucursal', e.sucursal],
        ['Área', e.departamento ?? '—'],
        ['Puesto', e.puesto ?? '—'],
        ['Fecha de ingreso', e.fechaIngreso ? e.fechaIngreso.split('-').reverse().join('/') : '—'],
        ['Estado', e.activo ? 'Activo' : 'Dado de baja'],
      ],
    },
    {
      tipo: 'datos',
      titulo: 'Resumen',
      datos: [
        ['Cursos asignados', numero.format(cursos.length)],
        ['Completados', numero.format(cursos.filter((c) => c.completada).length)],
        ['Vencidos', numero.format(cursos.filter((c) => !c.completada && c.vencido).length)],
        ['Certificados', numero.format(certificados.length)],
        ['Horas acumuladas', numero.format(horas)],
      ],
    },
    {
      tipo: 'tabla',
      titulo: 'Cursos asignados',
      columnas: [{ titulo: 'Curso' }, { titulo: 'Obligatorio' }, { titulo: 'Estado' }, { titulo: 'Fecha límite', tipo: 'fecha' }, { titulo: 'Avance', tipo: 'porcentaje' }],
      filas: cursos.map((c) => [c.curso, siNo(c.obligatorio), estadoCurso(c), c.fechaLimite, c.avance]),
      vacio: e.activo ? 'No tiene cursos asignados.' : 'Un empleado dado de baja ya no tiene cursos asignados.',
    },
    {
      tipo: 'tabla',
      titulo: 'Evaluaciones presentadas',
      columnas: [
        { titulo: 'Curso' },
        { titulo: 'Evaluación' },
        { titulo: 'Fecha', tipo: 'fecha' },
        { titulo: 'Intento', tipo: 'numero' },
        { titulo: 'Calificación', tipo: 'numero' },
        { titulo: 'Resultado' },
      ],
      filas: intentos.map((i) => [i.curso, i.evaluacion, i.fecha, i.intento, i.calificacion, resultado(i.aprobado)]),
      vacio: 'No ha presentado evaluaciones.',
    },
    {
      tipo: 'tabla',
      titulo: 'Certificados',
      columnas: [{ titulo: 'Folio' }, { titulo: 'Curso' }, { titulo: 'Fecha', tipo: 'fecha' }, { titulo: 'Horas', tipo: 'numero' }, { titulo: 'Calificación', tipo: 'numero' }],
      filas: certificados.map((c) => [c.folio, c.curso, c.fecha, c.horas, c.calificacion]),
      vacio: 'No tiene certificados.',
    },
  ];
}
