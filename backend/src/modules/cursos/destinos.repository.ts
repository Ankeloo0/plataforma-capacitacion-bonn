import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { type EntityManager, In, IsNull, Not, type Repository } from 'typeorm';
import type { Rol } from '../../common/constants/roles.js';
import type { Alcance } from '../../common/interfaces/usuario-sesion.interface.js';
import { DESTINO_COINCIDE } from '../asignaciones/destino-coincide.js';
import { CursoDestino, type TipoDestino } from './entities/curso-destino.entity.js';

interface Ref {
  id: string;
  nombre: string;
}

// Un destino con los nombres de lo que eligio quien lo creo y a cuantos empleados activos llega
export interface DestinoDetalle {
  id: string;
  cursoId: string;
  tipo: TipoDestino;
  empresa: Ref | null;
  marca: Ref | null;
  sucursal: (Ref & { empresa: string }) | null;
  empleado: { id: string; nombre: string; numeroEmpleado: string; sucursalId: string } | null;
  area: Ref | null;
  puesto: (Ref & { area: string }) | null;
  diasParaCompletar: number | null;
  empleados: number;
  creadoEn: Date;
  creadoPor: string;
  creadoPorRol: Rol;
}

// Un empleado al que el curso le llega por mas de un destino
export interface EmpleadoRepetido {
  id: string;
  nombre: string;
  numeroEmpleado: string;
  sucursal: string;
  destinoIds: string[];
}

@Injectable()
export class DestinosRepository {
  constructor(@InjectRepository(CursoDestino) private readonly repo: Repository<CursoDestino>) {}

  // Los empleados se cuentan aunque el curso siga en borrador: asi se ve a cuantos llegara al publicarlo.
  // El administrador solo cuenta los de sus sucursales.
  async listarPorCurso(cursoId: string, alcance: Alcance): Promise<DestinoDetalle[]> {
    return this.consultar('d.curso_id = $1', [cursoId], alcance);
  }

  async buscarDetalle(id: string, alcance: Alcance): Promise<DestinoDetalle | null> {
    const [destino] = await this.consultar('d.id = $1', [id], alcance);
    return destino ?? null;
  }

  // Empleados activos que reciben el curso por mas de un destino. Se devuelven los primeros del limite
  // y el total; el administrador solo ve los de sus sucursales.
  async repetidos(cursoId: string, alcance: Alcance, limite: number): Promise<{ empleados: EmpleadoRepetido[]; total: number }> {
    const enAlcance = alcance.sinLimite ? '' : 'AND s.id = ANY($3)';
    const filas: (EmpleadoRepetido & { total: number })[] = await this.repo.query(
      `WITH coinciden AS (
         SELECT d.id AS destino_id, d.creado_en, e.id AS empleado_id
         FROM cursos_destinos d
         CROSS JOIN empleados e
         JOIN usuarios u   ON u.id = e.usuario_id  AND u.activo
         JOIN sucursales s ON s.id = u.sucursal_id AND s.activo
         JOIN empresas m   ON m.id = s.empresa_id  AND m.activo
         JOIN puestos p    ON p.id = e.puesto_id
         WHERE d.curso_id = $1 AND ${DESTINO_COINCIDE} ${enAlcance}
       )
       SELECT e.id, u.numero_empleado AS "numeroEmpleado", s.nombre AS sucursal,
              concat_ws(' ', u.nombres, u.apellido_paterno, u.apellido_materno) AS nombre,
              array_agg(c.destino_id ORDER BY c.creado_en) AS "destinoIds",
              count(*) OVER ()::int AS total
       FROM coinciden c
       JOIN empleados e  ON e.id = c.empleado_id
       JOIN usuarios u   ON u.id = e.usuario_id
       JOIN sucursales s ON s.id = u.sucursal_id
       GROUP BY e.id, u.numero_empleado, s.nombre, u.nombres, u.apellido_paterno, u.apellido_materno
       HAVING count(*) > 1
       ORDER BY u.apellido_paterno, u.apellido_materno, u.nombres, e.id
       LIMIT $2`,
      alcance.sinLimite ? [cursoId, limite] : [cursoId, limite, alcance.sucursalIds],
    );
    const empleados = filas.map((f) => ({
      id: f.id,
      nombre: f.nombre,
      numeroEmpleado: f.numeroEmpleado,
      sucursal: f.sucursal,
      destinoIds: f.destinoIds,
    }));
    return { empleados, total: filas[0]?.total ?? 0 };
  }

  crear(datos: Partial<CursoDestino>, manager: EntityManager): Promise<CursoDestino> {
    return manager.save(manager.create(CursoDestino, datos));
  }

  async eliminar(id: string, manager: EntityManager): Promise<void> {
    await manager.delete(CursoDestino, { id });
  }

  async cambiarDias(ids: string[], dias: number, manager: EntityManager): Promise<void> {
    await manager.update(CursoDestino, { id: In(ids) }, { diasParaCompletar: dias });
  }

