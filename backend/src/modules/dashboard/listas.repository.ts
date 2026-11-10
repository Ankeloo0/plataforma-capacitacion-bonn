import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import type { DataSource } from 'typeorm';
import type { Alcance } from '../../common/interfaces/usuario-sesion.interface.js';
import type { DashboardFiltrosDto, Periodo } from './dto/dashboard.dto.js';
import { asignaciones, COLUMNAS_ASIGNACION, COLUMNAS_INTENTO, condiciones, INTENTOS, rango } from './dashboard.sql.js';

//cuantas filas trae cada lista y los minimos para no senalar con pocos casos
const TOP = 5;
const MINIMO_ASIGNACIONES = 5;
const MINIMO_INTENTOS = 5;
//en proceso y sin actividad en estos dias cuenta como abandono
const DIAS_SIN_ACTIVIDAD = 30;

const NOMBRE = `concat_ws(' ', u.nombres, u.apellido_paterno, u.apellido_materno)`;

//la evaluacion cuenta si tiene preguntas activas y no menos de las que pide por intento (como en el avance del empleado)
const PRESENTABLE = `(SELECT count(*) FROM preguntas pr WHERE pr.evaluacion_id = ev.id AND pr.activo)
                     >= greatest(1, coalesce(ev.preguntas_por_intento, 1))`;

export interface CursoPorVencer {
  id: string;
  titulo: string;
  venceEl: string;
  empleados: number;
}

export interface EmpleadoRezagado {
  id: string;
  nombre: string;
  puesto: string;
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
  id: string;
  nombre: string;
  puesto: string;
  sucursal: string;
  avance: number;
  cursos: number;
}

// Listas para actuar: top 5 con los filtros comunes del dashboard
@Injectable()
export class ListasRepository {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  //asignaciones sin completar que vencen entre hoy y hoy + dias
  async porVencer(f: DashboardFiltrosDto, alcance: Alcance, zonaHoraria: string, dias: number): Promise<CursoPorVencer[]> {
    const params: unknown[] = [zonaHoraria];
    const donde = condiciones(f, alcance, params, COLUMNAS_ASIGNACION);
    params.push(dias, TOP);
    return this.dataSource.query(
      `WITH ${asignaciones(donde)}
       SELECT c.id, c.titulo, to_char(min(a.fecha_limite), 'YYYY-MM-DD') AS "venceEl", count(*)::int AS empleados
       FROM asig a JOIN cursos c ON c.id = a.curso_id CROSS JOIN hoy
       WHERE NOT a.completada AND a.fecha_limite BETWEEN hoy.dia AND hoy.dia + $${params.length - 1}::int
       GROUP BY c.id, c.titulo
       ORDER BY min(a.fecha_limite), empleados DESC, c.titulo
       LIMIT $${params.length}`,
      params,
    );
  }

  //obligatorias sin completar, vencidas o sin iniciar; primero quien tiene mas vencidas
  async rezagados(f: DashboardFiltrosDto, alcance: Alcance, zonaHoraria: string): Promise<EmpleadoRezagado[]> {
    const params: unknown[] = [zonaHoraria];
    const donde = condiciones(f, alcance, params, COLUMNAS_ASIGNACION);
    params.push(TOP);
    return this.dataSource.query(
      `WITH ${asignaciones(donde)},
       por_empleado AS (
         SELECT empleado_id,
                count(*) FILTER (WHERE fuera_de_plazo)::int AS vencidas,
                count(*) FILTER (WHERE NOT fuera_de_plazo AND NOT iniciada)::int AS sin_iniciar
         FROM asig WHERE es_obligatorio AND NOT completada
         GROUP BY empleado_id
       )
       SELECT e.id, ${NOMBRE} AS nombre, p.nombre AS puesto, s.nombre AS sucursal,
              pe.vencidas, pe.sin_iniciar AS "sinIniciar"
       FROM por_empleado pe
       JOIN empleados e ON e.id = pe.empleado_id JOIN usuarios u ON u.id = e.usuario_id
       JOIN puestos p ON p.id = e.puesto_id JOIN sucursales s ON s.id = u.sucursal_id
       WHERE pe.vencidas + pe.sin_iniciar > 0
       ORDER BY pe.vencidas DESC, pe.sin_iniciar DESC, nombre
       LIMIT $${params.length}`,
      params,
    );
  }

