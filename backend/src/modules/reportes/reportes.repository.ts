import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import type { DataSource } from 'typeorm';
import { PERSONAS, personasComoJson } from '../asignaciones/personas.sql.js';
import { asignaciones, AVANCE, CERTIFICADOS, CURSO_DE_EVALUACION, delCurso, INTENTOS, rango } from '../dashboard/dashboard.sql.js';
import type { DashboardFiltrosDto, Periodo } from '../dashboard/dto/dashboard.dto.js';
import { nombreCompleto, type PersonaSab } from '../sab/sab.repository.js';

export interface FilaAvanceEmpleado {
  numero: string;
  nombre: string;
  sucursal: string;
  area: string | null;
  puesto: string | null;
  asignados: number;
  completados: number;
  enProceso: number;
  sinIniciar: number;
  vencidos: number;
  avance: number | null;
}

export interface FilaIntento {
  numero: string;
  nombre: string;
  sucursal: string;
  curso: string;
  evaluacion: string;
  fecha: string;
  intento: number;
  calificacion: number;
  aprobado: boolean;
}

export interface FilaCurso {
  curso: string;
  asignados: number;
  completados: number;
  certificadosPeriodo: number;
  diasPromedio: number | null;
}

export interface FilaPendiente {
  numero: string;
  nombre: string;
  sucursal: string;
  puesto: string | null;
  curso: string;
  obligatorio: boolean;
  iniciada: boolean;
  fechaLimite: string | null;
  diasAtraso: number | null;
}

export interface FilaCertificado {
  folio: string;
  numero: string;
  nombre: string;
  sucursal: string;
  curso: string;
  fecha: string;
  horas: number;
  calificacion: number;
}

export interface CursoDelEmpleado {
  curso: string;
  obligatorio: boolean;
  completada: boolean;
  iniciada: boolean;
  vencido: boolean;
  fechaLimite: string | null;
  avance: number;
}

//los datos de la persona que llevan las filas; el resto sale de PostgreSQL
type DeLaPersona = 'numero' | 'nombre' | 'sucursal' | 'area' | 'puesto';
type SinPersona<T> = Omit<T, DeLaPersona> & { sabUsuarioId: number };

//consultas de los reportes de detalle; los resumenes salen de las del dashboard.
//las personas llegan de SAB ya filtradas (dashboard.sql.ts), y su orden es el de las filas.
//limite: el servicio pide una fila de mas para saber si el reporte se pasa
@Injectable()
export class ReportesRepository {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  //personas activas, una fila por cada una; con un curso elegido, solo quienes lo tienen asignado
  async avanceEmpleados(personas: PersonaSab[], f: DashboardFiltrosDto, zonaHoraria: string, limite: number): Promise<FilaAvanceEmpleado[]> {
    const params: unknown[] = [personasComoJson(personas), zonaHoraria];
    const asignadas = asignaciones(f, params);
    params.push(limite);
    const filas: SinPersona<FilaAvanceEmpleado>[] = await this.dataSource.query(
      `WITH ${asignadas},
       ${AVANCE},
       por_empleado AS (
         SELECT a.sab_usuario_id, count(*)::int AS asignados,
                count(*) FILTER (WHERE a.completada)::int AS completados,
                count(*) FILTER (WHERE NOT a.completada AND a.iniciada)::int AS en_proceso,
                count(*) FILTER (WHERE NOT a.completada AND NOT a.iniciada)::int AS sin_iniciar,
                count(*) FILTER (WHERE NOT a.completada AND a.fuera_de_plazo)::int AS vencidos,
                round(avg(av.avance))::int AS avance
         FROM asig a JOIN avance av ON av.sab_usuario_id = a.sab_usuario_id AND av.curso_id = a.curso_id
         GROUP BY a.sab_usuario_id
       )
       SELECT p.sab_usuario_id AS "sabUsuarioId",
              coalesce(pe.asignados, 0) AS asignados, coalesce(pe.completados, 0) AS completados,
              coalesce(pe.en_proceso, 0) AS "enProceso", coalesce(pe.sin_iniciar, 0) AS "sinIniciar",
              coalesce(pe.vencidos, 0) AS vencidos, pe.avance
       FROM personas p
       LEFT JOIN por_empleado pe ON pe.sab_usuario_id = p.sab_usuario_id
       ${f.cursoId ? 'WHERE pe.sab_usuario_id IS NOT NULL' : ''}
       ORDER BY p.orden
       LIMIT $${params.length}`,
      params,
    );
    return conPersona(filas, personas);
  }

