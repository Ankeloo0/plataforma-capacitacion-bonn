//compara el dashboard y los cursos asignados con las personas en PostgreSQL (hoy) y leidas en vivo de SAB.
//uso, desde backend/: node test/rendimiento/sab.mjs (necesita dist/ y las bases de infra/dev)
//solo toca su propia base, bonn_rendimiento_sab, que vuelve a crear en cada corrida
import 'reflect-metadata';
import { createPool } from 'mysql2/promise';
import pg from 'pg';
import { DataSource } from 'typeorm';
import { asignaciones, condiciones, COLUMNAS_ASIGNACION } from '../../dist/modules/dashboard/dashboard.sql.js';

process.loadEnvFile('.env');
const env = process.env;
const BASE = 'bonn_rendimiento_sab';
const ZONA = 'America/Mexico_City';
const CURSOS = 100;
const REPETICIONES = Number(process.env.REPETICIONES ?? 30);
const conexion = { host: env.DB_HOST, port: Number(env.DB_PORT), user: env.DB_USER, password: env.DB_PASSWORD };

const sab = createPool({
  host: env.SAB_DB_HOST, port: Number(env.SAB_DB_PORT), database: env.SAB_DB_NAME, user: env.SAB_DB_USER,
  password: env.SAB_DB_PASSWORD, ssl: { rejectUnauthorized: false }, connectionLimit: 3, dateStrings: true,
});

//el id de SAB dentro de un uuid, para usar el esquema actual
const uuid = (n) => `00000000-0000-0000-0000-${n.toString(16).padStart(12, '0')}`;
const U = (columna) => `lpad(to_hex((${columna})::int), 32, '0')::uuid`;
const SUPER = uuid(999_999);

//activas con sucursal, empresa y puesto; con dos departamentos se toma el menor
async function personasDeSab(filtro = '', params = []) {
  const [filas] = await sab.execute(
    `SELECT u.idUsuario AS id, up.idPuesto AS puesto, ds.departamento AS area,
            s.ID_sucSIIB AS sucursal, s.idMarca AS marca, s.idEmpresa AS empresa
     FROM tb_user u
     JOIN tbl_usuario_puesto up ON up.idUsuarioPuesto = u.idUsuarioPuesto AND up.estatus = 'A'
     JOIN cat_sucursal s ON s.ID_sucSIIB = up.idSucursal AND s.estatus = 'A'
     JOIN tbl_empresas e ON e.idEmpresa = s.idEmpresa AND e.estatus = 'A'
     JOIN cat_puesto p ON p.idPuesto = up.idPuesto
     JOIN (SELECT idSubDepartamento, MIN(idDepartamento) AS departamento
           FROM tbl_departamento_subdepartamento GROUP BY idSubDepartamento) ds ON ds.idSubDepartamento = p.idSubdepartamento
     WHERE u.estatus = 'A' ${filtro}`,
    params,
  );
  return filas;
}

async function crearBase() {
  const admin = new pg.Client({ ...conexion, database: 'postgres' });
  await admin.connect();
  await admin.query(`DROP DATABASE IF EXISTS ${BASE} WITH (FORCE)`);
  await admin.query(`CREATE DATABASE ${BASE}`);
  await admin.end();
  const ds = new DataSource({
    type: 'postgres', ...conexion, username: env.DB_USER, database: BASE, migrations: ['dist/database/migrations/*.js'],
  });
  await ds.initialize();
  await ds.runMigrations();
  await ds.destroy();
}

