import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import type { DataSource } from 'typeorm';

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

@Injectable()
export class AprendizajeRepository {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  async empleadoDe(usuarioId: string): Promise<string | null> {
    const [fila]: { id: string }[] = await this.dataSource.query(`SELECT id FROM empleados WHERE usuario_id = $1`, [usuarioId]);
    return fila?.id ?? null;
  }

  //el avance de cada curso en una sola consulta. Aprobar evaluaciones llega con los intentos: por ahora 0.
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
                 AND EXISTS (SELECT 1 FROM preguntas p WHERE p.evaluacion_id = e.id AND p.activo)) AS evaluaciones,
              0 AS aprobadas,
              (SELECT count(*)::int FROM temas t
               WHERE t.curso_id = c.id AND t.activo
                 AND NOT EXISTS (SELECT 1 FROM materiales m
                                 WHERE m.tema_id = t.id AND m.activo
                                   AND NOT EXISTS (SELECT 1 FROM progreso_materiales pm
                                                   WHERE pm.material_id = m.id AND pm.empleado_id = $1
                                                     AND pm.completado_en IS NOT NULL))) AS "temasCompletados"
       FROM unnest($2::uuid[]) AS c(id)`,
      [empleadoId, cursoIds],
    );
    return new Map(filas.map(({ id, ...conteo }) => [id, conteo]));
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
