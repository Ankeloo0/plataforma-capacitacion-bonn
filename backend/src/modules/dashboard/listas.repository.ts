import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import type { DataSource } from 'typeorm';
import { PERSONAS, personasComoJson } from '../asignaciones/personas.sql.js';
import { nombreCompleto, type PersonaSab } from '../sab/sab.repository.js';
import type { DashboardFiltrosDto, Periodo } from './dto/dashboard.dto.js';
import { asignaciones, AVANCE, CURSO_DE_EVALUACION, delCurso, INTENTOS, rango } from './dashboard.sql.js';

//los minimos para no senalar con pocos casos
const MINIMO_ASIGNACIONES = 5;
const MINIMO_INTENTOS = 5;
//en proceso y sin actividad en estos dias cuenta como abandono
const DIAS_SIN_ACTIVIDAD = 30;

//la pagina que se pide y, en la respuesta, cuantas filas hay en total
export interface Pagina {
  limit: number;
  offset: number;
}

export interface Paginada<T> {
  filas: T[];
  total: number;
}

type ConTotal<T> = T & { totalFilas: number };

const TOTAL = `count(*) OVER ()::int AS "totalFilas"`;

interface DatosDeLista {
  sabUsuarioId: number;
  nombre: string;
  puesto: string | null;
  sucursal: string;
}

export interface CursoPorVencer {
  id: string;
  titulo: string;
  venceEl: string;
  empleados: number;
}

export interface EmpleadoRezagado extends DatosDeLista {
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

export interface EmpleadoAvance extends DatosDeLista {
  avance: number;
  cursos: number;
}

//listas para actuar, por paginas, con los filtros comunes del dashboard
@Injectable()
export class ListasRepository {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  //asignaciones sin completar que vencen entre hoy y hoy + dias
  async porVencer(personas: PersonaSab[], f: DashboardFiltrosDto, zonaHoraria: string, dias: number, pagina: Pagina): Promise<Paginada<CursoPorVencer>> {
    const params: unknown[] = [personasComoJson(personas), zonaHoraria];
    const asignadas = asignaciones(f, params);
    params.push(dias, pagina.limit, pagina.offset);
    return separar(
      await this.dataSource.query(
        `WITH ${asignadas}
         SELECT c.id, c.titulo, to_char(min(a.fecha_limite), 'YYYY-MM-DD') AS "venceEl", count(*)::int AS empleados, ${TOTAL}
         FROM asig a JOIN cursos c ON c.id = a.curso_id CROSS JOIN hoy
         WHERE NOT a.completada AND a.fecha_limite BETWEEN hoy.dia AND hoy.dia + $${params.length - 2}::int
         GROUP BY c.id, c.titulo
         ORDER BY min(a.fecha_limite), empleados DESC, c.titulo
         LIMIT $${params.length - 1} OFFSET $${params.length}`,
        params,
      ),
    );
  }

  //obligatorias sin completar, vencidas o sin iniciar; primero quien tiene mas vencidas
  async rezagados(personas: PersonaSab[], f: DashboardFiltrosDto, zonaHoraria: string, pagina: Pagina): Promise<Paginada<EmpleadoRezagado>> {
    const params: unknown[] = [personasComoJson(personas), zonaHoraria];
    const asignadas = asignaciones(f, params);
    params.push(pagina.limit, pagina.offset);
    const filas: ConTotal<Omit<EmpleadoRezagado, 'nombre' | 'puesto' | 'sucursal'>>[] = await this.dataSource.query(
      `WITH ${asignadas},
       por_empleado AS (
         SELECT sab_usuario_id, orden,
                count(*) FILTER (WHERE fuera_de_plazo)::int AS vencidas,
                count(*) FILTER (WHERE NOT fuera_de_plazo AND NOT iniciada)::int AS sin_iniciar
         FROM asig WHERE es_obligatorio AND NOT completada
         GROUP BY sab_usuario_id, orden
       )
       SELECT pe.sab_usuario_id AS "sabUsuarioId", pe.vencidas, pe.sin_iniciar AS "sinIniciar", ${TOTAL}
       FROM por_empleado pe
       WHERE pe.vencidas + pe.sin_iniciar > 0
       ORDER BY pe.vencidas DESC, pe.sin_iniciar DESC, pe.orden
       LIMIT $${params.length - 1} OFFSET $${params.length}`,
      params,
    );
    return conDatos(separar(filas), personas);
  }

