import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import type { DataSource } from 'typeorm';
import type { ResumenEmpleadoDto } from './dto/resumen-empleado.dto.js';

// Lo que entra en el avance de un curso: solo temas, materiales y evaluaciones visibles
export interface ConteoAvance {
  materiales: number;
  completados: number;
  //las que se pueden presentar: la final y las de temas visibles, con alguna pregunta activa
  evaluaciones: number;
  aprobadas: number;
  //temas visibles con todos sus materiales visibles completados
  temasCompletados: number;
}

//tiene preguntas activas, y no menos de las que pide por intento
const SE_PUEDE_PRESENTAR = `(SELECT count(*) FROM preguntas p WHERE p.evaluacion_id = e.id AND p.activo)
                            >= greatest(1, coalesce(e.preguntas_por_intento, 1))`;

const APROBADA = `EXISTS (SELECT 1 FROM intentos i WHERE i.evaluacion_id = e.id AND i.empleado_id = $1 AND i.aprobado)`;

export interface EvaluacionDelEmpleado {
  id: string;
  //null = la evaluacion final
  temaId: string | null;
  titulo: string;
  tiempoLimiteMinutos: number | null;
  maxIntentos: number | null;
  //cuantas preguntas lleva cada intento
  preguntas: number;
  usados: number;
  adicionales: number;
  aprobada: boolean;
  //el abierto y con tiempo; uno vencido ya no se puede continuar
  intentoAbiertoId: string | null;
  ultimaCalificacion: number | null;
}

@Injectable()
export class AprendizajeRepository {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  async empleadoDe(usuarioId: string): Promise<string | null> {
    const [fila]: { id: string }[] = await this.dataSource.query(`SELECT id FROM empleados WHERE usuario_id = $1`, [usuarioId]);
    return fila?.id ?? null;
  }

  //el avance de cada curso en una sola consulta
  async conteos(empleadoId: string, cursoIds: string[]): Promise<Map<string, ConteoAvance>> {
    if (cursoIds.length === 0) return new Map();
    const filas: (ConteoAvance & { id: string })[] = await this.dataSource.query(
      `SELECT c.id,
              (SELECT count(*)::int FROM materiales m JOIN temas t ON t.id = m.tema_id
               WHERE t.curso_id = c.id AND t.activo AND m.activo) AS materiales,
              (SELECT count(*)::int FROM progreso_materiales pm
               JOIN materiales m ON m.id = pm.material_id AND m.activo
               JOIN temas t ON t.id = m.tema_id AND t.activo
               WHERE t.curso_id = c.id AND pm.empleado_id = $1 AND pm.completado_en IS NOT NULL) AS completados,
              (SELECT count(*)::int FROM evaluaciones e LEFT JOIN temas t ON t.id = e.tema_id
               WHERE (e.curso_id = c.id OR (t.curso_id = c.id AND t.activo))
                 AND ${SE_PUEDE_PRESENTAR}) AS evaluaciones,
              (SELECT count(*)::int FROM evaluaciones e LEFT JOIN temas t ON t.id = e.tema_id
               WHERE (e.curso_id = c.id OR (t.curso_id = c.id AND t.activo))
                 AND ${SE_PUEDE_PRESENTAR} AND ${APROBADA}) AS aprobadas,
              (SELECT count(*)::int FROM temas t
               WHERE t.curso_id = c.id AND t.activo
                 AND NOT EXISTS (SELECT 1 FROM materiales m
                                 WHERE m.tema_id = t.id AND m.activo
                                   AND NOT EXISTS (SELECT 1 FROM progreso_materiales pm
                                                   WHERE pm.material_id = m.id AND pm.empleado_id = $1
                                                     AND pm.completado_en IS NOT NULL))
                 AND NOT EXISTS (SELECT 1 FROM evaluaciones e
                                 WHERE e.tema_id = t.id AND ${SE_PUEDE_PRESENTAR} AND NOT ${APROBADA})) AS "temasCompletados"
       FROM unnest($2::uuid[]) AS c(id)`,
      [empleadoId, cursoIds],
    );
    return new Map(filas.map(({ id, ...conteo }) => [id, conteo]));
  }

