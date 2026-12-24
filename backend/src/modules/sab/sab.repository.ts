import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ROLES, type RolConPermisos } from '../../common/constants/roles.js';
import type { Alcance } from '../../common/interfaces/usuario-sesion.interface.js';
import { patronBusqueda } from '../../common/utils/busqueda.js';
import { SabService } from './sab.service.js';

export interface PersonaSab {
  idUsuario: number;
  noEmpleado: number;
  nombres: string;
  apellidoPaterno: string;
  apellidoMaterno: string | null;
  //puede venir vacia en SAB
  fechaIngreso: string | null;
  idPuesto: number | null;
  puesto: string | null;
  idDepartamento: number | null;
  departamento: string | null;
  idSucursal: number;
  sucursal: string;
  idMarca: number;
  marca: string;
  idEmpresa: number;
  empresa: string;
  activo: boolean;
  //ya llego su fechaBloqueo: no entra aunque siga activo
  bloqueadoEnSab: boolean;
  //tb_user.superusuario = 1; puede haber varios
  esSuperusuario: boolean;
}

export interface AccesoCapacitacion {
  roles: RolConPermisos[];
  //vacia = ninguna, aunque en SAB signifique todas
  idsSucursales: number[];
}

export interface ElementoSab {
  id: number;
  nombre: string;
  activo: boolean;
}

export interface SucursalSab extends ElementoSab {
  idEmpresa: number;
  idMarca: number;
}

//mysql devuelve las condiciones como 1 o 0
type Fila<T> = Omit<T, 'activo'> & { activo: number };

export interface SucursalConEmpresa {
  id: number;
  nombre: string;
  empresa: { id: number; nombre: string };
  marca: { id: number; nombre: string };
}

export interface FiltroPersonas {
  search?: string;
  empresaId?: number;
  marcaId?: number;
  sucursalId?: number;
  areaId?: number;
  puestoId?: number;
  activo?: boolean;
  //solo estas personas, o todas menos estas
  ids?: number[];
  sinIds?: number[];
}

const ROLES_SAB = new Map<string, RolConPermisos>([
  ['ADMINISTRADOR', ROLES.ADMIN],
  ['INSTRUCTOR', ROLES.INSTRUCTOR],
]);

//las sucursales de Seminuevos y Sumafin estan en P y operan igual que las A
const SUCURSAL_ACTIVA = "s.estatus IN ('A', 'P')";

const VIGENTE = `u.estatus = 'A' AND up.estatus = 'A' AND up.fechaFin IS NULL AND ${SUCURSAL_ACTIVA} AND e.estatus = 'A'`;

//igual que SAB: bloqueado desde esa fecha, y sigue asi hasta que le quiten la fecha. 0000-00-00 cuenta como vacia
export const BLOQUEADO = `u.fechaBloqueo IS NOT NULL AND u.fechaBloqueo <> 0 AND u.fechaBloqueo <= CURDATE()`;

const DESDE_PERSONAS = `FROM tb_user u
       JOIN tbl_usuario_puesto up ON up.idUsuarioPuesto = u.idUsuarioPuesto
       JOIN cat_sucursal s ON s.ID_sucSIIB = up.idSucursal
       JOIN tbl_marca m ON m.idMarca = s.idMarca
       JOIN tbl_empresas e ON e.idEmpresa = s.idEmpresa
       LEFT JOIN cat_puesto p ON p.idPuesto = up.idPuesto
       LEFT JOIN cat_departamentos d ON d.idDepartamentos = up.idDepartamentoNomina`;

const POR_APELLIDO = 'u.apellidoPaterno, u.apellidoMaterno, u.nombres, u.idUsuario';

const COINCIDE_TEXTO = `(CONCAT_WS(' ', u.nombres, u.apellidoPaterno, u.apellidoMaterno) LIKE ? OR u.noEmpleado LIKE ?)`;

@Injectable()
export class SabRepository {
  //nombre de la aplicacion en SAB y columna con el hash, o la funcion que la compara: los confirma la empresa al instalar
  private readonly aplicacion: string;
  private readonly columnaPassword: string;
  private readonly funcionPassword: string | null;

  constructor(
    private readonly sab: SabService,
    config: ConfigService,
  ) {
    this.aplicacion = config.getOrThrow<string>('sab.aplicacion');
    this.columnaPassword = config.getOrThrow<string>('sab.columnaPassword');
    this.funcionPassword = config.get<string | null>('sab.funcionPassword') ?? null;
  }

  async buscarPersona(idEmpresa: number, noEmpleado: number): Promise<PersonaSab | null> {
    const personas = await this.personas('s.idEmpresa = ? AND u.noEmpleado = ?', [idEmpresa, noEmpleado]);
    const activas = personas.filter((persona) => persona.activo);
    const candidatas = activas.length > 0 ? activas : personas;
    //un numero repetido en la misma empresa no se resuelve: no se sabe de quien es
    return candidatas.length === 1 ? candidatas[0] : null;
  }