async function sembrar(db, personas) {
  const j = JSON.stringify(personas);
  const de = (sql, params) => db.query(sql, params);
  await de(`INSERT INTO roles (clave, nombre) VALUES ('SUPERUSUARIO', 'Superusuario'), ('EMPLEADO', 'Empleado') ON CONFLICT DO NOTHING`);
  await de(`INSERT INTO usuarios (id, rol, password_hash, nombres, apellido_paterno) VALUES ($1, 'SUPERUSUARIO', 'x', 'Super', 'Prueba')`, [SUPER]);
  const distintos = (campo) => `(SELECT DISTINCT ${campo} AS n FROM jsonb_to_recordset($1::jsonb)
    AS x(id int, puesto int, area int, sucursal int, marca int, empresa int)) t`;
  await de(`INSERT INTO empresas (id, nombre, razon_social, prefijo_folio, creado_por)
            SELECT ${U('n')}, 'Empresa ' || n, 'Empresa ' || n, 'E' || lpad(n::text, 2, '0'), $2 FROM ${distintos('empresa')}`, [j, SUPER]);
  await de(`INSERT INTO marcas (id, nombre, creado_por) SELECT ${U('n')}, 'Marca ' || n, $2 FROM ${distintos('marca')}`, [j, SUPER]);
  await de(`INSERT INTO areas (id, nombre, creado_por) SELECT ${U('n')}, 'Area ' || n, $2 FROM ${distintos('area')}`, [j, SUPER]);
  const filas = `jsonb_to_recordset($1::jsonb) AS x(id int, puesto int, area int, sucursal int, marca int, empresa int)`;
  await de(`INSERT INTO sucursales (id, empresa_id, marca_id, nombre, creado_por)
            SELECT DISTINCT ${U('sucursal')}, ${U('empresa')}, ${U('marca')}, 'Sucursal ' || sucursal, $2::uuid FROM ${filas}`, [j, SUPER]);
  await de(`INSERT INTO puestos (id, area_id, nombre, creado_por)
            SELECT DISTINCT ${U('puesto')}, ${U('area')}, 'Puesto ' || puesto, $2::uuid FROM ${filas}`, [j, SUPER]);
  await de(`INSERT INTO usuarios (id, rol, password_hash, nombres, apellido_paterno, sucursal_id, empresa_id, numero_empleado, creado_por)
            SELECT ${U('id')}, 'EMPLEADO', 'x', 'Persona', 'Prueba', ${U('sucursal')}, ${U('empresa')}, id::text, $2 FROM ${filas}`, [j, SUPER]);
  await de(`INSERT INTO empleados (id, usuario_id, puesto_id, fecha_ingreso, creado_por)
            SELECT ${U('id')}, ${U('id')}, ${U('puesto')}, '2024-01-01', $2 FROM ${filas}`, [j, SUPER]);

  await de(`INSERT INTO cursos (id, titulo, duracion_horas, es_obligatorio, calificacion_minima, estado, publicado_en, creado_por)
            SELECT ${U('n')}, 'Curso ' || n, 2, n % 2 = 0, 80, 'PUBLICADO', now(), $1 FROM generate_series(1, ${CURSOS}) n`, [SUPER]);
  await de(`INSERT INTO temas (id, curso_id, titulo, orden, creado_por)
            SELECT ${U('n')}, ${U('n')}, 'Tema', 1, $1 FROM generate_series(1, ${CURSOS}) n`, [SUPER]);
  await de(`INSERT INTO materiales (id, tema_id, titulo, tipo, orden, url_externa, creado_por)
            SELECT ${U('n * 10 + k')}, ${U('n')}, 'Material ' || k, 'ENLACE', k, 'https://ejemplo.invalid', $1
            FROM generate_series(1, ${CURSOS}) n, generate_series(1, 5) k`, [SUPER]);

  //cuatro destinos por curso: una marca, una sucursal, un puesto y un area; uno de cada 20 cursos es para todos
  const destino = (tipo, columna, catalogo, extra = '') =>
    de(`INSERT INTO cursos_destinos (curso_id, tipo ${columna ? `, ${columna}` : ''}, dias_para_completar, creado_por)
        SELECT ${U('n')}, '${tipo}' ${columna ? `, (SELECT id FROM ${catalogo} ORDER BY md5(id::text || n) LIMIT 1)` : ''}, 30, $1
        FROM generate_series(1, ${CURSOS}) n ${extra}`, [SUPER]);
  await destino('TODOS', '', '', 'WHERE n % 20 = 0');
  await destino('SUCURSAL', 'sucursal_id', 'sucursales');
  await destino('TODOS', 'puesto_id', 'puestos');
  await destino('TODOS', 'area_id', 'areas', 'WHERE n % 2 = 0');
  await destino('MARCA', 'marca_id', 'marcas', 'WHERE n % 5 = 0');
  await destino('EMPLEADO', 'empleado_id', 'empleados');

  await de(`INSERT INTO cursos_asignaciones (empleado_id, curso_id, asignado_en, fecha_limite)
            SELECT empleado_id, curso_id, now(), current_date - 30 + (hashtext(empleado_id::text || curso_id) & 63) FROM v_cursos_asignados`);
  await de(`INSERT INTO progreso_materiales (empleado_id, material_id, primera_consulta_en, ultima_consulta_en, completado_en)
            SELECT a.empleado_id, m.id, now(), now(), now() FROM cursos_asignaciones a JOIN materiales m ON m.tema_id = a.curso_id
            WHERE hashtext(a.empleado_id::text || a.curso_id) & 3 <> 0`);
  await de(`INSERT INTO certificados (folio, empleado_id, curso_id, nombre_empleado, nombre_empresa, nombre_sucursal, nombre_marca,
                                      titulo_curso, duracion_horas, calificacion_final)
            SELECT 'F' || row_number() OVER (), empleado_id, curso_id, 'P', 'E', 'S', 'M', 'C', 2, 90 FROM cursos_asignaciones
            WHERE hashtext(empleado_id::text || curso_id) & 3 = 1`);
  await de('VACUUM ANALYZE');
}