  //la final y las de temas visibles que se pueden presentar, con lo que lleva el empleado en cada una
  async evaluaciones(empleadoId: string, cursoId: string): Promise<EvaluacionDelEmpleado[]> {
    return this.dataSource.query(
      `SELECT e.id, e.tema_id AS "temaId", e.titulo, e.tiempo_limite_minutos AS "tiempoLimiteMinutos", e.max_intentos AS "maxIntentos",
              coalesce(e.preguntas_por_intento,
                       (SELECT count(*)::int FROM preguntas p WHERE p.evaluacion_id = e.id AND p.activo)) AS preguntas,
              (SELECT count(*)::int FROM intentos i WHERE i.evaluacion_id = e.id AND i.empleado_id = $1) AS usados,
              (SELECT coalesce(sum(a.cantidad), 0)::int FROM intentos_adicionales a
               WHERE a.evaluacion_id = e.id AND a.empleado_id = $1) AS adicionales,
              ${APROBADA} AS aprobada,
              (SELECT i.id FROM intentos i
               WHERE i.evaluacion_id = e.id AND i.empleado_id = $1 AND i.finalizado_en IS NULL
                 AND (i.expira_en IS NULL OR i.expira_en > now())) AS "intentoAbiertoId",
              (SELECT i.calificacion::float FROM intentos i
               WHERE i.evaluacion_id = e.id AND i.empleado_id = $1 AND i.finalizado_en IS NOT NULL
               ORDER BY i.numero DESC LIMIT 1) AS "ultimaCalificacion"
       FROM evaluaciones e LEFT JOIN temas t ON t.id = e.tema_id
       WHERE (e.curso_id = $2 OR (t.curso_id = $2 AND t.activo)) AND ${SE_PUEDE_PRESENTAR}`,
      [empleadoId, cursoId],
    );
  }

  //el resumen del empleado en una consulta; los estados siguen los filtros de sus cursos (en proceso = algun material completado)
  async resumen(empleadoId: string, zonaHoraria: string): Promise<ResumenEmpleadoDto> {
    const [fila] = await this.dataSource.query(
      `WITH hoy AS (SELECT (now() AT TIME ZONE $2)::date AS dia),
       mis AS (
         SELECT v.fecha_limite, c.es_obligatorio,
                EXISTS (SELECT 1 FROM certificados ce WHERE ce.empleado_id = v.empleado_id AND ce.curso_id = v.curso_id) AS completado,
                EXISTS (SELECT 1 FROM progreso_materiales pm
                        JOIN materiales m ON m.id = pm.material_id AND m.activo JOIN temas t ON t.id = m.tema_id AND t.activo
                        WHERE t.curso_id = v.curso_id AND pm.empleado_id = v.empleado_id AND pm.completado_en IS NOT NULL) AS con_avance
         FROM v_cursos_asignados v JOIN cursos c ON c.id = v.curso_id
         WHERE v.empleado_id = $1
       ),
       pendiente AS (
         SELECT m.fecha_limite, m.fecha_limite < hoy.dia AS vencido FROM mis m CROSS JOIN hoy
         WHERE m.es_obligatorio AND NOT m.completado AND m.fecha_limite IS NOT NULL
         ORDER BY m.fecha_limite LIMIT 1
       )
       SELECT count(*) FILTER (WHERE m.es_obligatorio)::int AS obligatorios,
              count(*) FILTER (WHERE m.es_obligatorio AND NOT m.completado)::int AS "obligatoriosPendientes",
              count(m.es_obligatorio)::int AS asignados,
              count(*) FILTER (WHERE m.completado)::int AS completados,
              count(*) FILTER (WHERE NOT m.completado AND m.fecha_limite < hoy.dia)::int AS vencidos,
              count(*) FILTER (WHERE NOT m.completado AND coalesce(m.fecha_limite >= hoy.dia, true) AND m.con_avance)::int AS "enProceso",
              count(*) FILTER (WHERE NOT m.completado AND coalesce(m.fecha_limite >= hoy.dia, true) AND NOT m.con_avance)::int AS "sinIniciar",
              count(*) FILTER (WHERE NOT m.completado AND m.fecha_limite >= hoy.dia)::int AS "porVencer",
              (SELECT to_char(fecha_limite, 'YYYY-MM-DD') FROM pendiente) AS "proximaFecha",
              (SELECT vencido FROM pendiente) AS "proximoVencido",
              (SELECT count(*)::int FROM certificados ce WHERE ce.empleado_id = $1) AS certificados,
              (SELECT coalesce(sum(ce.duracion_horas), 0)::float FROM certificados ce WHERE ce.empleado_id = $1) AS horas
       FROM hoy LEFT JOIN mis m ON true
       GROUP BY hoy.dia`,
      [empleadoId, zonaHoraria],
    );
    const { proximaFecha, proximoVencido, ...conteos } = fila;
    return { ...conteos, proximoVencimiento: proximaFecha ? { fecha: proximaFecha, vencido: proximoVencido } : null };
  }

