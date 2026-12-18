import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import type { DataSource, EntityManager } from 'typeorm';
import type { TipoPregunta } from './entities/pregunta.entity.js';

export interface Intento {
  id: string;
  evaluacionId: string;
  empleadoId: string;
  numero: number;
  finalizado: boolean;
  calificacion: number | null;
  aprobado: boolean | null;
  vencido: boolean;
  //null = sin tiempo limite. Lo calcula el servidor: el reloj del empleado puede estar mal
  segundosRestantes: number | null;
  titulo: string;
  temaId: string | null;
  cursoId: string;
  calificacionMinima: number;
}

export interface PreguntaDelIntento {
  id: string;
  tipo: TipoPregunta;
  enunciado: string;
  opciones: { id: string; texto: string }[];
  marcadas: string[];
}

export interface DatosPresentacion {
  instrucciones: string | null;
  tituloCurso: string;
  calificacionMinima: number;
}

export interface EvaluacionAgotada {
  evaluacionId: string;
  titulo: string;
  //null = la evaluacion final
  tema: string | null;
  cursoId: string;
  curso: string;
  usados: number;
  ultimaCalificacion: number | null;
}

export interface IntentoDelHistorial {
  id: string;
  evaluacion: string;
  //null = la evaluacion final
  tema: string | null;
  curso: string;
  numero: number;
  iniciadoEn: Date;
  //null = sin enviar; tampoco tiene calificacion
  finalizadoEn: Date | null;
  calificacion: number | null;
  aprobado: boolean | null;
}

@Injectable()
export class IntentosRepository {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  async buscar(id: string): Promise<Intento | null> {
    const [fila]: Intento[] = await this.dataSource.query(
      `SELECT i.id, i.evaluacion_id AS "evaluacionId", i.empleado_id AS "empleadoId", i.numero,
              i.finalizado_en IS NOT NULL AS finalizado, i.calificacion::float AS calificacion, i.aprobado,
              coalesce(i.expira_en <= now(), false) AS vencido,
              greatest(0, ceil(extract(epoch FROM i.expira_en - now())))::int AS "segundosRestantes",
              e.titulo, e.tema_id AS "temaId", c.id AS "cursoId", c.calificacion_minima::float AS "calificacionMinima"
       FROM intentos i
       JOIN evaluaciones e ON e.id = i.evaluacion_id
       LEFT JOIN temas t ON t.id = e.tema_id
       JOIN cursos c ON c.id = coalesce(e.curso_id, t.curso_id)
       WHERE i.id = $1`,
      [id],
    );
    return fila ?? null;
  }

  //las preguntas en el orden del intento y las opciones sin decir cual es correcta
  preguntasDe(intentoId: string): Promise<PreguntaDelIntento[]> {
    return this.dataSource.query(
      `SELECT p.id, p.tipo, p.enunciado,
              (SELECT json_agg(json_build_object('id', o.id, 'texto', o.texto)) FROM opciones o WHERE o.pregunta_id = p.id) AS opciones,
              (SELECT coalesce(json_agg(r.opcion_id), '[]'::json) FROM intento_respuestas r WHERE r.intento_pregunta_id = ip.id) AS marcadas
       FROM intento_preguntas ip JOIN preguntas p ON p.id = ip.pregunta_id
       WHERE ip.intento_id = $1
       ORDER BY ip.orden`,
      [intentoId],
    );
  }

  async datosPresentacion(evaluacionId: string): Promise<DatosPresentacion> {
    const [fila]: DatosPresentacion[] = await this.dataSource.query(
      `SELECT e.instrucciones, c.titulo AS "tituloCurso", c.calificacion_minima::float AS "calificacionMinima"
       FROM evaluaciones e LEFT JOIN temas t ON t.id = e.tema_id
       JOIN cursos c ON c.id = coalesce(e.curso_id, t.curso_id)
       WHERE e.id = $1`,
      [evaluacionId],
    );
    return fila;
  }

  //FOR SHARE: espera a que termine un cambio en sus preguntas, sin frenar a otros empleados que inician.
  //null si la evaluacion ya no existe o ya no tiene las preguntas que pide
  async crear(evaluacionId: string, empleadoId: string, sortear: (ids: string[]) => string[], manager: EntityManager): Promise<string | null> {
    const [evaluacion]: { tiempo: number | null; porIntento: number | null }[] = await manager.query(
      `SELECT tiempo_limite_minutos AS tiempo, preguntas_por_intento AS "porIntento" FROM evaluaciones WHERE id = $1 FOR SHARE`,
      [evaluacionId],
    );
    if (!evaluacion) return null;
    const activas: { id: string }[] = await manager.query(`SELECT id FROM preguntas WHERE evaluacion_id = $1 AND activo`, [evaluacionId]);
    if (activas.length === 0 || activas.length < (evaluacion.porIntento ?? 1)) return null;
    const elegidas = sortear(activas.map((p) => p.id)).slice(0, evaluacion.porIntento ?? activas.length);

    const [intento]: { id: string }[] = await manager.query(
      `INSERT INTO intentos (evaluacion_id, empleado_id, numero, expira_en)
       VALUES ($1, $2,
               (SELECT coalesce(max(numero), 0) + 1 FROM intentos WHERE evaluacion_id = $1 AND empleado_id = $2),
               CASE WHEN $3::int IS NULL THEN NULL ELSE now() + make_interval(mins => $3::int) END)
       RETURNING id`,
      [evaluacionId, empleadoId, evaluacion.tiempo],
    );
    await manager.query(
      `INSERT INTO intento_preguntas (intento_id, pregunta_id, orden)
       SELECT $1::uuid, pregunta_id, orden FROM unnest($2::uuid[]) WITH ORDINALITY AS u(pregunta_id, orden)`,
      [intento.id, elegidas],
    );
    return intento.id;
  }

