import type { INestApplication } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { createConnection, type RowDataPacket } from 'mysql2/promise';
import type { DataSource } from 'typeorm';
import { TODOS_LOS_PERMISOS, type Permiso } from '../../src/common/constants/permisos.js';
import { ROLES, type RolConPermisos } from '../../src/common/constants/roles.js';
import { type AccesoCapacitacion, type PersonaSab, SabRepository } from '../../src/modules/sab/sab.repository.js';
import { crearUsuario, PERSONAS, personasUsadas, type PersonaPrueba } from './personas-sab.js';

// Fabricas de datos de prueba. Las personas son de la SAB simulada (infra/dev/sab); los cursos se insertan
// con SQL directo, para no depender de las reglas de los services que se estan probando.

// Puestos de la SAB simulada, con su departamento. En la sucursal 1 hay jefes y vendedores; en la 2,
// vendedores; en la 4, asesores
export const PUESTOS = {
  jefe: { id: 2, nombre: 'Jefe de taller', areaId: 1 },
  asesor: { id: 3, nombre: 'Asesor de servicio', areaId: 1 },
  vendedor: { id: 5, nombre: 'Asesor de ventas', areaId: 2 },
};

export interface UsuarioCreado extends PersonaPrueba {
  //su fila en usuarios
  id: string;
  sucursalId: number;
  puestoId: number;
  nombre: string;
}

function sufijo(): string {
  return randomUUID().slice(0, 8);
}

// Dos sucursales de empresas distintas que venden la misma marca, y una de otra marca
export const SUCURSALES = {
  bonn: { id: 1, empresaId: 1, marcaId: 1 },
  dorada: { id: 4, empresaId: 2, marcaId: 1 },
  byd: { id: 3, empresaId: 1, marcaId: 3 },
};

// SAB es de solo lectura: los roles y sucursales de los administradores de prueba se dan aqui.
// La lectura real se prueba en sab-lecturas.e2e-spec.ts
const accesos = new Map<number, AccesoCapacitacion>();
// eslint-disable-next-line typescript/unbound-method
const leerAcceso = SabRepository.prototype.leerAcceso;
SabRepository.prototype.leerAcceso = function (this: SabRepository, idUsuario) {
  const dado = accesos.get(idUsuario);
  return dado ? Promise.resolve(dado) : leerAcceso.call(this, idUsuario);
};

// Una persona activa de esa sucursal que la prueba en curso no haya usado
async function tomarPersona(sucursalId: number, puestoId?: number) {
  const sab = await createConnection({
    host: process.env.SAB_DB_HOST,
    port: Number(process.env.SAB_DB_PORT),
    database: process.env.SAB_DB_NAME,
    user: process.env.SAB_DB_USER,
    password: process.env.SAB_DB_PASSWORD,
    ssl: process.env.SAB_DB_SSL === 'false' ? undefined : { rejectUnauthorized: false },
  });
  const [filas] = await sab.query<RowDataPacket[]>(
    `SELECT u.idUsuario, u.noEmpleado, CONCAT_WS(' ', u.nombres, u.apellidoPaterno, u.apellidoMaterno) AS nombre, up.idPuesto, s.idEmpresa FROM tb_user u
     JOIN tbl_usuario_puesto up ON up.idUsuarioPuesto = u.idUsuarioPuesto
     JOIN cat_sucursal s ON s.ID_sucSIIB = up.idSucursal
     WHERE u.idUsuario <= 2000 AND u.estatus = 'A' AND up.estatus = 'A' AND up.idSucursal = ? ${puestoId ? 'AND up.idPuesto = ?' : ''}
     ORDER BY u.idUsuario`,
    [sucursalId, puestoId],
  );
  await sab.end();
  const libre = filas.find((f) => !personasUsadas.has(f.idUsuario as number));
  if (!libre) throw new Error(`No quedan personas de prueba en la sucursal ${sucursalId}`);
  personasUsadas.add(libre.idUsuario as number);
  accesos.delete(libre.idUsuario as number);
  return {
    sabUsuarioId: libre.idUsuario as number,
    numeroEmpleado: String(libre.noEmpleado),
    empresaId: libre.idEmpresa as number,
    puestoId: libre.idPuesto as number,
    nombre: libre.nombre as string,
    sucursalId,
  };
}