  // Los materiales del curso que el empleado ya completo, incluidos los ocultos
  async completados(empleadoId: string, cursoId: string): Promise<string[]> {
    const filas: { material_id: string }[] = await this.dataSource.query(
      `SELECT pm.material_id FROM progreso_materiales pm
       JOIN materiales m ON m.id = pm.material_id JOIN temas t ON t.id = m.tema_id
       WHERE t.curso_id = $2 AND pm.empleado_id = $1 AND pm.completado_en IS NOT NULL`,
      [empleadoId, cursoId],
    );
    return filas.map((f) => f.material_id);
  }

  //el segundo donde se quedo en cada video del curso que ya reprodujo
  async posiciones(empleadoId: string, cursoId: string): Promise<Map<string, number>> {
    const filas: { material_id: string; posicion_segundos: number }[] = await this.dataSource.query(
      `SELECT pm.material_id, pm.posicion_segundos FROM progreso_materiales pm
       JOIN materiales m ON m.id = pm.material_id JOIN temas t ON t.id = m.tema_id
       WHERE t.curso_id = $2 AND pm.empleado_id = $1 AND pm.posicion_segundos IS NOT NULL`,
      [empleadoId, cursoId],
    );
    return new Map(filas.map((f) => [f.material_id, f.posicion_segundos]));
  }

  async cursoDeMaterial(materialId: string): Promise<string | null> {
    const [fila]: { curso_id: string }[] = await this.dataSource.query(
      `SELECT t.curso_id FROM materiales m JOIN temas t ON t.id = m.tema_id WHERE m.id = $1`,
      [materialId],
    );
    return fila?.curso_id ?? null;
  }

  // la primera vez crea la fila; despues suma una consulta
  async registrarConsulta(empleadoId: string, materialId: string): Promise<void> {
    await this.dataSource.query(
      `INSERT INTO progreso_materiales (empleado_id, material_id, primera_consulta_en, ultima_consulta_en)
       VALUES ($1, $2, now(), now())
       ON CONFLICT (empleado_id, material_id) DO UPDATE
         SET ultima_consulta_en = now(), total_consultas = progreso_materiales.total_consultas + 1`,
      [empleadoId, materialId],
    );
  }

  //marcarlo otra vez no cambia la fecha en que se completo
  async completar(empleadoId: string, materialId: string): Promise<void> {
    await this.dataSource.query(
      `INSERT INTO progreso_materiales (empleado_id, material_id, primera_consulta_en, ultima_consulta_en, completado_en)
       VALUES ($1, $2, now(), now(), now())
       ON CONFLICT (empleado_id, material_id) DO UPDATE
         SET completado_en = coalesce(progreso_materiales.completado_en, now())`,
      [empleadoId, materialId],
    );
  }

  //la fila ya existe porque abrirlo registra una consulta; si no, se crea
  async guardarPosicion(empleadoId: string, materialId: string, segundos: number): Promise<void> {
    await this.dataSource.query(
      `INSERT INTO progreso_materiales (empleado_id, material_id, primera_consulta_en, ultima_consulta_en, posicion_segundos)
       VALUES ($1, $2, now(), now(), $3)
       ON CONFLICT (empleado_id, material_id) DO UPDATE SET posicion_segundos = $3`,
      [empleadoId, materialId, segundos],
    );
  }
}