  //el intento queda bloqueado hasta el fin de la transaccion: enviar y responder no se cruzan
  async bloquear(id: string, manager: EntityManager): Promise<{ finalizado: boolean; vencido: boolean }> {
    const [fila]: { finalizado: boolean; vencido: boolean }[] = await manager.query(
      `SELECT finalizado_en IS NOT NULL AS finalizado, coalesce(expira_en <= now(), false) AS vencido FROM intentos WHERE id = $1 FOR UPDATE`,
      [id],
    );
    return fila;
  }

  async preguntaDelIntento(intentoId: string, preguntaId: string, manager: EntityManager): Promise<{ id: string; tipo: TipoPregunta } | null> {
    const [fila]: { id: string; tipo: TipoPregunta }[] = await manager.query(
      `SELECT ip.id, p.tipo FROM intento_preguntas ip JOIN preguntas p ON p.id = ip.pregunta_id
       WHERE ip.intento_id = $1 AND ip.pregunta_id = $2`,
      [intentoId, preguntaId],
    );
    return fila ?? null;
  }

  async cuantasOpcionesSonDe(preguntaId: string, opcionIds: string[], manager: EntityManager): Promise<number> {
    const [fila]: { total: number }[] = await manager.query(
      `SELECT count(*)::int AS total FROM opciones WHERE pregunta_id = $1 AND id = ANY($2::uuid[])`,
      [preguntaId, opcionIds],
    );
    return fila.total;
  }

  //sustituye la respuesta anterior; sin opciones, la pregunta queda sin responder
  async guardarRespuesta(intentoPreguntaId: string, opcionIds: string[], manager: EntityManager): Promise<void> {
    await manager.query(`DELETE FROM intento_respuestas WHERE intento_pregunta_id = $1`, [intentoPreguntaId]);
    await manager.query(
      `INSERT INTO intento_respuestas (intento_pregunta_id, opcion_id) SELECT $1::uuid, unnest($2::uuid[])`,
      [intentoPreguntaId, opcionIds],
    );
    await manager.query(`UPDATE intento_preguntas SET respondida_en = CASE WHEN $2::boolean THEN now() END WHERE id = $1`, [
      intentoPreguntaId,
      opcionIds.length > 0,
    ]);
  }

  paraCalificar(intentoId: string, manager: EntityManager): Promise<{ correctas: string[]; marcadas: string[] }[]> {
    return manager.query(
      `SELECT (SELECT coalesce(json_agg(o.id), '[]'::json) FROM opciones o WHERE o.pregunta_id = ip.pregunta_id AND o.es_correcta) AS correctas,
              (SELECT coalesce(json_agg(r.opcion_id), '[]'::json) FROM intento_respuestas r WHERE r.intento_pregunta_id = ip.id) AS marcadas
       FROM intento_preguntas ip WHERE ip.intento_id = $1`,
      [intentoId],
    );
  }

  //aprueba con la minima del curso, la misma para la final y las de tema
  //cursoFinalId solo si es la evaluacion final
  async guardarResultado(intentoId: string, calificacion: number, manager: EntityManager): Promise<{ aprobado: boolean; empleadoId: string; cursoFinalId: string | null }> {
    const [[fila]]: [[{ aprobado: boolean; empleadoId: string; cursoFinalId: string | null }], number] = await manager.query(
      `UPDATE intentos i
       SET finalizado_en = now(), calificacion = $2::numeric,
           aprobado = $2::numeric >= (SELECT c.calificacion_minima
                                      FROM evaluaciones e LEFT JOIN temas t ON t.id = e.tema_id
                                      JOIN cursos c ON c.id = coalesce(e.curso_id, t.curso_id)
                                      WHERE e.id = i.evaluacion_id)
       WHERE i.id = $1
       RETURNING i.aprobado, i.empleado_id AS "empleadoId",
                 (SELECT e.curso_id FROM evaluaciones e WHERE e.id = i.evaluacion_id) AS "cursoFinalId"`,
      [intentoId, calificacion],
    );
    return fila;
  }

  async vencidos(filtro?: { evaluacionId: string; empleadoId: string }): Promise<string[]> {
    const filas: { id: string }[] = filtro
      ? await this.dataSource.query(
          `SELECT id FROM intentos WHERE finalizado_en IS NULL AND expira_en <= now() AND evaluacion_id = $1 AND empleado_id = $2`,
          [filtro.evaluacionId, filtro.empleadoId],
        )
      : await this.dataSource.query(`SELECT id FROM intentos WHERE finalizado_en IS NULL AND expira_en <= now()`);
    return filas.map((f) => f.id);
  }