  //a hoy; solo cursos con un minimo de asignaciones
  async menorFinalizacion(personas: PersonaSab[], f: DashboardFiltrosDto, zonaHoraria: string, pagina: Pagina): Promise<Paginada<CursoFinalizacion>> {
    const params: unknown[] = [personasComoJson(personas), zonaHoraria];
    const asignadas = asignaciones(f, params);
    params.push(MINIMO_ASIGNACIONES, pagina.limit, pagina.offset);
    return separar(
      await this.dataSource.query(
        `WITH ${asignadas}
         SELECT c.id, c.titulo, count(*) FILTER (WHERE a.completada)::int AS completadas, count(*)::int AS asignadas, ${TOTAL}
         FROM asig a JOIN cursos c ON c.id = a.curso_id
         GROUP BY c.id, c.titulo
         HAVING count(*) >= $${params.length - 2}
         ORDER BY count(*) FILTER (WHERE a.completada)::float / count(*), count(*) DESC, c.titulo
         LIMIT $${params.length - 1} OFFSET $${params.length}`,
        params,
      ),
    );
  }

  //en proceso cuya ultima actividad (consulta de un material o intento) es de hace mas de N dias
  async abandono(personas: PersonaSab[], f: DashboardFiltrosDto, zonaHoraria: string, pagina: Pagina): Promise<Paginada<CursoAbandono>> {
    const params: unknown[] = [personasComoJson(personas), zonaHoraria];
    const asignadas = asignaciones(f, params);
    params.push(DIAS_SIN_ACTIVIDAD, pagina.limit, pagina.offset);
    return separar(
      await this.dataSource.query(
        `WITH ${asignadas},
         en_proceso AS MATERIALIZED (
           SELECT a.curso_id,
                  greatest((SELECT max(pm.ultima_consulta_en) FROM progreso_materiales pm
                            JOIN materiales m ON m.id = pm.material_id JOIN temas t ON t.id = m.tema_id
                            WHERE t.curso_id = a.curso_id AND pm.empleado_id = a.usuario_id),
                           (SELECT max(i.iniciado_en) FROM intentos i
                            JOIN evaluaciones ev ON ev.id = i.evaluacion_id LEFT JOIN temas te ON te.id = ev.tema_id
                            WHERE coalesce(ev.curso_id, te.curso_id) = a.curso_id AND i.empleado_id = a.usuario_id))
                    < now() - make_interval(days => $${params.length - 2}::int) AS abandonada
           FROM asig a WHERE a.iniciada AND NOT a.completada
         )
         SELECT c.id, c.titulo,
                count(*) FILTER (WHERE ep.abandonada)::int AS abandonadas,
                count(*)::int AS "enProceso", ${TOTAL}
         FROM en_proceso ep JOIN cursos c ON c.id = ep.curso_id
         GROUP BY c.id, c.titulo
         HAVING count(*) FILTER (WHERE ep.abandonada) > 0
         ORDER BY count(*) FILTER (WHERE ep.abandonada)::float / count(*) DESC,
                  abandonadas DESC, c.titulo
         LIMIT $${params.length - 1} OFFSET $${params.length}`,
        params,
      ),
    );
  }

