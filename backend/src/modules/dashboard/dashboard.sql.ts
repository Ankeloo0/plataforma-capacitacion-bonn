import { ASIGNADOS } from '../asignaciones/personas.sql.js';
import type { DashboardFiltrosDto, Periodo } from './dto/dashboard.dto.js';

//sql comun de las consultas del dashboard. $1 son las personas de SAB, ya filtradas por alcance, sucursal, area y
//puesto (personas.sql.ts); $2, la zona horaria. Las de asignaciones reciben solo personas activas

//el unico filtro que no es de la persona
export function delCurso(f: DashboardFiltrosDto, columna: string, params: unknown[]): string {
  if (!f.cursoId) return 'true';
  params.push(f.cursoId);
  return `${columna} = $${params.length}`;
}

//inicio y fin de un periodo de dias, en la zona de la plataforma
export function rango(columna: string, periodo: Periodo, params: unknown[]): string {
  params.push(periodo.desde, periodo.hasta);
  const tz = '$2';
  return `${columna} >= ($${params.length - 1}::date)::timestamp AT TIME ZONE ${tz}
          AND ${columna} < ($${params.length}::date + 1)::timestamp AT TIME ZONE ${tz}`;
}

//el curso de una evaluacion: la final lo tiene directo; la de un tema, por su tema
export const CURSO_DE_EVALUACION = 'coalesce(ev.curso_id, te.curso_id)';

//una fila por persona y curso asignado (a hoy), con su estado.
//MATERIALIZED: sin esto PostgreSQL repite las subconsultas cada vez que se usa una columna.
//iniciada: algun material visible completado o algun intento
export function asignaciones(f: DashboardFiltrosDto, params: unknown[]): string {
  return `${ASIGNADOS},
    hoy AS (SELECT (now() AT TIME ZONE $2)::date AS dia),
    asig AS MATERIALIZED (
      SELECT v.sab_usuario_id, v.usuario_id, v.orden, v.curso_id, v.fecha_limite, c.es_obligatorio,
             EXISTS (SELECT 1 FROM certificados ce WHERE ce.empleado_id = v.usuario_id AND ce.curso_id = v.curso_id) AS completada,
             coalesce(v.fecha_limite < hoy.dia, false) AS fuera_de_plazo,
             (EXISTS (SELECT 1 FROM progreso_materiales pm
                      JOIN materiales m ON m.id = pm.material_id AND m.activo
                      JOIN temas t ON t.id = m.tema_id AND t.activo
                      WHERE t.curso_id = v.curso_id AND pm.empleado_id = v.usuario_id AND pm.completado_en IS NOT NULL)
              OR EXISTS (SELECT 1 FROM intentos i
                         JOIN evaluaciones ev ON ev.id = i.evaluacion_id
                         LEFT JOIN temas te ON te.id = ev.tema_id
                         WHERE i.empleado_id = v.usuario_id AND ${CURSO_DE_EVALUACION} = v.curso_id)) AS iniciada
      FROM asignados v
      JOIN cursos c ON c.id = v.curso_id
      CROSS JOIN hoy
      WHERE ${delCurso(f, 'v.curso_id', params)}
    )`;
}

//por la sucursal actual de la persona: las tablas no guardan la de entonces
export const CERTIFICADOS = `FROM certificados ce
  JOIN personas p ON p.usuario_id = ce.empleado_id`;

export const INTENTOS = `FROM intentos i
  JOIN evaluaciones ev ON ev.id = i.evaluacion_id
  LEFT JOIN temas te ON te.id = ev.tema_id
  JOIN personas p ON p.usuario_id = i.empleado_id`;

//la evaluacion cuenta si tiene preguntas activas y no menos de las que pide por intento (como en el avance del empleado)
const PRESENTABLE = `(SELECT count(*) FROM preguntas pr WHERE pr.evaluacion_id = ev.id AND pr.activo)
                     >= greatest(1, coalesce(ev.preguntas_por_intento, 1))`;

//avance de cada asignacion como lo ve el empleado: materiales completados y evaluaciones aprobadas
//sobre lo visible, y 100 con certificado. va despues de asignaciones()
export const AVANCE = `presentables AS MATERIALIZED (
    SELECT ev.id, coalesce(ev.curso_id, t.curso_id) AS curso_id
    FROM evaluaciones ev LEFT JOIN temas t ON t.id = ev.tema_id
    WHERE (ev.curso_id IS NOT NULL OR t.activo) AND ${PRESENTABLE}
  ),
  materiales_curso AS (
    SELECT t.curso_id, count(*) AS total FROM materiales m JOIN temas t ON t.id = m.tema_id
    WHERE t.activo AND m.activo GROUP BY t.curso_id
  ),
  evaluaciones_curso AS (SELECT curso_id, count(*) AS total FROM presentables GROUP BY curso_id),
  hechos AS (
    SELECT pm.empleado_id, t.curso_id, count(*) AS total
    FROM progreso_materiales pm
    JOIN materiales m ON m.id = pm.material_id AND m.activo JOIN temas t ON t.id = m.tema_id AND t.activo
    WHERE pm.completado_en IS NOT NULL
    GROUP BY pm.empleado_id, t.curso_id
  ),
  aprobadas AS (
    SELECT i.empleado_id, pr.curso_id, count(DISTINCT pr.id) AS total
    FROM intentos i JOIN presentables pr ON pr.id = i.evaluacion_id
    WHERE i.aprobado
    GROUP BY i.empleado_id, pr.curso_id
  ),
  conteo AS MATERIALIZED (
    SELECT a.sab_usuario_id, a.orden, a.curso_id, a.completada,
           coalesce(mc.total, 0) AS materiales, coalesce(h.total, 0) AS hechos,
           coalesce(ec.total, 0) AS evaluaciones, coalesce(ap.total, 0) AS aprobadas
    FROM asig a
    LEFT JOIN materiales_curso mc ON mc.curso_id = a.curso_id
    LEFT JOIN evaluaciones_curso ec ON ec.curso_id = a.curso_id
    LEFT JOIN hechos h ON h.empleado_id = a.usuario_id AND h.curso_id = a.curso_id
    LEFT JOIN aprobadas ap ON ap.empleado_id = a.usuario_id AND ap.curso_id = a.curso_id
  ),
  avance AS (
    SELECT sab_usuario_id, orden, curso_id,
           CASE WHEN completada THEN 100
                WHEN materiales + evaluaciones = 0 THEN 0
                ELSE floor((hechos + aprobadas) * 100.0 / (materiales + evaluaciones)) END AS avance
    FROM conteo
  )`;