  async buscarPersonaPorId(idUsuario: number): Promise<PersonaSab | null> {
    return (await this.buscarPersonas([idUsuario]))[0] ?? null;
  }

  async buscarPersonas(ids: number[]): Promise<PersonaSab[]> {
    return ids.length === 0 ? [] : this.personas(`u.idUsuario IN (${marcas(ids)})`, ids);
  }

  async nombresDe(ids: number[]): Promise<Map<number, string>> {
    return new Map((await this.buscarPersonas([...new Set(ids)])).map((p) => [p.idUsuario, nombreCompleto(p)]));
  }

  //quienes pueden recibir cursos, por apellido; search busca en el nombre y el numero
  personasVigentes(alcance: Alcance, search?: string): Promise<PersonaSab[]> {
    return this.personasDe({ search, activo: true }, alcance);
  }

  //sin activo trae tambien a las dadas de baja
  async personasDe(filtros: FiltroPersonas, alcance: Alcance): Promise<PersonaSab[]> {
    const filtro = condicionesDe(filtros, alcance);
    return filtro ? this.personas(filtro.condicion, filtro.parametros) : [];
  }

  //tambien las dadas de baja, al final
  async listarPersonas(
    filtros: FiltroPersonas,
    alcance: Alcance,
    { offset, limit }: { offset: number; limit: number },
  ): Promise<{ personas: PersonaSab[]; total: number }> {
    const filtro = condicionesDe(filtros, alcance);
    if (!filtro) return { personas: [], total: 0 };
    const { condicion, parametros } = filtro;
    const [[{ total }], personas] = await Promise.all([
      this.sab.consultar<{ total: number }>(`SELECT COUNT(*) AS total ${DESDE_PERSONAS} WHERE ${condicion} AND u.noEmpleado > 0`, parametros),
      //MySQL no acepta en LIMIT los numeros como los envia mysql2: van como texto
      this.personas(condicion, [...parametros, String(limit), String(offset)], `activo DESC, ${POR_APELLIDO} LIMIT ? OFFSET ?`),
    ]);
    return { personas, total };
  }

  async contarActivosPorEmpresa(): Promise<Map<number, number>> {
    const filas = await this.sab.consultar<{ id: number; total: number }>(
      `SELECT s.idEmpresa AS id, COUNT(*) AS total ${DESDE_PERSONAS} WHERE (${VIGENTE}) AND u.noEmpleado > 0 GROUP BY s.idEmpresa`,
    );
    return new Map(filas.map(({ id, total }) => [id, total]));
  }

  //tambien las dadas de baja
  async idsDeSucursales(sucursalIds: number[]): Promise<number[]> {
    if (sucursalIds.length === 0) return [];
    const filas = await this.sab.consultar<{ id: number }>(
      `SELECT u.idUsuario AS id FROM tb_user u
       JOIN tbl_usuario_puesto up ON up.idUsuarioPuesto = u.idUsuarioPuesto
       WHERE up.idSucursal IN (${marcas(sucursalIds)})`,
      sucursalIds,
    );
    return filas.map(({ id }) => id);
  }

  //activo = persona, asignacion, sucursal y empresa vigentes
  private async personas(condicion: string, parametros: (string | number)[], orden = POR_APELLIDO): Promise<PersonaSab[]> {
    const filas = await this.sab.consultar<Fila<PersonaSab>>(
      `SELECT u.idUsuario, u.noEmpleado, u.nombres, u.apellidoPaterno, u.apellidoMaterno,
              u.fechaIngresoLaboral AS fechaIngreso,
              p.idPuesto, p.puesto, d.idDepartamentos AS idDepartamento, d.departamento,
              s.ID_sucSIIB AS idSucursal, s.Sucursal AS sucursal,
              m.idMarca, m.nombreMarca AS marca, e.idEmpresa, e.nombre AS empresa,
              (${VIGENTE}) AS activo, (${BLOQUEADO}) AS bloqueadoEnSab, (u.superusuario = 1) AS esSuperusuario
       ${DESDE_PERSONAS}
       WHERE ${condicion} AND u.noEmpleado > 0
       ORDER BY ${orden}`,
      parametros,
    );
    return filas.map((fila) => ({
      ...conActivo<PersonaSab>(fila),
      bloqueadoEnSab: Number(fila.bloqueadoEnSab) === 1,
      esSuperusuario: Number(fila.esSuperusuario) === 1,
    }));
  }