  //intentos finalizados en el periodo, el mas reciente primero
  async resultadosEvaluaciones(
    personas: PersonaSab[],
    f: DashboardFiltrosDto,
    zonaHoraria: string,
    periodo: Periodo,
    limite: number,
  ): Promise<FilaIntento[]> {
    const params: unknown[] = [personasComoJson(personas), zonaHoraria];
    const donde = delCurso(f, CURSO_DE_EVALUACION, params);
    const enPeriodo = rango('i.finalizado_en', periodo, params);
    params.push(limite);
    const filas: SinPersona<FilaIntento>[] = await this.dataSource.query(
      `WITH ${PERSONAS}
       SELECT p.sab_usuario_id AS "sabUsuarioId", c.titulo AS curso, ev.titulo AS evaluacion,
              to_char(i.finalizado_en AT TIME ZONE $2, 'YYYY-MM-DD') AS fecha, i.numero AS intento,
              i.calificacion::float AS calificacion, i.aprobado
       ${INTENTOS}
       JOIN cursos c ON c.id = ${CURSO_DE_EVALUACION}
       WHERE i.finalizado_en IS NOT NULL AND ${donde} AND ${enPeriodo}
       ORDER BY i.finalizado_en DESC, p.orden, i.id
       LIMIT $${params.length}`,
      params,
    );
    return conPersona(filas, personas);
  }

  //finalizacion a hoy, de las activas, y certificados del periodo, de todas; los cursos con alguna de las dos cosas
  async cursosCompletados(personas: PersonaSab[], f: DashboardFiltrosDto, zonaHoraria: string, periodo: Periodo): Promise<FilaCurso[]> {
    const deEstado: unknown[] = [personasComoJson(personas.filter((p) => p.activo)), zonaHoraria];
    const deFlujo: unknown[] = [personasComoJson(personas), zonaHoraria];
    const donde = delCurso(f, 'ce.curso_id', deFlujo);
    const enPeriodo = rango('ce.emitido_en', periodo, deFlujo);
    const [asignados, certificados]: [
      (Pick<FilaCurso, 'curso' | 'asignados' | 'completados'> & { id: string })[],
      (Pick<FilaCurso, 'curso' | 'certificadosPeriodo' | 'diasPromedio'> & { id: string })[],
    ] = await Promise.all([
      this.dataSource.query(
        `WITH ${asignaciones(f, deEstado)}
         SELECT c.id, c.titulo AS curso, count(*)::int AS asignados, count(*) FILTER (WHERE a.completada)::int AS completados
         FROM asig a JOIN cursos c ON c.id = a.curso_id
         GROUP BY c.id, c.titulo`,
        deEstado,
      ),
      this.dataSource.query(
        `WITH ${PERSONAS}
         SELECT c.id, c.titulo AS curso, count(*)::int AS "certificadosPeriodo",
                (avg(extract(epoch FROM ce.emitido_en - pc.primera) / 86400) FILTER (WHERE pc.primera IS NOT NULL))::float AS "diasPromedio"
         ${CERTIFICADOS}
         JOIN cursos c ON c.id = ce.curso_id
         LEFT JOIN LATERAL (SELECT min(pm.primera_consulta_en) AS primera
                            FROM progreso_materiales pm JOIN materiales m ON m.id = pm.material_id JOIN temas t ON t.id = m.tema_id
                            WHERE t.curso_id = ce.curso_id AND pm.empleado_id = ce.empleado_id) pc ON true
         WHERE ${donde} AND ${enPeriodo}
         GROUP BY c.id, c.titulo`,
        deFlujo,
      ),
    ]);
    const filas = new Map<string, FilaCurso>();
    for (const { id, ...fila } of asignados) filas.set(id, { ...fila, certificadosPeriodo: 0, diasPromedio: null });
    for (const { id, ...fila } of certificados) filas.set(id, { asignados: 0, completados: 0, ...filas.get(id), ...fila });
    return [...filas.values()].sort((a, b) => a.curso.localeCompare(b.curso, 'es'));
  }

  //personas activas; asignaciones sin completar: primero las vencidas, de la mas atrasada a la menos
  async pendientes(personas: PersonaSab[], f: DashboardFiltrosDto, zonaHoraria: string, limite: number): Promise<FilaPendiente[]> {
    const params: unknown[] = [personasComoJson(personas), zonaHoraria];
    const asignadas = asignaciones(f, params);
    params.push(limite);
    const filas: SinPersona<FilaPendiente>[] = await this.dataSource.query(
      `WITH ${asignadas}
       SELECT a.sab_usuario_id AS "sabUsuarioId", c.titulo AS curso,
              a.es_obligatorio AS obligatorio, a.iniciada, to_char(a.fecha_limite, 'YYYY-MM-DD') AS "fechaLimite",
              CASE WHEN a.fuera_de_plazo THEN hoy.dia - a.fecha_limite END AS "diasAtraso"
       FROM asig a
       CROSS JOIN hoy
       JOIN cursos c ON c.id = a.curso_id
       WHERE NOT a.completada
       ORDER BY a.fuera_de_plazo DESC, a.fecha_limite NULLS LAST, a.orden, c.titulo, c.id
       LIMIT $${params.length}`,
      params,
    );
    return conPersona(filas, personas);
  }

