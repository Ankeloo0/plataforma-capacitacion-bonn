import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import type { DataSource, EntityManager } from 'typeorm';
import type { Alcance } from '../../common/interfaces/usuario-sesion.interface.js';
import { condicionSucursales, type FiltroSucursales } from '../../common/utils/filtro-sucursales.js';
import { patronBusqueda } from '../../common/utils/busqueda.js';

export interface ReferenciaCertificado {
  id: string;
  folio: string;
}

export interface Certificado extends ReferenciaCertificado {
  cursoId: string;
  empleadoId: string;
  emitidoEn: Date;
  nombreEmpleado: string;
  nombreEmpresa: string;
  nombreSucursal: string;
  nombreMarca: string;
  tituloCurso: string;
  duracionHoras: number;
  calificacionFinal: number;
  logoArchivoId: string | null;
  firmanteNombre: string | null;
  firmanteCargo: string | null;
  firmaArchivoId: string | null;
}

const COLUMNAS = `c.id, c.folio, c.curso_id AS "cursoId", c.empleado_id AS "empleadoId", c.emitido_en AS "emitidoEn",
       c.nombre_empleado AS "nombreEmpleado", c.nombre_empresa AS "nombreEmpresa", c.nombre_sucursal AS "nombreSucursal",
       c.nombre_marca AS "nombreMarca", c.titulo_curso AS "tituloCurso", c.duracion_horas::float AS "duracionHoras",
       c.calificacion_final::float AS "calificacionFinal", c.logo_archivo_id AS "logoArchivoId",
       c.firmante_nombre AS "firmanteNombre", c.firmante_cargo AS "firmanteCargo", c.firma_archivo_id AS "firmaArchivoId"`;

@Injectable()
export class CertificadosRepository {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  //copia los datos de hoy y devuelve el folio. Si ya tenia uno de ese curso no hace nada y devuelve null.
  //greatest: pasando de 999999 el consecutivo crece; lpad solo lo recortaria y repetiria folios
  async emitir(empleadoId: string, cursoId: string, calificacion: number, zonaHoraria: string, manager: EntityManager): Promise<string | null> {
    const filas: { folio: string }[] = await manager.query(
      `WITH consecutivo AS (SELECT nextval('seq_folio_certificado')::text AS valor)
       INSERT INTO certificados (folio, empleado_id, curso_id, nombre_empleado, nombre_empresa, nombre_sucursal, nombre_marca,
                                 titulo_curso, duracion_horas, calificacion_final, logo_archivo_id, firmante_nombre, firmante_cargo, firma_archivo_id)
       SELECT em.prefijo_folio || '-' || to_char(now() AT TIME ZONE $4, 'YYYY') || '-' || lpad(n.valor, greatest(6, length(n.valor)), '0'),
              e.id, c.id,
              concat_ws(' ', u.nombres, u.apellido_paterno, u.apellido_materno),
              em.nombre, s.nombre, m.nombre, c.titulo, c.duracion_horas, $3::numeric,
              em.logo_archivo_id, em.firmante_nombre, em.firmante_cargo, em.firma_archivo_id
       FROM empleados e
       JOIN usuarios u ON u.id = e.usuario_id
       JOIN sucursales s ON s.id = u.sucursal_id
       JOIN empresas em ON em.id = s.empresa_id
       JOIN marcas m ON m.id = s.marca_id
       JOIN cursos c ON c.id = $2
       CROSS JOIN consecutivo n
       WHERE e.id = $1
       ON CONFLICT (empleado_id, curso_id) DO NOTHING
       RETURNING folio`,
      [empleadoId, cursoId, calificacion, zonaHoraria],
    );
    return filas[0]?.folio ?? null;
  }

  async deCurso(empleadoId: string, cursoId: string): Promise<ReferenciaCertificado | null> {
    const [fila]: ReferenciaCertificado[] = await this.dataSource.query(
      `SELECT id, folio FROM certificados WHERE empleado_id = $1 AND curso_id = $2`,
      [empleadoId, cursoId],
    );
    return fila ?? null;
  }

  //por usuario y no por empleado: conserva los de un curso que ya no recibe
  deUsuario(usuarioId: string): Promise<Certificado[]> {
    return this.dataSource.query(
      `SELECT ${COLUMNAS} FROM certificados c JOIN empleados e ON e.id = c.empleado_id
       WHERE e.usuario_id = $1 ORDER BY c.emitido_en DESC, c.id`,
      [usuarioId],
    );
  }

  //el alcance es por la sucursal actual del empleado: quien lo recibe en un traslado ve su historial
  async listar(
    filtros: FiltroSucursales & { search?: string; empleadoId?: string; offset: number; limit: number },
    alcance: Alcance,
  ): Promise<{ certificados: Certificado[]; total: number }> {
    const params: unknown[] = [];
    const condiciones: string[] = [condicionSucursales('u.sucursal_id', filtros, alcance, params)];
    if (filtros.search) {
      params.push(patronBusqueda(filtros.search));
      condiciones.push(`(c.folio ILIKE $${params.length} OR c.nombre_empleado ILIKE $${params.length} OR c.titulo_curso ILIKE $${params.length})`);
    }
    if (filtros.empleadoId) {
      params.push(filtros.empleadoId);
      condiciones.push(`c.empleado_id = $${params.length}`);
    }
    const desde = `FROM certificados c JOIN empleados e ON e.id = c.empleado_id JOIN usuarios u ON u.id = e.usuario_id
       ${condiciones.length ? `WHERE ${condiciones.join(' AND ')}` : ''}`;
    const [{ total }]: { total: number }[] = await this.dataSource.query(`SELECT count(*)::int AS total ${desde}`, params);
    const certificados: Certificado[] = await this.dataSource.query(
      `SELECT ${COLUMNAS} ${desde} ORDER BY c.emitido_en DESC, c.id OFFSET $${params.length + 1} LIMIT $${params.length + 2}`,
      [...params, filtros.offset, filtros.limit],
    );
    return { certificados, total };
  }

  async buscarConDueno(id: string): Promise<(Certificado & { usuarioId: string; sucursalId: string | null }) | null> {
    const [fila]: (Certificado & { usuarioId: string; sucursalId: string | null })[] = await this.dataSource.query(
      `SELECT ${COLUMNAS}, u.id AS "usuarioId", u.sucursal_id AS "sucursalId"
       FROM certificados c JOIN empleados e ON e.id = c.empleado_id JOIN usuarios u ON u.id = e.usuario_id
       WHERE c.id = $1`,
      [id],
    );
    return fila ?? null;
  }
}