export async function obtenerSuperusuario(ds: DataSource): Promise<PersonaPrueba & { id: string }> {
  const [existente]: { id: string }[] = await ds.query(`SELECT id FROM usuarios WHERE es_superusuario`);
  return { ...PERSONAS.superusuario, id: existente?.id ?? (await crearUsuario(ds, PERSONAS.superusuario)) };
}

// Por defecto, sin permisos ni sucursales, como al darle el rol en SAB. Trabaja en la sucursal 8, que ninguna prueba dirige
export async function crearAdministrador(
  ds: DataSource,
  datos: { permisos?: Permiso[]; sucursalIds?: number[]; rol?: RolConPermisos } = {},
): Promise<UsuarioCreado> {
  const persona = await tomarPersona(8);
  accesos.set(persona.sabUsuarioId, { roles: [datos.rol ?? ROLES.ADMIN], idsSucursales: datos.sucursalIds ?? [] });
  return { ...persona, id: await crearUsuario(ds, persona, datos.permisos) };
}

export async function crearEmpleado(ds: DataSource, datos: { sucursalId: number; puestoId?: number }): Promise<UsuarioCreado> {
  const persona = await tomarPersona(datos.sucursalId, datos.puestoId);
  return { ...persona, id: await crearUsuario(ds, persona) };
}

// Escenario base de alcance: dos sucursales de empresas distintas con la misma marca, y un
// administrador con todos los permisos en cada una
export async function crearDosSucursales(ds: DataSource) {
  const { bonn, dorada } = SUCURSALES;
  return {
    marca: { id: bonn.marcaId },
    empresaA: { id: bonn.empresaId },
    empresaB: { id: dorada.empresaId },
    sucursalA: bonn,
    sucursalB: dorada,
    adminA: await crearAdministrador(ds, { permisos: TODOS_LOS_PERMISOS, sucursalIds: [bonn.id] }),
    adminB: await crearAdministrador(ds, { permisos: TODOS_LOS_PERMISOS, sucursalIds: [dorada.id] }),
  };
}

// Curso en borrador; por defecto lo crea el superusuario
export async function crearCurso(
  ds: DataSource,
  datos: { titulo?: string; creadoPor?: string; estado?: 'BORRADOR' | 'PUBLICADO' | 'ARCHIVADO' } = {},
): Promise<{ id: string; titulo: string }> {
  const creadoPor = datos.creadoPor ?? (await obtenerSuperusuario(ds)).id;
  const estado = datos.estado ?? 'BORRADOR';
  const [curso] = await ds.query(
    `INSERT INTO cursos (titulo, calificacion_minima, estado, publicado_en, creado_por)
     VALUES ($1, 80, $2, $3, $4) RETURNING id, titulo`,
    [datos.titulo ?? `Curso ${sufijo()}`, estado, estado === 'BORRADOR' ? null : new Date(), creadoPor],
  );
  return curso;
}

// Un tema con un enlace y la evaluacion final con una pregunta: lo minimo para que el curso se pueda publicar
export async function crearContenidoMinimo(ds: DataSource, cursoId: string): Promise<void> {
  const superusuario = await obtenerSuperusuario(ds);
  const [tema] = await ds.query(`INSERT INTO temas (curso_id, titulo, orden, creado_por) VALUES ($1, 'Tema', 1, $2) RETURNING id`, [
    cursoId,
    superusuario.id,
  ]);
  await ds.query(
    `INSERT INTO materiales (tema_id, titulo, tipo, orden, url_externa, creado_por)
     VALUES ($1, 'Enlace', 'ENLACE', 1, 'https://example.com', $2)`,
    [tema.id, superusuario.id],
  );
  await crearEvaluacionFinal(ds, cursoId);
}