  //SAB guarda un hash md5. Se compara dentro de la consulta: el hash guardado nunca llega a la API.
  //con la funcion, el usuario de lectura ni siquiera necesita permiso sobre la columna
  async validarPassword(idEmpresa: number, noEmpleado: number, password: string): Promise<boolean> {
    if (this.funcionPassword) {
      const [fila] = await this.sab.consultar<{ coincide: number | null }>(`SELECT ${this.funcionPassword}(?, ?, ?) AS coincide`, [
        idEmpresa,
        noEmpleado,
        password,
      ]);
      return fila?.coincide === 1;
    }
    const filas = await this.sab.consultar<{ coincide: number | null }>(
      `SELECT u.${this.columnaPassword} = MD5(?) AS coincide
       FROM tb_user u
       JOIN tbl_usuario_puesto up ON up.idUsuarioPuesto = u.idUsuarioPuesto
       JOIN cat_sucursal s ON s.ID_sucSIIB = up.idSucursal
       JOIN tbl_empresas e ON e.idEmpresa = s.idEmpresa
       WHERE s.idEmpresa = ? AND u.noEmpleado = ? AND u.noEmpleado > 0 AND ${VIGENTE}`,
      [password, idEmpresa, noEmpleado],
    );
    //un numero repetido en la misma empresa no entra: no se sabe de quien es
    return filas.length === 1 && filas[0].coincide === 1;
  }

  async leerAcceso(idUsuario: number): Promise<AccesoCapacitacion> {
    const [roles, sucursales] = await Promise.all([
      this.sab.consultar<{ rol: string }>(
        `SELECT r.rol
         FROM tbl_permisos_especiales pe
         JOIN tb_user u ON u.idUsuario = pe.idUsuario AND u.estatus = 'A'
         JOIN cat_aplicaciones a ON a.idAplicacion = pe.idAplicacion AND a.estatus = 'A'
         JOIN cat_roles_aplicaciones r ON r.idRol = pe.idRol AND r.idAplicacion = a.idAplicacion AND r.estatus = 'A'
         WHERE pe.idUsuario = ? AND a.aplicacion = ? AND pe.estatus = 'A'
         ORDER BY r.rol`,
        [idUsuario, this.aplicacion],
      ),
      this.sab.consultar<{ id: number }>(
        `SELECT s.ID_sucSIIB AS id
         FROM tbl_permisos_sucursal ps
         JOIN tb_user u ON u.idUsuario = ps.idUsuario AND u.estatus = 'A'
         JOIN cat_aplicaciones a ON a.idAplicacion = ps.idAplicacion AND a.estatus = 'A'
         JOIN cat_sucursal s ON s.ID_sucSIIB = ps.ID_sucSIIB AND ${SUCURSAL_ACTIVA}
         JOIN tbl_empresas e ON e.idEmpresa = s.idEmpresa AND e.estatus = 'A'
         WHERE ps.idUsuario = ? AND a.aplicacion = ? AND ps.estatus = 'A'
         ORDER BY s.ID_sucSIIB`,
        [idUsuario, this.aplicacion],
      ),
    ]);
    return {
      //un rol que la plataforma no conoce no da acceso a nada
      roles: roles.map(({ rol }) => ROLES_SAB.get(rol.toUpperCase())).filter((rol) => rol !== undefined),
      idsSucursales: sucursales.map(({ id }) => id),
    };
  }

  //todas las personas con algun rol de la plataforma
  async listarRoles(): Promise<{ idUsuario: number; rol: RolConPermisos }[]> {
    const filas = await this.sab.consultar<{ idUsuario: number; rol: string }>(
      `SELECT pe.idUsuario, r.rol
       FROM tbl_permisos_especiales pe
       JOIN tb_user u ON u.idUsuario = pe.idUsuario AND u.estatus = 'A'
       JOIN cat_aplicaciones a ON a.idAplicacion = pe.idAplicacion AND a.estatus = 'A'
       JOIN cat_roles_aplicaciones r ON r.idRol = pe.idRol AND r.idAplicacion = a.idAplicacion AND r.estatus = 'A'
       WHERE a.aplicacion = ? AND pe.estatus = 'A'`,
      [this.aplicacion],
    );
    return filas.flatMap(({ idUsuario, rol }) => {
      const conocido = ROLES_SAB.get(rol.toUpperCase());
      return conocido ? [{ idUsuario, rol: conocido }] : [];
    });
  }

  //para la lista de empleados; en la sesion se lee junto con la persona
  async listarSuperusuarios(): Promise<number[]> {
    const filas = await this.sab.consultar<{ idUsuario: number }>(`SELECT u.idUsuario FROM tb_user u WHERE u.superusuario = 1`);
    return filas.map(({ idUsuario }) => idUsuario);
  }