  //a hoy; solo cursos con un minimo de asignaciones
  async menorFinalizacion(f: DashboardFiltrosDto, alcance: Alcance, zonaHoraria: string): Promise<CursoFinalizacion[]> {
    const params: unknown[] = [zonaHoraria];
    const donde = condiciones(f, alcance, params, COLUMNAS_ASIGNACION);
    params.push(MINIMO_ASIGNACIONES, TOP);
    return this.dataSource.query(
      `WITH ${asignaciones(donde)}
       SELECT c.id, c.titulo, count(*) FILTER (WHERE a.completada)::int AS completadas, count(*)::int AS asignadas
       FROM asig a JOIN cursos c ON c.id = a.curso_id
       GROUP BY c.id, c.titulo
       HAVING count(*) >= $${params.length - 1}
       ORDER BY count(*) FILTER (WHERE a.completada)::float / count(*), count(*) DESC, c.titulo
       LIMIT $${params.length}`,
      params,
    );
  }

  //en proceso cuya ultima actividad (consulta de un material o intento) es de hace mas de N dias
  async abandono(f: DashboardFiltrosDto, alcance: Alcance, zonaHoraria: string): Promise<CursoAbandono[]> {
    const params: unknown[] = [zonaHoraria];
    const donde = condiciones(f, alcance, params, COLUMNAS_ASIGNACION);
    params.push(DIAS_SIN_ACTIVIDAD, TOP);
    return this.dataSource.query(
      `WITH ${asignaciones(donde)},
       en_proceso AS (
         SELECT a.curso_id,
                greatest((SELECT max(pm.ultima_consulta_en) FROM progreso_materiales pm
                          JOIN materiales m ON m.id = pm.material_id JOIN temas t ON t.id = m.tema_id
                          WHERE t.curso_id = a.curso_id AND pm.empleado_id = a.empleado_id),
                         (SELECT max(i.iniciado_en) FROM intentos i
                          JOIN evaluaciones ev ON ev.id = i.evaluacion_id LEFT JOIN temas te ON te.id = ev.tema_id
                          WHERE coalesce(ev.curso_id, te.curso_id) = a.curso_id AND i.empleado_id = a.empleado_id)) AS ultima
         FROM asig a WHERE a.iniciada AND NOT a.completada
       )
       SELECT c.id, c.titulo,
              count(*) FILTER (WHERE ep.ultima < now() - make_interval(days => $${params.length - 1}::int))::int AS abandonadas,
              count(*)::int AS "enProceso"
       FROM en_proceso ep JOIN cursos c ON c.id = ep.curso_id
       GROUP BY c.id, c.titulo
       HAVING count(*) FILTER (WHERE ep.ultima < now() - make_interval(days => $${params.length - 1}::int)) > 0
       ORDER BY count(*) FILTER (WHERE ep.ultima < now() - make_interval(days => $${params.length - 1}::int))::float / count(*) DESC,
                abandonadas DESC, c.titulo
       LIMIT $${params.length}`,
      params,
    );
  }

  //intentos finalizados en el periodo; solo evaluaciones con un minimo de intentos y alguno reprobado
  async reprobacion(f: DashboardFiltrosDto, alcance: Alcance, zonaHoraria: string, periodo: Periodo): Promise<EvaluacionReprobacion[]> {
    const params: unknown[] = [zonaHoraria];
    const donde = condiciones(f, alcance, params, COLUMNAS_INTENTO);
    const enPeriodo = rango('i.finalizado_en', periodo, params);
    params.push(MINIMO_INTENTOS, TOP);
    return this.dataSource.query(
      `SELECT ev.id, ev.titulo, c.titulo AS curso, count(*)::int AS intentos,
              count(*) FILTER (WHERE NOT i.aprobado)::int AS reprobados,
              (avg(i.numero) FILTER (WHERE i.aprobado))::float AS "intentosParaAprobar"
       ${INTENTOS}
       JOIN cursos c ON c.id = coalesce(ev.curso_id, te.curso_id)
       WHERE i.finalizado_en IS NOT NULL AND ${donde} AND ${enPeriodo}
       GROUP BY ev.id, ev.titulo, c.titulo
       HAVING count(*) >= $${params.length - 1} AND count(*) FILTER (WHERE NOT i.aprobado) > 0
       ORDER BY count(*) FILTER (WHERE NOT i.aprobado)::float / count(*) DESC, count(*) DESC, ev.titulo
       LIMIT $${params.length}`,
      params,
    );
  }