//las personas llegan como arreglos y tapan, solo en la consulta, a empleados, puestos y la vista
const CAMPOS = ['id', 'puesto', 'area', 'sucursal', 'marca', 'empresa'];
const enParametros = (personas) => CAMPOS.map((campo) => personas.map((p) => uuid(p[campo])));
function conPersonas(desde) {
  const p = CAMPOS.map((_, i) => `$${desde + i}::uuid[]`).join(', ');
  return `empleados AS MATERIALIZED (SELECT * FROM unnest(${p}) AS t(id, puesto_id, area_id, sucursal_id, marca_id, empresa_id)),
    puestos AS (SELECT DISTINCT puesto_id AS id, area_id FROM empleados),
    v_cursos_asignados AS (
      SELECT x.empresa_id, x.marca_id, x.sucursal_id, x.empleado_id, x.curso_id, a.asignado_en,
             COALESCE(x.fecha_limite_curso, a.fecha_limite) AS fecha_limite
      FROM (
        SELECT e.empresa_id, e.marca_id, e.sucursal_id, e.id AS empleado_id, c.id AS curso_id, c.fecha_limite AS fecha_limite_curso
        FROM empleados e
        JOIN cursos_destinos d
          ON (   d.tipo = 'TODOS'
              OR (d.tipo = 'EMPRESA'  AND d.empresa_id  = e.empresa_id)
              OR (d.tipo = 'MARCA'    AND d.marca_id    = e.marca_id)
              OR (d.tipo = 'SUCURSAL' AND d.sucursal_id = e.sucursal_id)
              OR (d.tipo = 'EMPLEADO' AND d.empleado_id = e.id))
         AND (d.area_id   IS NULL OR d.area_id   = e.area_id)
         AND (d.puesto_id IS NULL OR d.puesto_id = e.puesto_id)
        JOIN cursos c ON c.id = d.curso_id AND c.estado = 'PUBLICADO'
        GROUP BY e.empresa_id, e.marca_id, e.sucursal_id, e.id, c.id
      ) x
      LEFT JOIN cursos_asignaciones a ON a.empleado_id = x.empleado_id AND a.curso_id = x.curso_id
    )`;
}

const ESTADO = `SELECT count(*) FILTER (WHERE es_obligatorio)::int AS obligatorias, count(*)::int AS total,
    count(*) FILTER (WHERE completada)::int AS completadas, count(*) FILTER (WHERE NOT completada AND fuera_de_plazo)::int AS vencidas,
    count(DISTINCT empleado_id) FILTER (WHERE NOT completada AND fuera_de_plazo)::int AS "empleadosConVencidas",
    count(*) FILTER (WHERE NOT completada AND NOT iniciada)::int AS "sinIniciar",
    count(*) FILTER (WHERE NOT completada AND iniciada)::int AS "enProceso", count(DISTINCT curso_id)::int AS cursos FROM asig`;

const ms = (desde) => performance.now() - desde;
const cuantil = (lista, q) => [...lista].sort((a, b) => a - b)[Math.min(lista.length - 1, Math.floor(lista.length * q))];

async function medir(fn, veces = REPETICIONES) {
  for (let i = 0; i < 3; i++) await fn();
  const tiempos = [];
  for (let i = 0; i < veces; i++) {
    const inicio = performance.now();
    const partes = await fn();
    tiempos.push({ total: ms(inicio), ...partes });
  }
  const de = (campo, q) => cuantil(tiempos.map((t) => t[campo]), q).toFixed(1);
  return { mediana: de('total', 0.5), p95: de('total', 0.95), sab: tiempos[0].sab === undefined ? '' : de('sab', 0.5), pg: tiempos[0].pg === undefined ? '' : de('pg', 0.5) };
}

