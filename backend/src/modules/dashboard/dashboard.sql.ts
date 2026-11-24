import type { Alcance } from '../../common/interfaces/usuario-sesion.interface.js';
import { condicionSucursales } from '../../common/utils/filtro-sucursales.js';
import type { DashboardFiltrosDto, Periodo } from './dto/dashboard.dto.js';

//sql comun de las consultas del dashboard: filtros, periodos y las tablas de partida

export interface Columnas {
  sucursal: string;
  puesto?: string;
  area?: string;
  curso?: string;
}

//condiciones comunes: alcance y selector de la barra superior, area, puesto y curso.
//cada consulta dice en que columnas aplica; las que no da, no se filtran
export function condiciones(f: DashboardFiltrosDto, alcance: Alcance, params: unknown[], columnas: Columnas): string {
  const lista = [condicionSucursales(columnas.sucursal, f, alcance, params)];
  for (const [valor, columna] of [
    [f.areaId, columnas.area],
    [f.puestoId, columnas.puesto],
    [f.cursoId, columnas.curso],
  ] as const) {
    if (!valor || !columna) continue;
    params.push(valor);
    lista.push(`${columna} = $${params.length}`);
  }
  return lista.join(' AND ');
}

//inicio y fin de un periodo de dias, en la zona de la plataforma. $1 debe ser la zona horaria
export function rango(columna: string, periodo: Periodo, params: unknown[]): string {
  params.push(periodo.desde, periodo.hasta);
  const tz = '$1';
  return `${columna} >= ($${params.length - 1}::date)::timestamp AT TIME ZONE ${tz}
          AND ${columna} < ($${params.length}::date + 1)::timestamp AT TIME ZONE ${tz}`;
}

export const NOMBRE = `concat_ws(' ', u.nombres, u.apellido_paterno, u.apellido_materno)`;

//el curso de una evaluacion: la final lo tiene directo; la de un tema, por su tema
const CURSO_DE_EVALUACION = 'coalesce(ev.curso_id, te.curso_id)';

//una fila por empleado y curso asignado (vigente, a hoy), con su estado.
//iniciada: algun material visible completado o algun intento
export function asignaciones(donde: string): string {
  return `hoy AS (SELECT (now() AT TIME ZONE $1)::date AS dia),
    asig AS (
      SELECT v.empleado_id, v.curso_id, v.fecha_limite, v.empresa_id, v.marca_id, v.sucursal_id, p.area_id, e.puesto_id, c.es_obligatorio,
             EXISTS (SELECT 1 FROM certificados ce WHERE ce.empleado_id = v.empleado_id AND ce.curso_id = v.curso_id) AS completada,
             coalesce(v.fecha_limite < hoy.dia, false) AS fuera_de_plazo,
             (EXISTS (SELECT 1 FROM progreso_materiales pm
                      JOIN materiales m ON m.id = pm.material_id AND m.activo
                      JOIN temas t ON t.id = m.tema_id AND t.activo
                      WHERE t.curso_id = v.curso_id AND pm.empleado_id = v.empleado_id AND pm.completado_en IS NOT NULL)
              OR EXISTS (SELECT 1 FROM intentos i
                         JOIN evaluaciones ev ON ev.id = i.evaluacion_id
                         LEFT JOIN temas te ON te.id = ev.tema_id
                         WHERE i.empleado_id = v.empleado_id AND ${CURSO_DE_EVALUACION} = v.curso_id)) AS iniciada
      FROM v_cursos_asignados v
      JOIN cursos c ON c.id = v.curso_id
      JOIN empleados e ON e.id = v.empleado_id
      JOIN puestos p ON p.id = e.puesto_id
      CROSS JOIN hoy
      WHERE ${donde}
    )`;
}

//empleados activos con empresa y sucursal activas
export const EMPLEADOS_ACTIVOS = `FROM empleados e
  JOIN usuarios u ON u.id = e.usuario_id AND u.activo
  JOIN sucursales s ON s.id = u.sucursal_id AND s.activo
  JOIN empresas em ON em.id = s.empresa_id AND em.activo
  JOIN puestos p ON p.id = e.puesto_id`;

//certificados por la sucursal actual del empleado: la tabla no guarda la sucursal de entonces
export const CERTIFICADOS = `FROM certificados ce
  JOIN empleados e ON e.id = ce.empleado_id
  JOIN usuarios u ON u.id = e.usuario_id
  JOIN puestos p ON p.id = e.puesto_id`;

export const INTENTOS = `FROM intentos i
  JOIN evaluaciones ev ON ev.id = i.evaluacion_id
  LEFT JOIN temas te ON te.id = ev.tema_id
  JOIN empleados e ON e.id = i.empleado_id
  JOIN usuarios u ON u.id = e.usuario_id
  JOIN puestos p ON p.id = e.puesto_id`;

export const COLUMNAS_ASIGNACION: Columnas = { sucursal: 'v.sucursal_id', area: 'p.area_id', puesto: 'e.puesto_id', curso: 'v.curso_id' };
export const COLUMNAS_CERTIFICADO: Columnas = { sucursal: 'u.sucursal_id', area: 'p.area_id', puesto: 'e.puesto_id', curso: 'ce.curso_id' };
export const COLUMNAS_INTENTO: Columnas = { sucursal: 'u.sucursal_id', area: 'p.area_id', puesto: 'e.puesto_id', curso: CURSO_DE_EVALUACION };

//la evaluacion cuenta si tiene preguntas activas y no menos de las que pide por intento (como en el avance del empleado)
const PRESENTABLE = `(SELECT count(*) FROM preguntas pr WHERE pr.evaluacion_id = ev.id AND pr.activo)
                     >= greatest(1, coalesce(ev.preguntas_por_intento, 1))`;

//avance de cada asignacion como lo ve el empleado: materiales completados y evaluaciones aprobadas
//sobre lo visible, y 100 con certificado. va despues de asignaciones()
export const AVANCE = `conteo AS (
    SELECT a.empleado_id, a.curso_id, a.completada,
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
  avance AS (
    SELECT empleado_id, curso_id,
           CASE WHEN completada THEN 100
                WHEN materiales + evaluaciones = 0 THEN 0
                ELSE floor((hechos + aprobadas) * 100.0 / (materiales + evaluaciones)) END AS avance
    FROM conteo
  )`;