  //nombre y curso salen del certificado: son los de cuando se emitio
  async certificados(
    personas: PersonaSab[],
    f: DashboardFiltrosDto,
    zonaHoraria: string,
    periodo: Periodo,
    limite: number,
  ): Promise<FilaCertificado[]> {
    const params: unknown[] = [personasComoJson(personas), zonaHoraria];
    const donde = delCurso(f, 'ce.curso_id', params);
    const enPeriodo = rango('ce.emitido_en', periodo, params);
    params.push(limite);
    const filas: (SinPersona<FilaCertificado> & { nombre: string })[] = await this.dataSource.query(
      `WITH ${PERSONAS}
       SELECT p.sab_usuario_id AS "sabUsuarioId", ce.folio, ce.nombre_empleado AS nombre, ce.titulo_curso AS curso,
              to_char(ce.emitido_en AT TIME ZONE $2, 'YYYY-MM-DD') AS fecha, ce.duracion_horas::float AS horas,
              ce.calificacion_final::float AS calificacion
       ${CERTIFICADOS}
       WHERE ${donde} AND ${enPeriodo}
       ORDER BY ce.emitido_en DESC, ce.folio
       LIMIT $${params.length}`,
      params,
    );
    return conPersona(filas, personas).map((fila, i) => ({ ...fila, nombre: filas[i].nombre }));
  }

  //los cursos que recibe hoy una persona activa
  cursosDelEmpleado(persona: PersonaSab, zonaHoraria: string): Promise<CursoDelEmpleado[]> {
    const params: unknown[] = [personasComoJson([persona]), zonaHoraria];
    return this.dataSource.query(
      `WITH ${asignaciones({}, params)},
       ${AVANCE}
       SELECT c.titulo AS curso, a.es_obligatorio AS obligatorio, a.completada, a.iniciada, a.fuera_de_plazo AS vencido,
              to_char(a.fecha_limite, 'YYYY-MM-DD') AS "fechaLimite", av.avance::int AS avance
       FROM asig a
       JOIN avance av ON av.sab_usuario_id = a.sab_usuario_id AND av.curso_id = a.curso_id
       JOIN cursos c ON c.id = a.curso_id
       ORDER BY c.titulo, c.id`,
      params,
    );
  }

  intentosDelEmpleado(empleadoId: string, zonaHoraria: string): Promise<Omit<FilaIntento, 'numero' | 'nombre' | 'sucursal'>[]> {
    return this.dataSource.query(
      `SELECT c.titulo AS curso, ev.titulo AS evaluacion, to_char(i.finalizado_en AT TIME ZONE $1, 'YYYY-MM-DD') AS fecha,
              i.numero AS intento, i.calificacion::float AS calificacion, i.aprobado
       FROM intentos i
       JOIN evaluaciones ev ON ev.id = i.evaluacion_id
       LEFT JOIN temas te ON te.id = ev.tema_id
       JOIN cursos c ON c.id = coalesce(ev.curso_id, te.curso_id)
       WHERE i.empleado_id = $2 AND i.finalizado_en IS NOT NULL
       ORDER BY i.finalizado_en DESC, i.id`,
      [zonaHoraria, empleadoId],
    );
  }

  certificadosDelEmpleado(empleadoId: string, zonaHoraria: string): Promise<Omit<FilaCertificado, 'numero' | 'nombre' | 'sucursal'>[]> {
    return this.dataSource.query(
      `SELECT folio, titulo_curso AS curso, to_char(emitido_en AT TIME ZONE $1, 'YYYY-MM-DD') AS fecha,
              duracion_horas::float AS horas, calificacion_final::float AS calificacion
       FROM certificados
       WHERE empleado_id = $2
       ORDER BY emitido_en DESC, folio`,
      [zonaHoraria, empleadoId],
    );
  }

  async tituloDeCurso(cursoId: string): Promise<string | null> {
    const [fila]: { titulo: string }[] = await this.dataSource.query(`SELECT titulo FROM cursos WHERE id = $1`, [cursoId]);
    return fila?.titulo ?? null;
  }
}

function conPersona<T extends { sabUsuarioId: number }>(filas: T[], personas: PersonaSab[]) {
  const porId = new Map(personas.map((p) => [p.idUsuario, p]));
  return filas.map(({ sabUsuarioId, ...fila }) => {
    const p = porId.get(sabUsuarioId)!;
    return { ...fila, numero: String(p.noEmpleado), nombre: nombreCompleto(p), sucursal: p.sucursal, area: p.departamento, puesto: p.puesto };
  });
}