await crearBase();
const db = new pg.Pool({ ...conexion, database: BASE, max: 10, statement_timeout: 60_000 });
const todas = await personasDeSab();
await sembrar(db, todas);
const { rows: [volumen] } = await db.query(`SELECT (SELECT count(*)::int FROM empleados) AS personas, (SELECT count(*)::int FROM cursos_destinos) AS destinos,
  (SELECT count(*)::int FROM cursos_asignaciones) AS asignaciones, (SELECT count(*)::int FROM progreso_materiales) AS progreso,
  (SELECT count(*)::int FROM certificados) AS certificados`);
console.log('volumen', volumen);

const grafica = (sucursal) => {
  const params = [ZONA];
  const donde = condiciones(sucursal ? { sucursalId: uuid(sucursal) } : {}, { sinLimite: true, sucursalIds: [] }, params, COLUMNAS_ASIGNACION);
  return { params, sql: asignaciones(donde) };
};
const hoyGrafica = async (sucursal) => {
  const { params, sql } = grafica(sucursal);
  return (await db.query(`WITH ${sql} ${ESTADO}`, params)).rows;
};
const sabGrafica = async (sucursal, partes = {}) => {
  let inicio = performance.now();
  const personas = await (sucursal ? personasDeSab('AND s.ID_sucSIIB = ?', [sucursal]) : personasDeSab());
  partes.sab = ms(inicio);
  inicio = performance.now();
  const { params, sql } = grafica(sucursal);
  const { rows } = await db.query(`WITH ${conPersonas(params.length + 1)}, ${sql} ${ESTADO}`, [...params, ...enParametros(personas)]);
  partes.pg = ms(inicio);
  return rows;
};
const COLUMNAS_VISTA = 'empresa_id, marca_id, sucursal_id, empleado_id, curso_id, asignado_en, fecha_limite';
const hoyVista = async (persona) =>
  (await db.query(`SELECT ${COLUMNAS_VISTA} FROM v_cursos_asignados ${persona ? 'WHERE empleado_id = $1' : ''} ORDER BY empleado_id, curso_id`, persona ? [uuid(persona)] : [])).rows;
const sabVista = async (persona, partes = {}) => {
  let inicio = performance.now();
  const personas = await (persona ? personasDeSab('AND u.idUsuario = ?', [persona]) : personasDeSab());
  partes.sab = ms(inicio);
  inicio = performance.now();
  const { rows } = await db.query(`WITH ${conPersonas(1)} SELECT ${COLUMNAS_VISTA} FROM v_cursos_asignados ORDER BY empleado_id, curso_id`, enParametros(personas));
  partes.pg = ms(inicio);
  return rows;
};

const casos = [
  ['cursos de una persona', hoyVista, sabVista, 9001],
  ['cursos asignados, todas', hoyVista, sabVista, undefined],
  ['grafica, una sucursal', hoyGrafica, sabGrafica, 1],
  ['grafica, todas', hoyGrafica, sabGrafica, undefined],
];
const tabla = { filas: [], push(f) { this.filas.push(f); console.log(f.caso, f.forma, f.mediana); } };
for (const [nombre, hoy, vivo, arg] of casos) {
  const filas = await hoy(arg);
  if (!filas.length || filas[0].total === 0) throw new Error(`sin datos en "${nombre}": no mide nada`);
  console.log(nombre, filas.length === 1 ? filas[0] : `${filas.length} filas`);
  const [a, b] = [JSON.stringify(filas), JSON.stringify(await vivo(arg))];
  if (a !== b) throw new Error(`resultados distintos en "${nombre}"\n${a.slice(0, 400)}\n${b.slice(0, 400)}`);
  tabla.push({ caso: nombre, forma: 'hoy', ...(await medir(async () => { await hoy(arg); return {}; })) });
  tabla.push({ caso: nombre, forma: 'SAB', ...(await medir(async () => { const partes = {}; await vivo(arg, partes); return partes; })) });
}
for (const [forma, fn] of [['hoy', hoyGrafica], ['SAB', sabGrafica]]) {
  const aLaVez = () => Promise.all(Array.from({ length: 10 }, () => fn()));
  tabla.push({ caso: 'grafica, 10 a la vez', forma, ...(await medir(async () => { await aLaVez(); return {}; }, 10)) });
}
console.log('resultados iguales en los cuatro casos; tiempos en ms');
console.table(tabla.filas);
await db.end();
await sab.end();
