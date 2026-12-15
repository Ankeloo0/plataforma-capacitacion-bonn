import { DataSource, QueryFailedError } from 'typeorm';
import { crearDataSourcePruebas, limpiarBase } from './e2e/base-de-datos.js';
import {
  crearAdministrador,
  crearArea,
  crearContenidoMinimo,
  crearCurso,
  crearDosSucursales,
  crearEmpleado,
  crearEmpresa,
  crearMarca,
  crearPuesto,
  crearSucursal,
  obtenerSuperusuario,
} from './e2e/fabricas.js';

// Codigo de PostgreSQL de la restriccion violada, o undefined si la consulta no fallo
async function codigoDeError(consulta: Promise<unknown>): Promise<string | undefined> {
  try {
    await consulta;
    return undefined;
  } catch (error) {
    if (error instanceof QueryFailedError) return (error.driverError as { code: string }).code;
    throw error;
  }
}

//deja aplicadas solo las primeras n migraciones, sin importar cuantas haya despues
async function revertirHasta(ds: DataSource, n: number): Promise<void> {
  for (let aplicadas = ds.migrations.length; aplicadas > n; aplicadas--) await ds.undoLastMigration();
}

// Las reglas criticas las protege la base aunque el codigo fallara
describe('Migraciones 1 a 9: restricciones de la base', () => {
  let ds: DataSource;

  beforeAll(async () => {
    ds = crearDataSourcePruebas();
    await ds.initialize();
  });

  beforeEach(async () => {
    await limpiarBase(ds);
  });

  afterAll(async () => {
    await limpiarBase(ds);
    await ds.destroy();
  });

  it('carga los cuatro roles fijos', async () => {
    const roles = await ds.query('SELECT clave FROM roles ORDER BY clave');
    expect(roles.map((r: { clave: string }) => r.clave)).toEqual(['ADMIN', 'EMPLEADO', 'INSTRUCTOR', 'SUPERUSUARIO']);
  });

  it('solo permite un superusuario', async () => {
    await obtenerSuperusuario(ds);
    const codigo = await codigoDeError(
      ds.query(`INSERT INTO usuarios (rol, password_hash, nombres, apellido_paterno)
                VALUES ('SUPERUSUARIO', 'x', 'Otro', 'Super')`),
    );
    expect(codigo).toBe('23505');
  });

  it('solo el empleado tiene sucursal: ni el superusuario ni el administrador', async () => {
    const { sucursalA, adminA } = await crearDosSucursales(ds);
    expect(await codigoDeError(ds.query(`UPDATE usuarios SET sucursal_id = $1 WHERE rol = 'SUPERUSUARIO'`, [sucursalA.id]))).toBe(
      '23514',
    );
    expect(await codigoDeError(ds.query(`UPDATE usuarios SET sucursal_id = $1 WHERE id = $2`, [sucursalA.id, adminA.id]))).toBe(
      '23514',
    );
    const superusuario = await obtenerSuperusuario(ds);
    const empleadoSinSucursal = await codigoDeError(
      ds.query(`INSERT INTO usuarios (rol, password_hash, nombres, apellido_paterno, creado_por)
                VALUES ('EMPLEADO', 'x', 'A', 'B', $1)`, [superusuario.id]),
    );
    expect(empleadoSinSucursal).toBe('23514');
  });

  it('el empleado siempre tiene número, y nadie tiene número sin empresa', async () => {
    const { sucursalA, adminA } = await crearDosSucursales(ds);
    const superusuario = await obtenerSuperusuario(ds);
    const empleadoSinNumero = await codigoDeError(
      ds.query(`INSERT INTO usuarios (rol, sucursal_id, password_hash, nombres, apellido_paterno, creado_por)
                VALUES ('EMPLEADO', $1, 'x', 'A', 'B', $2)`, [sucursalA.id, superusuario.id]),
    );
    expect(empleadoSinNumero).toBe('23514');
    expect(await codigoDeError(ds.query(`UPDATE usuarios SET empresa_id = NULL WHERE id = $1`, [adminA.id]))).toBe('23514');
    //el administrador anterior a los numeros puede quedar sin ninguno de los dos
    expect(
      await codigoDeError(ds.query(`UPDATE usuarios SET empresa_id = NULL, numero_empleado = NULL WHERE id = $1`, [adminA.id])),
    ).toBeUndefined();
  });

  it('el número es único dentro de la empresa entre todos los roles, sin distinguir mayúsculas', async () => {
    const { sucursalA, empresaA } = await crearDosSucursales(ds);
    await crearEmpleado(ds, { sucursalId: sucursalA.id, numeroEmpleado: 'vw-1' });
    expect(await codigoDeError(crearAdministrador(ds, { empresaId: empresaA.id, numeroEmpleado: 'VW-1' }))).toBe('23505');
    const otraEmpresa = await crearEmpresa(ds);
    expect(await codigoDeError(crearAdministrador(ds, { empresaId: otraEmpresa.id, numeroEmpleado: 'VW-1' }))).toBeUndefined();
  });

  it('exige creador a administradores y empleados', async () => {
    const codigo = await codigoDeError(
      ds.query(`INSERT INTO usuarios (rol, password_hash, nombres, apellido_paterno)
                VALUES ('ADMIN', 'x', 'A', 'B')`),
    );
    expect(codigo).toBe('23514');
  });

  it('trata la empresa y la marca como únicas sin distinguir mayúsculas', async () => {
    await crearEmpresa(ds, { nombre: 'Grupo Norte' });
    expect(await codigoDeError(crearEmpresa(ds, { nombre: 'GRUPO NORTE' }))).toBe('23505');
    await crearMarca(ds, { nombre: 'Volkswagen' });
    expect(await codigoDeError(crearMarca(ds, { nombre: 'volkswagen' }))).toBe('23505');
  });

  it('el prefijo del folio es único y de 2 a 6 mayúsculas o dígitos', async () => {
    await crearEmpresa(ds, { prefijoFolio: 'GB' });
    expect(await codigoDeError(crearEmpresa(ds, { prefijoFolio: 'GB' }))).toBe('23505');
    expect(await codigoDeError(crearEmpresa(ds, { prefijoFolio: 'gb' }))).toBe('23514');
    expect(await codigoDeError(crearEmpresa(ds, { prefijoFolio: 'G' }))).toBe('23514');
  });

  it('una sucursal exige marca, y su nombre es único dentro de su empresa', async () => {
    const superusuario = await obtenerSuperusuario(ds);
    const empresa = await crearEmpresa(ds);
    const otra = await crearEmpresa(ds);
    const sinMarca = await codigoDeError(
      ds.query(`INSERT INTO sucursales (empresa_id, nombre, creado_por) VALUES ($1, 'Centro', $2)`, [empresa.id, superusuario.id]),
    );
    expect(sinMarca).toBe('23502');

    await crearSucursal(ds, { empresaId: empresa.id, nombre: 'Centro' });
    expect(await codigoDeError(crearSucursal(ds, { empresaId: empresa.id, nombre: 'CENTRO' }))).toBe('23505');
    await crearSucursal(ds, { empresaId: otra.id, nombre: 'Centro' });
  });

  it('rechaza permisos fuera del catálogo y casillas o sucursales repetidas', async () => {
    const { adminA, sucursalA } = await crearDosSucursales(ds);
    const superusuario = await obtenerSuperusuario(ds);
    const insertarPermiso = (permiso: string) =>
      ds.query(`INSERT INTO usuarios_permisos (usuario_id, permiso, creado_por) VALUES ($1, $2, $3)`, [
        adminA.id,
        permiso,
        superusuario.id,
      ]);
    expect(await codigoDeError(insertarPermiso('HACER_TODO'))).toBe('23514');
    expect(await codigoDeError(insertarPermiso('REPORTES_VER'))).toBe('23505');
    const sucursalRepetida = await codigoDeError(
      ds.query(`INSERT INTO administradores_sucursales (usuario_id, sucursal_id, creado_por) VALUES ($1, $2, $3)`, [
        adminA.id,
        sucursalA.id,
        superusuario.id,
      ]),
    );
    expect(sucursalRepetida).toBe('23505');
  });

  it('áreas únicas en la plataforma y puestos únicos dentro de su área, sin distinguir mayúsculas', async () => {
    const servicio = await crearArea(ds, { nombre: 'Servicio' });
    const ventas = await crearArea(ds, { nombre: 'Ventas' });
    expect(await codigoDeError(crearArea(ds, { nombre: 'SERVICIO' }))).toBe('23505');

    await crearPuesto(ds, { areaId: servicio.id, nombre: 'Asesor' });
    expect(await codigoDeError(crearPuesto(ds, { areaId: servicio.id, nombre: 'asesor' }))).toBe('23505');
    await crearPuesto(ds, { areaId: ventas.id, nombre: 'Asesor' });

    expect(await codigoDeError(ds.query('DELETE FROM areas WHERE id = $1', [servicio.id]))).toBe('23503');
  });

  it('el número de empleado es único por empresa sin distinguir mayúsculas; otra empresa puede repetirlo', async () => {
    const { sucursalA, sucursalB } = await crearDosSucursales(ds);
    const otraDeA = await crearSucursal(ds, { empresaId: sucursalA.empresaId });

    await crearEmpleado(ds, { sucursalId: sucursalA.id, numeroEmpleado: 'VW-10' });
    expect(await codigoDeError(crearEmpleado(ds, { sucursalId: otraDeA.id, numeroEmpleado: 'vw-10' }))).toBe('23505');
    await crearEmpleado(ds, { sucursalId: sucursalB.id, numeroEmpleado: 'VW-10' });
  });

  it('un usuario tiene a lo más una fila de empleado', async () => {
    const { sucursalA } = await crearDosSucursales(ds);
    const empleado = await crearEmpleado(ds, { sucursalId: sucursalA.id });
    const superusuario = await obtenerSuperusuario(ds);
    const segunda = await codigoDeError(
      ds.query(
        `INSERT INTO empleados (usuario_id, puesto_id, fecha_ingreso, creado_por) VALUES ($1, $2, '2026-01-01', $3)`,
        [empleado.id, empleado.puestoId, superusuario.id],
      ),
    );
    expect(segunda).toBe('23505');
  });

  it('un curso nace con duración 0, exige calificación de 0 a 100 y fecha de publicación si no es borrador', async () => {
    const superusuario = await obtenerSuperusuario(ds);
    const insertar = (duracion: number, calificacion: number, estado = 'BORRADOR', publicadoEn: Date | null = null) =>
      ds.query(
        `INSERT INTO cursos (titulo, duracion_horas, calificacion_minima, estado, publicado_en, creado_por)
         VALUES ('Curso', $1, $2, $3, $4, $5)`,
        [duracion, calificacion, estado, publicadoEn, superusuario.id],
      );
    expect(await codigoDeError(insertar(-1, 80))).toBe('23514');
    expect(await codigoDeError(insertar(2, 101))).toBe('23514');
    expect(await codigoDeError(insertar(2, 80, 'BORRADOR_X'))).toBe('23514');
    expect(await codigoDeError(insertar(2, 80, 'PUBLICADO'))).toBe('23514');
    await insertar(1.5, 80, 'PUBLICADO', new Date());

    const [nuevo] = await ds.query(
      `INSERT INTO cursos (titulo, calificacion_minima, creado_por) VALUES ('Sin videos', 80, $1) RETURNING duracion_horas`,
      [superusuario.id],
    );
    expect(Number(nuevo.duracion_horas)).toBe(0);
  });

  it('dos temas de un curso no comparten número de orden, y se borran con su curso', async () => {
    const superusuario = await obtenerSuperusuario(ds);
    const curso = await crearCurso(ds);
    const insertarTema = (orden: number) =>
      ds.query(`INSERT INTO temas (curso_id, titulo, orden, creado_por) VALUES ($1, 'Tema', $2, $3)`, [
        curso.id,
        orden,
        superusuario.id,
      ]);
    await insertarTema(1);
    expect(await codigoDeError(insertarTema(1))).toBe('23505');
    expect(await codigoDeError(insertarTema(0))).toBe('23514');

    await ds.query('DELETE FROM cursos WHERE id = $1', [curso.id]);
    const [{ total }] = await ds.query('SELECT count(*)::int AS total FROM temas WHERE curso_id = $1', [curso.id]);
    expect(total).toBe(0);
  });

  it('un material tiene exactamente una fuente: el enlace una URL, el artículo su texto y los demás un archivo', async () => {
    const superusuario = await obtenerSuperusuario(ds);
    const curso = await crearCurso(ds);
    const [tema] = await ds.query(`INSERT INTO temas (curso_id, titulo, orden, creado_por) VALUES ($1, 'Tema', 1, $2) RETURNING id`, [
      curso.id,
      superusuario.id,
    ]);
    const [archivo] = await ds.query(
      `INSERT INTO archivos (storage_key, nombre_original, mime_type, tamano_bytes, creado_por)
       VALUES ('materiales/2026/10/a.pdf', 'guia.pdf', 'application/pdf', 1024, $1) RETURNING id`,
      [superusuario.id],
    );
    let orden = 0;
    const insertar = (tipo: string, archivoId: string | null, url: string | null, contenido: string | null = null, segundos = 0) =>
      ds.query(
        `INSERT INTO materiales (tema_id, titulo, tipo, orden, archivo_id, url_externa, contenido, duracion_segundos, creado_por)
         VALUES ($1, 'Material', $2, $3, $4, $5, $6, $7, $8)`,
        [tema.id, tipo, ++orden, archivoId, url, contenido, segundos, superusuario.id],
      );
    expect(await codigoDeError(insertar('ENLACE', archivo.id, null))).toBe('23514');
    expect(await codigoDeError(insertar('PDF', null, 'https://ejemplo.com'))).toBe('23514');
    expect(await codigoDeError(insertar('PDF', archivo.id, 'https://ejemplo.com'))).toBe('23514');
    expect(await codigoDeError(insertar('PDF', archivo.id, null, 'Texto'))).toBe('23514');
    expect(await codigoDeError(insertar('ARTICULO', null, null))).toBe('23514');
    expect(await codigoDeError(insertar('ARTICULO', archivo.id, null, 'Texto'))).toBe('23514');
    expect(await codigoDeError(insertar('AUDIO', archivo.id, null))).toBe('23514');
    expect(await codigoDeError(insertar('VIDEO', archivo.id, null, null, -1))).toBe('23514');
    const [video] = await ds.query(
      `INSERT INTO archivos (storage_key, nombre_original, mime_type, tamano_bytes, creado_por)
       VALUES ('materiales/2026/10/v.mp4', 'v.mp4', 'video/mp4', 2048, $1) RETURNING id`,
      [superusuario.id],
    );
    await insertar('PDF', archivo.id, null);
    await insertar('ENLACE', null, 'https://ejemplo.com');
    await insertar('ENLACE', null, 'https://ejemplo.com/otro');
    await insertar('ARTICULO', null, null, 'Cómo recibir al cliente en el taller.');
    await insertar('VIDEO', video.id, null, null, 754);

    //un archivo vive en un solo material; varios sin archivo no chocan
    expect(await codigoDeError(insertar('VIDEO', archivo.id, null, null, 10))).toBe('23505');

    // El archivo de un material no se puede borrar mientras el material exista
    expect(await codigoDeError(ds.query('DELETE FROM archivos WHERE id = $1', [archivo.id]))).toBe('23503');
  });

  it('un archivo nace LISTO y solo acepta los estados de la compresión', async () => {
    const superusuario = await obtenerSuperusuario(ds);
    const [archivo] = await ds.query(
      `INSERT INTO archivos (storage_key, nombre_original, mime_type, tamano_bytes, creado_por)
       VALUES ('materiales/2026/10/v.mp4', 'video.mp4', 'video/mp4', 1024, $1) RETURNING id, estado`,
      [superusuario.id],
    );
    expect(archivo.estado).toBe('LISTO');
    expect(await codigoDeError(ds.query(`UPDATE archivos SET estado = 'PROCESANDO' WHERE id = $1`, [archivo.id]))).toBeUndefined();
    expect(await codigoDeError(ds.query(`UPDATE archivos SET estado = 'SUBIENDO' WHERE id = $1`, [archivo.id]))).toBe('23514');
  });

  it('una imagen vive en una sola página, y sus filas se van con la página', async () => {
    const superusuario = await obtenerSuperusuario(ds);
    const curso = await crearCurso(ds);
    const [tema] = await ds.query(`INSERT INTO temas (curso_id, titulo, orden, creado_por) VALUES ($1, 'T', 1, $2) RETURNING id`, [
      curso.id,
      superusuario.id,
    ]);
    const pagina = async (orden: number) =>
      (
        await ds.query(
          `INSERT INTO materiales (tema_id, tipo, titulo, contenido, orden, creado_por)
           VALUES ($1, 'ARTICULO', 'P', '<p>x</p>', $2, $3) RETURNING id`,
          [tema.id, orden, superusuario.id],
        )
      )[0].id as string;
    const [primera, segunda] = [await pagina(1), await pagina(2)];
    const [archivo] = await ds.query(
      `INSERT INTO archivos (storage_key, nombre_original, mime_type, tamano_bytes, creado_por)
       VALUES ('materiales/2026/10/i.webp', 'i.webp', 'image/webp', 10, $1) RETURNING id`,
      [superusuario.id],
    );
    const ligar = (materialId: string) =>
      ds.query(`INSERT INTO materiales_imagenes (material_id, archivo_id, creado_por) VALUES ($1, $2, $3)`, [
        materialId,
        archivo.id,
        superusuario.id,
      ]);

    await ligar(primera);
    expect(await codigoDeError(ligar(segunda))).toBe('23505');
    expect(await codigoDeError(ds.query('DELETE FROM archivos WHERE id = $1', [archivo.id]))).toBe('23503');
    await ds.query('DELETE FROM materiales WHERE id = $1', [primera]);
    expect(await ds.query('SELECT id FROM materiales_imagenes')).toEqual([]);
  });

  it('deja al curso sin portada si se borra su archivo', async () => {
    const superusuario = await obtenerSuperusuario(ds);
    const curso = await crearCurso(ds);
    const [archivo] = await ds.query(
      `INSERT INTO archivos (storage_key, nombre_original, mime_type, tamano_bytes, creado_por)
       VALUES ('portadas/2026/10/p.webp', 'portada.webp', 'image/webp', 1024, $1) RETURNING id`,
      [superusuario.id],
    );
    await ds.query('UPDATE cursos SET imagen_archivo_id = $1 WHERE id = $2', [archivo.id, curso.id]);
    await ds.query('DELETE FROM archivos WHERE id = $1', [archivo.id]);

    const [fila] = await ds.query('SELECT imagen_archivo_id FROM cursos WHERE id = $1', [curso.id]);
    expect(fila.imagen_archivo_id).toBeNull();
  });

  it('rechaza un rol que no existe', async () => {
    const superusuario = await obtenerSuperusuario(ds);
    const codigo = await codigoDeError(
      ds.query(`INSERT INTO usuarios (rol, password_hash, nombres, apellido_paterno, creado_por)
                VALUES ('INVITADO', 'x', 'A', 'B', $1)`, [superusuario.id]),
    );
    expect(codigo).toBe('23503');
  });

  it('deja al usuario sin foto si se borra su archivo', async () => {
    const admin = await crearAdministrador(ds);
    const [archivo] = await ds.query(
      `INSERT INTO archivos (storage_key, nombre_original, mime_type, tamano_bytes, creado_por)
       VALUES ('fotos/2026/10/a.webp', 'yo.webp', 'image/webp', 1024, $1) RETURNING id`,
      [admin.id],
    );
    await ds.query('UPDATE usuarios SET foto_archivo_id = $1 WHERE id = $2', [archivo.id, admin.id]);
    await ds.query('DELETE FROM archivos WHERE id = $1', [archivo.id]);

    const [usuario] = await ds.query('SELECT foto_archivo_id FROM usuarios WHERE id = $1', [admin.id]);
    expect(usuario.foto_archivo_id).toBeNull();
  });

  it('impide borrar a un usuario que creó otros registros, y una sucursal con empleados (auditoría)', async () => {
    const { sucursalA } = await crearDosSucursales(ds);
    await crearEmpleado(ds, { sucursalId: sucursalA.id });
    const superusuario = await obtenerSuperusuario(ds);
    expect(await codigoDeError(ds.query('DELETE FROM usuarios WHERE id = $1', [superusuario.id]))).toBe('23503');
    expect(await codigoDeError(ds.query('DELETE FROM sucursales WHERE id = $1', [sucursalA.id]))).toBe('23503');
  });

  it('los avisos solo aceptan sus cuatro tipos, y "por vencer" se guarda una sola vez por curso y usuario (migración 14)', async () => {
    const { sucursalA } = await crearDosSucursales(ds);
    const empleado = await crearEmpleado(ds, { sucursalId: sucursalA.id });
    const curso = await crearCurso(ds);
    const insertar = (tipo: string) =>
      ds.query(`INSERT INTO notificaciones (usuario_id, tipo, titulo, mensaje, curso_id) VALUES ($1, $2, 'T', 'M', $3)`, [empleado.id, tipo, curso.id]);

    expect(await codigoDeError(insertar('OTRO'))).toBe('23514');
    await insertar('CURSO_ASIGNADO');
    expect(await codigoDeError(insertar('CURSO_ASIGNADO'))).toBeUndefined();
    await insertar('CURSO_POR_VENCER');
    expect(await codigoDeError(insertar('CURSO_POR_VENCER'))).toBe('23505');
  });

  it('borrar el curso deja el aviso sin curso, y borrar el usuario borra sus avisos (migración 14)', async () => {
    const { sucursalA } = await crearDosSucursales(ds);
    const empleado = await crearEmpleado(ds, { sucursalId: sucursalA.id });
    const curso = await crearCurso(ds);
    await ds.query(`INSERT INTO notificaciones (usuario_id, tipo, titulo, mensaje, curso_id) VALUES ($1, 'CURSO_ASIGNADO', 'T', 'M', $2)`, [empleado.id, curso.id]);

    await ds.query(`DELETE FROM cursos WHERE id = $1`, [curso.id]);
    expect(await ds.query(`SELECT curso_id FROM notificaciones`)).toEqual([{ curso_id: null }]);
    await ds.query(`DELETE FROM empleados WHERE id = $1`, [empleado.empleadoId]);
    await ds.query(`DELETE FROM usuarios WHERE id = $1`, [empleado.id]);
    expect(await ds.query(`SELECT id FROM notificaciones`)).toEqual([]);
  });

  it('la migración 2 conserva los datos de la 1: prefijo provisional para las empresas y administradores sin empresa', async () => {
    const superusuario = await obtenerSuperusuario(ds);
    //vuelve al esquema de la migracion 1
    await revertirHasta(ds, 1);
    try {
      const [empresa] = await ds.query(`INSERT INTO empresas (nombre, creado_por) VALUES ('Agencia previa', $1) RETURNING id`, [
        superusuario.id,
      ]);
      await ds.query(
        `INSERT INTO usuarios (rol, empresa_id, username, password_hash, nombres, apellido_paterno, creado_por)
         VALUES ('ADMIN', $1, 'admin_previo', 'x', 'Admin', 'Previo', $2)`,
        [empresa.id, superusuario.id],
      );
    } finally {
      await ds.runMigrations();
    }

    const [empresa] = await ds.query(`SELECT prefijo_folio FROM empresas WHERE nombre = 'Agencia previa'`);
    //E001 es la empresa del superusuario, creada antes
    expect(empresa.prefijo_folio).toBe('E002');
    const [admin] = await ds.query(`SELECT sucursal_id, numero_empleado FROM usuarios WHERE nombres = 'Admin'`);
    expect(admin).toEqual({ sucursal_id: null, numero_empleado: null });
  });

  it('la migración 6 pasa el número y la empresa de empleados a usuarios; los administradores quedan sin número', async () => {
    const { sucursalA, empresaA } = await crearDosSucursales(ds);
    const puesto = await crearPuesto(ds);
    const superusuario = await obtenerSuperusuario(ds);
    //vuelve al esquema de la migracion 5
    await revertirHasta(ds, 5);
    let empleadoId = '';
    try {
      const [usuario] = await ds.query(
        `INSERT INTO usuarios (rol, sucursal_id, password_hash, nombres, apellido_paterno, creado_por)
         VALUES ('EMPLEADO', $1, 'x', 'Luis', 'Mora', $2) RETURNING id`,
        [sucursalA.id, superusuario.id],
      );
      empleadoId = usuario.id;
      await ds.query(
        `INSERT INTO empleados (usuario_id, empresa_id, numero_empleado, puesto_id, fecha_ingreso, creado_por)
         VALUES ($1, $2, 'VW-9', $3, '2026-01-15', $4)`,
        [usuario.id, empresaA.id, puesto.id, superusuario.id],
      );
    } finally {
      await ds.runMigrations();
    }

    const [empleado] = await ds.query(`SELECT empresa_id, numero_empleado FROM usuarios WHERE id = $1`, [empleadoId]);
    expect(empleado).toEqual({ empresa_id: empresaA.id, numero_empleado: 'VW-9' });
    const sinNumero = await ds.query(`SELECT rol FROM usuarios WHERE numero_empleado IS NULL ORDER BY rol`);
    expect(sinNumero.map((u: { rol: string }) => u.rol)).toEqual(['ADMIN', 'ADMIN', 'SUPERUSUARIO']);
  });

  describe('Migración 8: destinos, asignaciones y la vista v_cursos_asignados', () => {
    async function destino(cursoId: string, datos: Record<string, string | number | null>): Promise<string | undefined> {
      const superusuario = await obtenerSuperusuario(ds);
      const columnas = Object.keys(datos);
      return codigoDeError(
        ds.query(
          `INSERT INTO cursos_destinos (curso_id, creado_por, ${columnas.join(', ')})
           VALUES ($1, $2, ${columnas.map((_, i) => `$${i + 3}`).join(', ')})`,
          [cursoId, superusuario.id, ...Object.values(datos)],
        ),
      );
    }

    it('cada tipo lleva solo su columna, área o puesto pero no los dos, y nunca filtro en un empleado', async () => {
      const { empresaA, marca, sucursalA } = await crearDosSucursales(ds);
      const puesto = await crearPuesto(ds);
      const empleado = await crearEmpleado(ds, { sucursalId: sucursalA.id });
      const curso = await crearCurso(ds);

      expect(await destino(curso.id, { tipo: 'TODOS' })).toBeUndefined();
      expect(await destino(curso.id, { tipo: 'EMPRESA', empresa_id: empresaA.id })).toBeUndefined();
      expect(await destino(curso.id, { tipo: 'MARCA', marca_id: marca.id, puesto_id: puesto.id })).toBeUndefined();
      expect(await destino(curso.id, { tipo: 'SUCURSAL', sucursal_id: sucursalA.id, area_id: puesto.areaId })).toBeUndefined();
      expect(await destino(curso.id, { tipo: 'EMPLEADO', empleado_id: empleado.empleadoId })).toBeUndefined();

      expect(await destino(curso.id, { tipo: 'EMPRESA' })).toBe('23514');
      expect(await destino(curso.id, { tipo: 'TODOS', marca_id: marca.id })).toBe('23514');
      expect(await destino(curso.id, { tipo: 'MARCA', marca_id: marca.id, sucursal_id: sucursalA.id })).toBe('23514');
      expect(await destino(curso.id, { tipo: 'MARCA', marca_id: marca.id, area_id: puesto.areaId, puesto_id: puesto.id })).toBe('23514');
      expect(await destino(curso.id, { tipo: 'EMPLEADO', empleado_id: empleado.empleadoId, puesto_id: puesto.id })).toBe('23514');
      expect(await destino(curso.id, { tipo: 'OTRO' })).toBe('23514');
      expect(await destino(curso.id, { tipo: 'SUCURSAL', sucursal_id: sucursalA.id, dias_para_completar: 0 })).toBe('23514');
    });

    it('el mismo destino no se repite en un curso aunque sus columnas vacías sean NULL, ni con otros días', async () => {
      const { marca } = await crearDosSucursales(ds);
      const curso = await crearCurso(ds);
      const otro = await crearCurso(ds);

      expect(await destino(curso.id, { tipo: 'TODOS' })).toBeUndefined();
      expect(await destino(curso.id, { tipo: 'TODOS' })).toBe('23505');
      expect(await destino(curso.id, { tipo: 'MARCA', marca_id: marca.id, dias_para_completar: 30 })).toBeUndefined();
      expect(await destino(curso.id, { tipo: 'MARCA', marca_id: marca.id, dias_para_completar: 15 })).toBe('23505');
      expect(await destino(otro.id, { tipo: 'TODOS' })).toBeUndefined();
    });

    it('un empleado tiene una sola asignación por curso, y destinos y asignaciones se van con el curso', async () => {
      const { sucursalA } = await crearDosSucursales(ds);
      const empleado = await crearEmpleado(ds, { sucursalId: sucursalA.id });
      const curso = await crearCurso(ds);
      await destino(curso.id, { tipo: 'TODOS' });
      const asignar = () =>
        codigoDeError(
          ds.query(`INSERT INTO cursos_asignaciones (empleado_id, curso_id, asignado_en) VALUES ($1, $2, now())`, [
            empleado.empleadoId,
            curso.id,
          ]),
        );
      expect(await asignar()).toBeUndefined();
      expect(await asignar()).toBe('23505');

      await ds.query(`DELETE FROM cursos WHERE id = $1`, [curso.id]);
      const [{ total }] = await ds.query(
        `SELECT (SELECT count(*) FROM cursos_destinos) + (SELECT count(*) FROM cursos_asignaciones) AS total`,
      );
      expect(Number(total)).toBe(0);
    });

    it('la vista cruza a cada empleado con cada tipo de destino y su área o puesto', async () => {
      const { empresaA, marca, sucursalA, sucursalB } = await crearDosSucursales(ds);
      const otraMarca = await crearMarca(ds);
      const sucursalC = await crearSucursal(ds, { empresaId: empresaA.id, marcaId: otraMarca.id });
      const asesor = await crearPuesto(ds, { nombre: 'Asesor de servicio' });
      const vendedor = await crearPuesto(ds, { nombre: 'Vendedor' });
      const asesorA = await crearEmpleado(ds, { sucursalId: sucursalA.id, puestoId: asesor.id });
      const asesorB = await crearEmpleado(ds, { sucursalId: sucursalB.id, puestoId: asesor.id });
      const vendedorA = await crearEmpleado(ds, { sucursalId: sucursalA.id, puestoId: vendedor.id });
      const asesorC = await crearEmpleado(ds, { sucursalId: sucursalC.id, puestoId: asesor.id });

      const quienes = async (datos: Record<string, string>) => {
        const curso = await crearCurso(ds, { estado: 'PUBLICADO' });
        await destino(curso.id, datos);
        const filas: { empleado_id: string }[] = await ds.query(`SELECT empleado_id FROM v_cursos_asignados WHERE curso_id = $1`, [
          curso.id,
        ]);
        return filas.map((f) => f.empleado_id).sort();
      };
      const ids = (...empleados: { empleadoId: string }[]) => empleados.map((e) => e.empleadoId).sort();

      expect(await quienes({ tipo: 'TODOS' })).toEqual(ids(asesorA, asesorB, vendedorA, asesorC));
      expect(await quienes({ tipo: 'EMPRESA', empresa_id: empresaA.id })).toEqual(ids(asesorA, vendedorA, asesorC));
      expect(await quienes({ tipo: 'MARCA', marca_id: marca.id, puesto_id: asesor.id })).toEqual(ids(asesorA, asesorB));
      expect(await quienes({ tipo: 'SUCURSAL', sucursal_id: sucursalA.id })).toEqual(ids(asesorA, vendedorA));
      expect(await quienes({ tipo: 'SUCURSAL', sucursal_id: sucursalA.id, area_id: vendedor.areaId })).toEqual(ids(vendedorA));
      expect(await quienes({ tipo: 'EMPLEADO', empleado_id: asesorC.empleadoId })).toEqual(ids(asesorC));
    });

    it('la vista cuenta una vez el curso que llega por varios destinos y excluye borradores, bajas y sucursales o empresas inactivas', async () => {
      const { empresaB, marca, sucursalA, sucursalB } = await crearDosSucursales(ds);
      const empleadoA = await crearEmpleado(ds, { sucursalId: sucursalA.id });
      const empleadoB = await crearEmpleado(ds, { sucursalId: sucursalB.id });
      const deBaja = await crearEmpleado(ds, { sucursalId: sucursalA.id });
      await ds.query(`UPDATE usuarios SET activo = false WHERE id = $1`, [deBaja.id]);
      const publicado = await crearCurso(ds, { estado: 'PUBLICADO' });
      const borrador = await crearCurso(ds);
      await destino(publicado.id, { tipo: 'TODOS' });
      await destino(publicado.id, { tipo: 'MARCA', marca_id: marca.id });
      await destino(publicado.id, { tipo: 'EMPLEADO', empleado_id: empleadoA.empleadoId });
      await destino(borrador.id, { tipo: 'TODOS' });

      const filas = async () =>
        (await ds.query(`SELECT empleado_id, curso_id FROM v_cursos_asignados`)) as { empleado_id: string; curso_id: string }[];
      const iniciales = await filas();
      expect(iniciales.map((f) => f.empleado_id).sort()).toEqual([empleadoA.empleadoId, empleadoB.empleadoId].sort());
      expect(iniciales.every((f) => f.curso_id === publicado.id)).toBe(true);

      await ds.query(`UPDATE empresas SET activo = false WHERE id = $1`, [empresaB.id]);
      expect((await filas()).map((f) => f.empleado_id)).toEqual([empleadoA.empleadoId]);
      await ds.query(`UPDATE sucursales SET activo = false WHERE id = $1`, [sucursalA.id]);
      expect(await filas()).toEqual([]);
    });

    it('la vista trae la fecha de asignación y la fecha límite que vale: la fija del curso o la de la asignación', async () => {
      const { sucursalA } = await crearDosSucursales(ds);
      const empleado = await crearEmpleado(ds, { sucursalId: sucursalA.id });
      const conDias = await crearCurso(ds, { estado: 'PUBLICADO' });
      const fijo = await crearCurso(ds, { estado: 'PUBLICADO' });
      const sinFila = await crearCurso(ds, { estado: 'PUBLICADO' });
      await ds.query(`UPDATE cursos SET fecha_limite = '2026-12-31' WHERE id = $1`, [fijo.id]);
      for (const curso of [conDias, fijo, sinFila]) await destino(curso.id, { tipo: 'TODOS' });
      await ds.query(
        `INSERT INTO cursos_asignaciones (empleado_id, curso_id, asignado_en, fecha_limite)
         VALUES ($1, $2, '2026-10-01T12:00:00Z', '2026-10-31'), ($1, $3, '2026-10-01T12:00:00Z', NULL)`,
        [empleado.empleadoId, conDias.id, fijo.id],
      );

      const fila = async (cursoId: string) => {
        const [f] = await ds.query(
          `SELECT asignado_en IS NOT NULL AS con_fecha, to_char(fecha_limite, 'YYYY-MM-DD') AS fecha_limite
           FROM v_cursos_asignados WHERE curso_id = $1`,
          [cursoId],
        );
        return f;
      };
      expect(await fila(conDias.id)).toEqual({ con_fecha: true, fecha_limite: '2026-10-31' });
      expect(await fila(fijo.id)).toEqual({ con_fecha: true, fecha_limite: '2026-12-31' });
      //sin asignacion el curso se sigue viendo, solo sin fecha
      expect(await fila(sinFila.id)).toEqual({ con_fecha: false, fecha_limite: null });
    });
  });
  describe('Migración 9: evaluaciones, preguntas, opciones y progreso', () => {
    async function evaluacion(datos: Record<string, string | number | null>): Promise<string | undefined> {
      const superusuario = await obtenerSuperusuario(ds);
      const columnas = Object.keys(datos);
      return codigoDeError(
        ds.query(
          `INSERT INTO evaluaciones (titulo, creado_por, ${columnas.join(', ')})
           VALUES ('Evaluación', $1, ${columnas.map((_, i) => `$${i + 2}`).join(', ')})`,
          [superusuario.id, ...Object.values(datos)],
        ),
      );
    }

    async function temaDe(cursoId: string): Promise<string> {
      const superusuario = await obtenerSuperusuario(ds);
      const [tema] = await ds.query(`INSERT INTO temas (curso_id, titulo, orden, creado_por) VALUES ($1, 'Tema', 1, $2) RETURNING id`, [
        cursoId,
        superusuario.id,
      ]);
      return tema.id;
    }

    it('es de un tema o final del curso, nunca las dos ni ninguna, y una sola por curso y por tema', async () => {
      const curso = await crearCurso(ds);
      const temaId = await temaDe(curso.id);

      expect(await evaluacion({ curso_id: curso.id })).toBeUndefined();
      expect(await evaluacion({ tema_id: temaId })).toBeUndefined();
      expect(await evaluacion({ curso_id: curso.id })).toBe('23505');
      expect(await evaluacion({ tema_id: temaId })).toBe('23505');
      expect(await evaluacion({ curso_id: curso.id, tema_id: temaId })).toBe('23514');
      expect(await evaluacion({ instrucciones: 'Sin curso ni tema' })).toBe('23514');
    });

    it('tiempo, intentos y preguntas por intento son vacíos o mayores que cero', async () => {
      const curso = await crearCurso(ds);
      expect(await evaluacion({ curso_id: curso.id, tiempo_limite_minutos: 0 })).toBe('23514');
      expect(await evaluacion({ curso_id: curso.id, max_intentos: 0 })).toBe('23514');
      expect(await evaluacion({ curso_id: curso.id, preguntas_por_intento: 0 })).toBe('23514');
      expect(await evaluacion({ curso_id: curso.id, tiempo_limite_minutos: 30, max_intentos: 3, preguntas_por_intento: 10 })).toBeUndefined();
    });

    it('una pregunta es UNICA o MULTIPLE, sus opciones no repiten orden, y todo se va con su curso o su tema', async () => {
      const superusuario = await obtenerSuperusuario(ds);
      const curso = await crearCurso(ds);
      const temaId = await temaDe(curso.id);
      await evaluacion({ curso_id: curso.id });
      await evaluacion({ tema_id: temaId });
      const [final, deTema] = await ds.query(`SELECT id FROM evaluaciones ORDER BY tema_id NULLS FIRST`);
      const pregunta = (evaluacionId: string, tipo: string) =>
        ds.query(`INSERT INTO preguntas (evaluacion_id, tipo, enunciado, creado_por) VALUES ($1, $2, '¿?', $3) RETURNING id`, [
          evaluacionId,
          tipo,
          superusuario.id,
        ]);

      expect(await codigoDeError(pregunta(final.id, 'ABIERTA'))).toBe('23514');
      const [unica] = await pregunta(final.id, 'UNICA');
      await pregunta(deTema.id, 'MULTIPLE');
      const opcion = (orden: number) =>
        codigoDeError(ds.query(`INSERT INTO opciones (pregunta_id, texto, orden) VALUES ($1, 'Opción', $2)`, [unica.id, orden]));
      expect(await opcion(1)).toBeUndefined();
      expect(await opcion(1)).toBe('23505');
      expect(await opcion(0)).toBe('23514');

      await ds.query(`DELETE FROM temas WHERE id = $1`, [temaId]);
      expect(Number((await ds.query(`SELECT count(*) FROM evaluaciones`))[0].count)).toBe(1);
      await ds.query(`DELETE FROM cursos WHERE id = $1`, [curso.id]);
      const [{ total }] = await ds.query(
        `SELECT (SELECT count(*) FROM evaluaciones) + (SELECT count(*) FROM preguntas) + (SELECT count(*) FROM opciones) AS total`,
      );
      expect(Number(total)).toBe(0);
    });

    it('el progreso es una fila por empleado y material, con al menos una consulta y una posición de video no negativa, y conserva el material', async () => {
      const { sucursalA } = await crearDosSucursales(ds);
      const empleado = await crearEmpleado(ds, { sucursalId: sucursalA.id });
      const curso = await crearCurso(ds);
      await crearContenidoMinimo(ds, curso.id);
      const [material] = await ds.query(`SELECT id FROM materiales LIMIT 1`);
      const progreso = (consultas: number) =>
        codigoDeError(
          ds.query(
            `INSERT INTO progreso_materiales (empleado_id, material_id, primera_consulta_en, ultima_consulta_en, total_consultas)
             VALUES ($1, $2, now(), now(), $3)`,
            [empleado.empleadoId, material.id, consultas],
          ),
        );

      expect(await progreso(0)).toBe('23514');
      expect(await progreso(1)).toBeUndefined();
      expect(await progreso(2)).toBe('23505');
      const posicion = (segundos: number) =>
        codigoDeError(ds.query(`UPDATE progreso_materiales SET posicion_segundos = $1 WHERE material_id = $2`, [segundos, material.id]));
      expect(await posicion(-1)).toBe('23514');
      expect(await posicion(95)).toBeUndefined();
      expect(await codigoDeError(ds.query(`DELETE FROM materiales WHERE id = $1`, [material.id]))).toBe('23503');
    });
  });

  it('el asistente tiene una sola configuración y no se enciende sin proveedor ni modelo', async () => {
    const codigo = (sql: string) => codigoDeError(ds.query(sql));
    expect(await codigo(`INSERT INTO configuracion_asistente (id) VALUES (2)`)).toBe('23514');
    expect(await codigo(`UPDATE configuracion_asistente SET activo = true`)).toBe('23514');
    expect(await codigo(`UPDATE configuracion_asistente SET proveedor = 'OTRO'`)).toBe('23514');
    expect(await codigo(`UPDATE configuracion_asistente SET activo = true, proveedor = 'GROQ', modelo = 'm'`)).toBeUndefined();
  });

  it('borrar el curso conserva la conversación; borrar la conversación borra sus mensajes', async () => {
    const { adminA } = await crearDosSucursales(ds);
    const curso = await crearCurso(ds);
    const [{ id }] = await ds.query(`INSERT INTO asistente_conversaciones (usuario_id, curso_id) VALUES ($1, $2) RETURNING id`, [adminA.id, curso.id]);
    const mensaje = (autor: string) =>
      codigoDeError(ds.query(`INSERT INTO asistente_mensajes (conversacion_id, autor, contenido) VALUES ($1, $2, 'Hola')`, [id, autor]));
    expect(await mensaje('USUARIO')).toBeUndefined();
    expect(await mensaje('OTRO')).toBe('23514');

    await ds.query(`DELETE FROM cursos WHERE id = $1`, [curso.id]);
    expect((await ds.query(`SELECT curso_id FROM asistente_conversaciones`))[0].curso_id).toBeNull();
    await ds.query(`DELETE FROM asistente_conversaciones WHERE id = $1`, [id]);
    expect(await ds.query(`SELECT 1 FROM asistente_mensajes`)).toHaveLength(0);
  });
});
