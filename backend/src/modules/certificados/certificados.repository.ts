import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import type { DataSource, EntityManager } from 'typeorm';
import { patronBusqueda } from '../../common/utils/busqueda.js';
import { prefijoProvisional } from '../empresas/prefijo.js';
import { nombreCompleto, type PersonaSab } from '../sab/sab.repository.js';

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

export interface CertificadoConDueno extends Certificado {
  sabUsuarioId: number;
}

interface DatosEmision {
  empleadoId: string;
  //el mismo empleado, en SAB
  persona: PersonaSab;
  cursoId: string;
  calificacion: number;
  zonaHoraria: string;
}

const COLUMNAS = `c.id, c.folio, c.curso_id AS "cursoId", c.empleado_id AS "empleadoId", c.emitido_en AS "emitidoEn",
       c.nombre_empleado AS "nombreEmpleado", c.nombre_empresa AS "nombreEmpresa", c.nombre_sucursal AS "nombreSucursal",
       c.nombre_marca AS "nombreMarca", c.titulo_curso AS "tituloCurso", c.duracion_horas::float AS "duracionHoras",
       c.calificacion_final::float AS "calificacionFinal", c.logo_archivo_id AS "logoArchivoId",
       c.firmante_nombre AS "firmanteNombre", c.firmante_cargo AS "firmanteCargo", c.firma_archivo_id AS "firmaArchivoId"`;

@Injectable()
export class CertificadosRepository {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  async sabUsuarioIdDe(usuarioId: string, manager: EntityManager): Promise<number> {
    const [fila]: { id: number }[] = await manager.query(`SELECT sab_usuario_id AS id FROM usuarios WHERE id = $1`, [usuarioId]);
    return fila.id;
  }

  //copia los datos de hoy y devuelve el folio. Si ya tenia uno de ese curso no hace nada y devuelve null.
  //greatest: pasando de 999999 el consecutivo crece; lpad solo lo recortaria y repetiria folios
  async emitir({ empleadoId, persona, cursoId, calificacion, zonaHoraria }: DatosEmision, manager: EntityManager): Promise<string | null> {
    const filas: { folio: string }[] = await manager.query(
      `WITH consecutivo AS (SELECT nextval('seq_folio_certificado')::text AS valor)
       INSERT INTO certificados (folio, empleado_id, curso_id, nombre_empleado, nombre_empresa, nombre_sucursal, nombre_marca,
                                 titulo_curso, duracion_horas, calificacion_final, logo_archivo_id, firmante_nombre, firmante_cargo, firma_archivo_id)
       SELECT coalesce(em.prefijo_folio, $6) || '-' || to_char(now() AT TIME ZONE $4, 'YYYY') || '-' || lpad(n.valor, greatest(6, length(n.valor)), '0'),
              $1, c.id, $7, $8, $9, $10, c.titulo, c.duracion_horas, $3::numeric,
              em.logo_archivo_id, em.firmante_nombre, em.firmante_cargo, em.firma_archivo_id
       FROM cursos c
       CROSS JOIN consecutivo n
       LEFT JOIN empresas em ON em.sab_empresa_id = $5
       WHERE c.id = $2
       ON CONFLICT (empleado_id, curso_id) DO NOTHING
       RETURNING folio`,
      [
        empleadoId,
        cursoId,
        calificacion,
        zonaHoraria,
        persona.idEmpresa,
        prefijoProvisional(persona.idEmpresa),
        nombreCompleto(persona),
        persona.empresa,
        persona.sucursal,
        persona.marca,
      ],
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

  //tambien los de un curso que ya no recibe
  deUsuario(usuarioId: string): Promise<Certificado[]> {
    return this.dataSource.query(`SELECT ${COLUMNAS} FROM certificados c WHERE c.empleado_id = $1 ORDER BY c.emitido_en DESC, c.id`, [usuarioId]);
  }

  async listar(
    sabUsuarioIds: number[],
    { search, offset, limit }: { search?: string; offset: number; limit: number },
  ): Promise<{ certificados: Certificado[]; total: number }> {
    const params: unknown[] = [sabUsuarioIds];
    let desde = `FROM certificados c JOIN usuarios u ON u.id = c.empleado_id WHERE u.sab_usuario_id = ANY($1::int[])`;
    if (search) {
      params.push(patronBusqueda(search));
      desde += ` AND (c.folio ILIKE $2 OR c.nombre_empleado ILIKE $2 OR c.titulo_curso ILIKE $2)`;
    }
    const [{ total }]: { total: number }[] = await this.dataSource.query(`SELECT count(*)::int AS total ${desde}`, params);
    const certificados: Certificado[] = await this.dataSource.query(
      `SELECT ${COLUMNAS} ${desde} ORDER BY c.emitido_en DESC, c.id OFFSET $${params.length + 1} LIMIT $${params.length + 2}`,
      [...params, offset, limit],
    );
    return { certificados, total };
  }

  async buscarConDueno(id: string): Promise<CertificadoConDueno | null> {
    const [fila]: CertificadoConDueno[] = await this.dataSource.query(
      `SELECT ${COLUMNAS}, u.sab_usuario_id AS "sabUsuarioId"
       FROM certificados c JOIN usuarios u ON u.id = c.empleado_id
       WHERE c.id = $1`,
      [id],
    );
    return fila ?? null;
  }
}