  //consultas acumuladas; cuentan tambien las de materiales ya ocultos (regla 2)
  async consultados(f: DashboardFiltrosDto, alcance: Alcance): Promise<MaterialConsultado[]> {
    const params: unknown[] = [];
    const donde = condiciones(f, alcance, params, { sucursal: 'u.sucursal_id', area: 'p.area_id', puesto: 'e.puesto_id', curso: 't.curso_id' });
    params.push(TOP);
    return this.dataSource.query(
      `SELECT m.id, m.titulo, c.titulo AS curso, sum(pm.total_consultas)::int AS consultas, count(DISTINCT pm.empleado_id)::int AS empleados
       FROM progreso_materiales pm
       JOIN materiales m ON m.id = pm.material_id JOIN temas t ON t.id = m.tema_id JOIN cursos c ON c.id = t.curso_id
       JOIN empleados e ON e.id = pm.empleado_id JOIN usuarios u ON u.id = e.usuario_id JOIN puestos p ON p.id = e.puesto_id
       WHERE ${donde}
       GROUP BY m.id, m.titulo, c.titulo
       ORDER BY consultas DESC, empleados DESC, m.titulo
       LIMIT $${params.length}`,
      params,
    );
  }

  //avance de cada asignacion como el del empleado; 100 con certificado
  async mayorAvance(f: DashboardFiltrosDto, alcance: Alcance, zonaHoraria: string): Promise<EmpleadoAvance[]> {
    const params: unknown[] = [zonaHoraria];
    const donde = condiciones(f, alcance, params, COLUMNAS_ASIGNACION);
    params.push(TOP);
    return this.dataSource.query(
      `WITH ${asignaciones(donde)},
       conteo AS (
         SELECT a.empleado_id, a.completada,
                (SELECT count(*) FROM materiales m JOIN temas t ON t.id = m.tema_id
                 WHERE t.curso_id = a.curso_id AND t.activo AND m.activo) AS materiales,
                (SELECT count(*) FROM progreso_materiales pm
                 JOIN materiales m ON m.id = pm.material_id AND m.activo JOIN temas t ON t.id = m.tema_id AND t.activo
                 WHERE t.curso_id = a.curso_id AND pm.empleado_id = a.empleado_id AND pm.completado_en IS NOT NULL) AS hechos,
                (SELECT count(*) FROM evaluaciones ev LEFT JOIN temas t ON t.id = ev.tema_id
                 WHERE (ev.curso_id = a.curso_id OR (t.curso_id = a.curso_id AND t.activo)) AND ${PRESENTABLE}) AS evaluaciones,
                (SELECT count(*) FROM evaluaciones ev LEFT JOIN temas t ON t.id = ev.tema_id
                 WHERE (ev.curso_id = a.curso_id OR (t.curso_id = a.curso_id AND t.activo)) AND ${PRESENTABLE}
                   AND EXISTS (SELECT 1 FROM intentos i WHERE i.evaluacion_id = ev.id AND i.empleado_id = a.empleado_id AND i.aprobado)) AS aprobadas
         FROM asig a
       ),
       por_empleado AS (
         SELECT empleado_id, count(*)::int AS cursos,
                avg(CASE WHEN completada THEN 100
                         WHEN materiales + evaluaciones = 0 THEN 0
                         ELSE floor((hechos + aprobadas) * 100.0 / (materiales + evaluaciones)) END)::float AS avance
         FROM conteo GROUP BY empleado_id
       )
       SELECT e.id, ${NOMBRE} AS nombre, p.nombre AS puesto, s.nombre AS sucursal, round(pe.avance)::int AS avance, pe.cursos
       FROM por_empleado pe
       JOIN empleados e ON e.id = pe.empleado_id JOIN usuarios u ON u.id = e.usuario_id
       JOIN puestos p ON p.id = e.puesto_id JOIN sucursales s ON s.id = u.sucursal_id
       WHERE pe.avance > 0
       ORDER BY pe.avance DESC, pe.cursos DESC, nombre
       LIMIT $${params.length}`,
      params,
    );
  }
}