  async buscarSucursales(ids: number[]): Promise<SucursalConEmpresa[]> {
    if (ids.length === 0) return [];
    const filas = await this.sab.consultar<{
      id: number;
      nombre: string;
      idEmpresa: number;
      empresa: string;
      idMarca: number;
      marca: string;
    }>(
      `SELECT s.ID_sucSIIB AS id, s.Sucursal AS nombre, e.idEmpresa, e.nombre AS empresa, m.idMarca, m.nombreMarca AS marca
       FROM cat_sucursal s
       JOIN tbl_empresas e ON e.idEmpresa = s.idEmpresa
       JOIN tbl_marca m ON m.idMarca = s.idMarca
       WHERE s.ID_sucSIIB IN (${marcas(ids)})
       ORDER BY e.nombre, s.Sucursal`,
      ids,
    );
    return filas.map((f) => ({
      id: f.id,
      nombre: f.nombre,
      empresa: { id: f.idEmpresa, nombre: f.empresa },
      marca: { id: f.idMarca, nombre: f.marca },
    }));
  }

  //los catalogos incluyen lo inactivo: un curso puede seguir dirigido a algo que SAB ya desactivo
  async listarEmpresas(): Promise<ElementoSab[]> {
    return this.listar("SELECT idEmpresa AS id, nombre, estatus = 'A' AS activo FROM tbl_empresas ORDER BY nombre");
  }

  async listarMarcas(): Promise<ElementoSab[]> {
    return this.listar("SELECT idMarca AS id, nombreMarca AS nombre, estatus = 'A' AS activo FROM tbl_marca ORDER BY nombreMarca");
  }

  async listarSucursales(): Promise<SucursalSab[]> {
    return this.listar<SucursalSab>(
      `SELECT ID_sucSIIB AS id, Sucursal AS nombre, idEmpresa, idMarca, ${SUCURSAL_ACTIVA} AS activo FROM cat_sucursal s ORDER BY Sucursal`,
    );
  }

  async listarDepartamentos(): Promise<ElementoSab[]> {
    return this.listar(
      "SELECT idDepartamentos AS id, departamento AS nombre, estatus = 'A' AS activo FROM cat_departamentos ORDER BY departamento",
    );
  }

  async listarPuestos(): Promise<ElementoSab[]> {
    return this.listar("SELECT idPuesto AS id, puesto AS nombre, estatus = 'A' AS activo FROM cat_puesto ORDER BY puesto");
  }

  private async listar<T extends ElementoSab = ElementoSab>(sql: string): Promise<T[]> {
    return (await this.sab.consultar<Fila<T>>(sql)).map((fila) => conActivo<T>(fila));
  }
}

//null = nadie puede cumplirlas
function condicionesDe(filtros: FiltroPersonas, alcance: Alcance): { condicion: string; parametros: (string | number)[] } | null {
  if (!alcance.sinLimite && alcance.sucursalIds.length === 0) return null;
  if (filtros.ids?.length === 0) return null;
  const condiciones: string[] = ['TRUE'];
  const parametros: (string | number)[] = [];
  const agregar = (condicion: string, ...valores: (string | number)[]) => {
    condiciones.push(condicion);
    parametros.push(...valores);
  };
  if (!alcance.sinLimite) agregar(`s.ID_sucSIIB IN (${marcas(alcance.sucursalIds)})`, ...alcance.sucursalIds);
  if (filtros.search) agregar(COINCIDE_TEXTO, patronBusqueda(filtros.search), patronBusqueda(filtros.search));
  if (filtros.empresaId !== undefined) agregar('s.idEmpresa = ?', filtros.empresaId);
  if (filtros.marcaId !== undefined) agregar('s.idMarca = ?', filtros.marcaId);
  if (filtros.sucursalId !== undefined) agregar('s.ID_sucSIIB = ?', filtros.sucursalId);
  if (filtros.areaId !== undefined) agregar('up.idDepartamentoNomina = ?', filtros.areaId);
  if (filtros.puestoId !== undefined) agregar('up.idPuesto = ?', filtros.puestoId);
  if (filtros.activo !== undefined) agregar(filtros.activo ? `(${VIGENTE})` : `NOT (${VIGENTE})`);
  if (filtros.ids) agregar(`u.idUsuario IN (${marcas(filtros.ids)})`, ...filtros.ids);
  if (filtros.sinIds?.length) agregar(`u.idUsuario NOT IN (${marcas(filtros.sinIds)})`, ...filtros.sinIds);
  return { condicion: condiciones.join(' AND '), parametros };
}

function marcas(valores: unknown[]): string {
  return valores.map(() => '?').join(', ');
}

export function nombreCompleto({ nombres, apellidoPaterno, apellidoMaterno }: PersonaSab): string {
  return [nombres, apellidoPaterno, apellidoMaterno].filter(Boolean).join(' ');
}

function conActivo<T extends { activo: boolean }>(fila: Fila<T>): T {
  return { ...fila, activo: fila.activo === 1 } as unknown as T;
}