  async abiertoDe(evaluacionId: string, empleadoId: string): Promise<string | null> {
    const [fila]: { id: string }[] = await this.dataSource.query(
      `SELECT id FROM intentos WHERE evaluacion_id = $1 AND empleado_id = $2 AND finalizado_en IS NULL`,
      [evaluacionId, empleadoId],
    );
    return fila?.id ?? null;
  }

  async conteo(evaluacionId: string, empleadoId: string): Promise<{ maxIntentos: number | null; usados: number; adicionales: number }> {
    const [fila]: { maxIntentos: number | null; usados: number; adicionales: number }[] = await this.dataSource.query(
      `SELECT e.max_intentos AS "maxIntentos",
              (SELECT count(*)::int FROM intentos i WHERE i.evaluacion_id = e.id AND i.empleado_id = $2) AS usados,
              (SELECT coalesce(sum(a.cantidad), 0)::int FROM intentos_adicionales a
               WHERE a.evaluacion_id = e.id AND a.empleado_id = $2) AS adicionales
       FROM evaluaciones e WHERE e.id = $1`,
      [evaluacionId, empleadoId],
    );
    return fila;
  }

  async empleado(id: string): Promise<{ sucursalId: string; activo: boolean } | null> {
    const [fila]: { sucursalId: string; activo: boolean }[] = await this.dataSource.query(
      `SELECT u.sucursal_id AS "sucursalId", u.activo FROM empleados e JOIN usuarios u ON u.id = e.usuario_id WHERE e.id = $1`,
      [id],
    );
    return fila ?? null;
  }

  //todos, tambien los de cursos que ya no recibe
  async historial(empleadoId: string, filtros: { offset: number; limit: number }): Promise<{ intentos: IntentoDelHistorial[]; total: number }> {
    const [{ total }]: { total: number }[] = await this.dataSource.query(`SELECT count(*)::int AS total FROM intentos WHERE empleado_id = $1`, [empleadoId]);
    const intentos: IntentoDelHistorial[] = await this.dataSource.query(
      `SELECT i.id, e.titulo AS evaluacion, t.titulo AS tema, c.titulo AS curso, i.numero,
              i.iniciado_en AS "iniciadoEn", i.finalizado_en AS "finalizadoEn", i.calificacion::float AS calificacion, i.aprobado
       FROM intentos i
       JOIN evaluaciones e ON e.id = i.evaluacion_id
       LEFT JOIN temas t ON t.id = e.tema_id
       JOIN cursos c ON c.id = coalesce(e.curso_id, t.curso_id)
       WHERE i.empleado_id = $1
       ORDER BY i.iniciado_en DESC, i.id
       OFFSET $2 LIMIT $3`,
      [empleadoId, filtros.offset, filtros.limit],
    );
    return { intentos, total };
  }

  //de los cursos que recibe hoy: sin aprobar, sin intento abierto y sin intentos disponibles
  agotadas(empleadoId: string): Promise<EvaluacionAgotada[]> {
    return this.dataSource.query(
      `SELECT e.id AS "evaluacionId", e.titulo, t.titulo AS tema, c.id AS "cursoId", c.titulo AS curso, i.usados,
              (SELECT u.calificacion::float FROM intentos u
               WHERE u.evaluacion_id = e.id AND u.empleado_id = $1 ORDER BY u.numero DESC LIMIT 1) AS "ultimaCalificacion"
       FROM evaluaciones e
       LEFT JOIN temas t ON t.id = e.tema_id
       JOIN cursos c ON c.id = coalesce(e.curso_id, t.curso_id)
       JOIN (SELECT DISTINCT curso_id FROM v_cursos_asignados WHERE empleado_id = $1) v ON v.curso_id = c.id
       CROSS JOIN LATERAL (
         SELECT count(*)::int AS usados, coalesce(bool_or(n.aprobado), false) AS aprobada, coalesce(bool_or(n.finalizado_en IS NULL), false) AS abierto
         FROM intentos n WHERE n.evaluacion_id = e.id AND n.empleado_id = $1
       ) i
       CROSS JOIN LATERAL (
         SELECT coalesce(sum(a.cantidad), 0)::int AS total FROM intentos_adicionales a WHERE a.evaluacion_id = e.id AND a.empleado_id = $1
       ) ad
       WHERE e.max_intentos IS NOT NULL AND (e.curso_id IS NOT NULL OR t.activo)
         AND NOT i.aprobada AND NOT i.abierto AND i.usados >= e.max_intentos + ad.total
       ORDER BY c.titulo, t.orden NULLS LAST`,
      [empleadoId],
    );
  }

  async otorgar(evaluacionId: string, empleadoId: string, cantidad: number, actorId: string): Promise<void> {
    await this.dataSource.query(
      `INSERT INTO intentos_adicionales (evaluacion_id, empleado_id, cantidad, otorgado_por) VALUES ($1, $2, $3, $4)`,
      [evaluacionId, empleadoId, cantidad, actorId],
    );
  }
}