  //intentos finalizados en el periodo; solo evaluaciones con un minimo de intentos y alguno reprobado
  async reprobacion(personas: PersonaSab[], f: DashboardFiltrosDto, zonaHoraria: string, periodo: Periodo, pagina: Pagina): Promise<Paginada<EvaluacionReprobacion>> {
    const params: unknown[] = [personasComoJson(personas), zonaHoraria];
    const donde = delCurso(f, CURSO_DE_EVALUACION, params);
    const enPeriodo = rango('i.finalizado_en', periodo, params);
    params.push(MINIMO_INTENTOS, pagina.limit, pagina.offset);
    return separar(
      await this.dataSource.query(
        `WITH ${PERSONAS}
         SELECT ev.id, ev.titulo, c.titulo AS curso, count(*)::int AS intentos,
                count(*) FILTER (WHERE NOT i.aprobado)::int AS reprobados,
                (avg(i.numero) FILTER (WHERE i.aprobado))::float AS "intentosParaAprobar", ${TOTAL}
         ${INTENTOS}
         JOIN cursos c ON c.id = coalesce(ev.curso_id, te.curso_id)
         WHERE i.finalizado_en IS NOT NULL AND ${donde} AND ${enPeriodo}
         GROUP BY ev.id, ev.titulo, c.titulo
         HAVING count(*) >= $${params.length - 2} AND count(*) FILTER (WHERE NOT i.aprobado) > 0
         ORDER BY count(*) FILTER (WHERE NOT i.aprobado)::float / count(*) DESC, count(*) DESC, ev.titulo
         LIMIT $${params.length - 1} OFFSET $${params.length}`,
        params,
      ),
    );
  }

  //consultas acumuladas; cuentan tambien las de materiales ya ocultos
  async consultados(personas: PersonaSab[], f: DashboardFiltrosDto, pagina: Pagina): Promise<Paginada<MaterialConsultado>> {
    const params: unknown[] = [personasComoJson(personas)];
    const donde = delCurso(f, 't.curso_id', params);
    params.push(pagina.limit, pagina.offset);
    return separar(
      await this.dataSource.query(
        `WITH ${PERSONAS}
         SELECT m.id, m.titulo, c.titulo AS curso, sum(pm.total_consultas)::int AS consultas, count(DISTINCT pm.empleado_id)::int AS empleados, ${TOTAL}
         FROM progreso_materiales pm
         JOIN materiales m ON m.id = pm.material_id JOIN temas t ON t.id = m.tema_id JOIN cursos c ON c.id = t.curso_id
         JOIN personas p ON p.usuario_id = pm.empleado_id
         WHERE ${donde}
         GROUP BY m.id, m.titulo, c.titulo
         ORDER BY consultas DESC, empleados DESC, m.titulo
         LIMIT $${params.length - 1} OFFSET $${params.length}`,
        params,
      ),
    );
  }

  //avance de cada asignacion como el del empleado; 100 con certificado
  async mayorAvance(personas: PersonaSab[], f: DashboardFiltrosDto, zonaHoraria: string, pagina: Pagina): Promise<Paginada<EmpleadoAvance>> {
    const params: unknown[] = [personasComoJson(personas), zonaHoraria];
    const asignadas = asignaciones(f, params);
    params.push(pagina.limit, pagina.offset);
    const filas: ConTotal<Omit<EmpleadoAvance, 'nombre' | 'puesto' | 'sucursal'>>[] = await this.dataSource.query(
      `WITH ${asignadas},
       ${AVANCE},
       por_empleado AS (
         SELECT sab_usuario_id, orden, count(*)::int AS cursos, avg(avance)::float AS avance
         FROM avance GROUP BY sab_usuario_id, orden
       )
       SELECT pe.sab_usuario_id AS "sabUsuarioId", round(pe.avance)::int AS avance, pe.cursos, ${TOTAL}
       FROM por_empleado pe
       WHERE pe.avance > 0
       ORDER BY pe.avance DESC, pe.cursos DESC, pe.orden
       LIMIT $${params.length - 1} OFFSET $${params.length}`,
      params,
    );
    return conDatos(separar(filas), personas);
  }
}

function conDatos<T extends { sabUsuarioId: number }>({ filas, total }: Paginada<T>, personas: PersonaSab[]) {
  const porId = new Map(personas.map((p) => [p.idUsuario, p]));
  const conNombre = filas.map((fila) => {
    const persona = porId.get(fila.sabUsuarioId)!;
    return { ...fila, nombre: nombreCompleto(persona), puesto: persona.puesto, sucursal: persona.sucursal };
  });
  return { filas: conNombre, total };
}

//cada fila trae cuantas hay en total; se quita de la fila y queda aparte
function separar<T>(filas: ConTotal<T>[]): Paginada<T> {
  return { filas: filas.map(({ totalFilas: _total, ...fila }) => fila as T), total: filas[0]?.totalFilas ?? 0 };
}