  // Un curso usa fecha fija o dias por destino, nunca las dos
  async hayConDias(cursoId: string): Promise<boolean> {
    return this.repo.existsBy({ cursoId, diasParaCompletar: Not(IsNull()) });
  }

  //null si no existe; la tabla viene del codigo, nunca del cliente
  async activoDe(tabla: 'empresas' | 'marcas' | 'sucursales', id: string): Promise<boolean | null> {
    const [fila]: { activo: boolean }[] = await this.repo.query(`SELECT activo FROM ${tabla} WHERE id = $1`, [id]);
    return fila ? fila.activo : null;
  }

  async empleado(id: string): Promise<{ activo: boolean; sucursalId: string } | null> {
    const [fila]: { activo: boolean; sucursalId: string }[] = await this.repo.query(
      `SELECT u.activo, u.sucursal_id AS "sucursalId" FROM empleados e JOIN usuarios u ON u.id = e.usuario_id WHERE e.id = $1`,
      [id],
    );
    return fila ?? null;
  }

  private async consultar(donde: string, params: unknown[], alcance: Alcance): Promise<DestinoDetalle[]> {
    const enAlcance = alcance.sinLimite ? '' : `AND s.id = ANY($${params.length + 1})`;
    const filas: Record<string, unknown>[] = await this.repo.query(
      `SELECT d.id, d.curso_id, d.tipo, d.dias_para_completar, d.creado_en, d.creado_por, cr.rol AS creado_por_rol,
              concat_ws(' ', cr.nombres, cr.apellido_paterno, cr.apellido_materno) AS creado_por_nombre,
              de.id AS empresa_id, de.nombre AS empresa_nombre,
              dm.id AS marca_id, dm.nombre AS marca_nombre,
              ds.id AS sucursal_id, ds.nombre AS sucursal_nombre, dse.nombre AS sucursal_empresa,
              dem.id AS empleado_id, deu.numero_empleado AS empleado_numero, deu.sucursal_id AS empleado_sucursal_id,
              concat_ws(' ', deu.nombres, deu.apellido_paterno, deu.apellido_materno) AS empleado_nombre,
              da.id AS area_id, da.nombre AS area_nombre,
              dp.id AS puesto_id, dp.nombre AS puesto_nombre, dpa.nombre AS puesto_area,
              (SELECT count(*)::int FROM empleados e
               JOIN usuarios u   ON u.id = e.usuario_id  AND u.activo
               JOIN sucursales s ON s.id = u.sucursal_id AND s.activo
               JOIN empresas m   ON m.id = s.empresa_id  AND m.activo
               JOIN puestos p    ON p.id = e.puesto_id
               WHERE ${DESTINO_COINCIDE} ${enAlcance}) AS empleados
       FROM cursos_destinos d
       JOIN usuarios cr ON cr.id = d.creado_por
       LEFT JOIN empresas de    ON de.id = d.empresa_id
       LEFT JOIN marcas dm      ON dm.id = d.marca_id
       LEFT JOIN sucursales ds  ON ds.id = d.sucursal_id
       LEFT JOIN empresas dse   ON dse.id = ds.empresa_id
       LEFT JOIN empleados dem  ON dem.id = d.empleado_id
       LEFT JOIN usuarios deu   ON deu.id = dem.usuario_id
       LEFT JOIN areas da       ON da.id = d.area_id
       LEFT JOIN puestos dp     ON dp.id = d.puesto_id
       LEFT JOIN areas dpa      ON dpa.id = dp.area_id
       WHERE ${donde}
       ORDER BY d.creado_en, d.id`,
      alcance.sinLimite ? params : [...params, alcance.sucursalIds],
    );
    return filas.map(aDetalle);
  }
}

function aDetalle(f: Record<string, unknown>): DestinoDetalle {
  const ref = (id: unknown, nombre: unknown): Ref | null => (id ? { id: id as string, nombre: nombre as string } : null);
  return {
    id: f.id as string,
    cursoId: f.curso_id as string,
    tipo: f.tipo as TipoDestino,
    empresa: ref(f.empresa_id, f.empresa_nombre),
    marca: ref(f.marca_id, f.marca_nombre),
    sucursal: f.sucursal_id
      ? { id: f.sucursal_id as string, nombre: f.sucursal_nombre as string, empresa: f.sucursal_empresa as string }
      : null,
    empleado: f.empleado_id
      ? {
          id: f.empleado_id as string,
          nombre: f.empleado_nombre as string,
          numeroEmpleado: f.empleado_numero as string,
          sucursalId: f.empleado_sucursal_id as string,
        }
      : null,
    area: ref(f.area_id, f.area_nombre),
    puesto: f.puesto_id ? { id: f.puesto_id as string, nombre: f.puesto_nombre as string, area: f.puesto_area as string } : null,
    diasParaCompletar: f.dias_para_completar as number | null,
    empleados: f.empleados as number,
    creadoEn: f.creado_en as Date,
    creadoPor: f.creado_por_nombre as string,
    creadoPorRol: f.creado_por_rol as Rol,
  };
}