// Evaluacion final con una pregunta de respuesta unica
export async function crearEvaluacionFinal(ds: DataSource, cursoId: string): Promise<{ id: string; preguntaId: string }> {
  const superusuario = await obtenerSuperusuario(ds);
  const [evaluacion] = await ds.query(
    `INSERT INTO evaluaciones (curso_id, titulo, creado_por) VALUES ($1, 'Evaluación final', $2) RETURNING id`,
    [cursoId, superusuario.id],
  );
  const [pregunta] = await ds.query(
    `INSERT INTO preguntas (evaluacion_id, tipo, enunciado, creado_por) VALUES ($1, 'UNICA', '¿Pregunta?', $2) RETURNING id`,
    [evaluacion.id, superusuario.id],
  );
  await ds.query(
    `INSERT INTO opciones (pregunta_id, texto, es_correcta, orden) VALUES ($1, 'Sí', true, 1), ($1, 'No', false, 2)`,
    [pregunta.id],
  );
  return { id: evaluacion.id, preguntaId: pregunta.id };
}

// Las personas activas de SAB que cumplen la condicion, sin el superusuario: para comparar conteos
export async function vigentes(app: INestApplication, cumple: (p: PersonaSab) => boolean = () => true): Promise<PersonaSab[]> {
  const todas = await app.get(SabRepository).personasVigentes({ sinLimite: true, sucursalIds: [] });
  return todas.filter((p) => p.idUsuario !== PERSONAS.superusuario.sabUsuarioId && cumple(p));
}

// Con un destino TODOS hay casi dos mil personas. La consulta a SAB es la real; de lo que devuelve solo se dejan
// las del escenario, para poder contar a mano. darDeBaja las deja inactivas, porque SAB es de solo lectura
export function soloEstasPersonas(app: INestApplication) {
  const sab = app.get(SabRepository);
  const incluidas = new Set<number>();
  const bajas = new Set<number>();
  const conBajas = (p: PersonaSab): PersonaSab => (bajas.has(p.idUsuario) ? { ...p, activo: false } : p);
  const personasDe = sab.personasDe.bind(sab);
  sab.personasDe = async (...args) => (await personasDe(...args)).filter((p) => incluidas.has(p.idUsuario)).map(conBajas);
  const buscarPersonas = sab.buscarPersonas.bind(sab);
  sab.buscarPersonas = async (ids) => (await buscarPersonas(ids)).map(conBajas);
  return {
    incluir: (...personas: UsuarioCreado[]) => personas.forEach((p) => incluidas.add(p.sabUsuarioId)),
    darDeBaja: (persona: UsuarioCreado) => bajas.add(persona.sabUsuarioId),
    reiniciar: () => {
      incluidas.clear();
      bajas.clear();
    },
  };
}

// La evaluacion final aprobada con 100 y su certificado, con SQL: emitirlo se prueba en certificados.e2e-spec.ts
export async function registrarAprobacion(ds: DataSource, empleado: UsuarioCreado, cursoId: string): Promise<void> {
  await ds.query(
    `INSERT INTO intentos (evaluacion_id, empleado_id, numero, finalizado_en, calificacion, aprobado)
     SELECT id, $2, 1, now(), 100, true FROM evaluaciones WHERE curso_id = $1`,
    [cursoId, empleado.id],
  );
  await ds.query(
    `INSERT INTO certificados (folio, empleado_id, curso_id, nombre_empleado, nombre_empresa, nombre_sucursal, nombre_marca, titulo_curso, duracion_horas, calificacion_final)
     SELECT $3, $2, id, $4, 'Empresa', 'Sucursal', 'Marca', titulo, duracion_horas, 100 FROM cursos WHERE id = $1`,
    [cursoId, empleado.id, `PRUEBA-${sufijo()}`, empleado.nombre],
  );
}
