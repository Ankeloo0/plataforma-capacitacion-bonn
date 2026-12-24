import { type DataSource, QueryFailedError } from 'typeorm';
import { crearDataSourcePruebas, limpiarBase } from './e2e/base-de-datos.js';
import { crearAdministrador, crearContenidoMinimo, crearCurso, crearDosSucursales, crearEmpleado, obtenerSuperusuario, PUESTOS } from './e2e/fabricas.js';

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

// Las reglas criticas las protege la base aunque el codigo fallara
describe('Migraciones: restricciones de la base', () => {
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

  it('una fila por persona de SAB, sin marca de superusuario: esa se lee de SAB', async () => {
    const superusuario = await obtenerSuperusuario(ds);
    expect(await codigoDeError(ds.query(`INSERT INTO usuarios (sab_usuario_id) VALUES ($1)`, [superusuario.sabUsuarioId]))).toBe('23505');
    const columnas: { column_name: string }[] = await ds.query(`SELECT column_name FROM information_schema.columns WHERE table_name = 'usuarios'`);
    expect(columnas.map((c) => c.column_name)).not.toContain('es_superusuario');
    const [{ hay }]: { hay: boolean }[] = await ds.query(`SELECT EXISTS (SELECT 1 FROM pg_indexes WHERE indexname = 'uq_usuarios_un_superusuario') AS hay`);
    expect(hay).toBe(false);
  });

  it('el prefijo del folio es único y de 2 a 6 mayúsculas o dígitos', async () => {
    const { id } = await obtenerSuperusuario(ds);
    const empresa = (sabEmpresaId: number, prefijo: string) =>
      codigoDeError(ds.query(`INSERT INTO empresas (sab_empresa_id, prefijo_folio, creado_por) VALUES ($1, $2, $3)`, [sabEmpresaId, prefijo, id]));
    expect(await empresa(1, 'GB')).toBeUndefined();
    expect(await empresa(2, 'GB')).toBe('23505');
    expect(await empresa(1, 'GC')).toBe('23505');
    expect(await empresa(2, 'gb')).toBe('23514');
    expect(await empresa(2, 'G')).toBe('23514');
  });

  it('rechaza permisos fuera del catálogo y casillas repetidas', async () => {
    const { adminA } = await crearDosSucursales(ds);
    const superusuario = await obtenerSuperusuario(ds);
    const insertarPermiso = (permiso: string) =>
      ds.query(`INSERT INTO usuarios_permisos (usuario_id, permiso, creado_por) VALUES ($1, $2, $3)`, [adminA.id, permiso, superusuario.id]);
    expect(await codigoDeError(insertarPermiso('HACER_TODO'))).toBe('23514');
    expect(await codigoDeError(insertarPermiso('REPORTES_VER'))).toBe('23505');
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

  it('impide borrar a un usuario que creó otros registros (auditoría)', async () => {
    const superusuario = await obtenerSuperusuario(ds);
    await crearCurso(ds);
    expect(await codigoDeError(ds.query('DELETE FROM usuarios WHERE id = $1', [superusuario.id]))).toBe('23503');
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
    await ds.query(`DELETE FROM usuarios WHERE id = $1`, [empleado.id]);
    expect(await ds.query(`SELECT id FROM notificaciones`)).toEqual([]);
  });

  describe('Destinos y asignaciones', () => {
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
      const puesto = PUESTOS.asesor;
      const empleado = await crearEmpleado(ds, { sucursalId: sucursalA.id });
      const curso = await crearCurso(ds);

      expect(await destino(curso.id, { tipo: 'TODOS' })).toBeUndefined();
      expect(await destino(curso.id, { tipo: 'EMPRESA', sab_empresa_id: empresaA.id })).toBeUndefined();
      expect(await destino(curso.id, { tipo: 'MARCA', sab_marca_id: marca.id, sab_puesto_id: puesto.id })).toBeUndefined();
      expect(await destino(curso.id, { tipo: 'SUCURSAL', sab_sucursal_id: sucursalA.id, sab_departamento_id: puesto.areaId })).toBeUndefined();
      expect(await destino(curso.id, { tipo: 'EMPLEADO', empleado_id: empleado.id })).toBeUndefined();

      expect(await destino(curso.id, { tipo: 'EMPRESA' })).toBe('23514');
      expect(await destino(curso.id, { tipo: 'TODOS', sab_marca_id: marca.id })).toBe('23514');
      expect(await destino(curso.id, { tipo: 'MARCA', sab_marca_id: marca.id, sab_sucursal_id: sucursalA.id })).toBe('23514');
      expect(await destino(curso.id, { tipo: 'MARCA', sab_marca_id: marca.id, sab_departamento_id: puesto.areaId, sab_puesto_id: puesto.id })).toBe('23514');
      expect(await destino(curso.id, { tipo: 'EMPLEADO', empleado_id: empleado.id, sab_puesto_id: puesto.id })).toBe('23514');
      expect(await destino(curso.id, { tipo: 'OTRO' })).toBe('23514');
      expect(await destino(curso.id, { tipo: 'SUCURSAL', sab_sucursal_id: sucursalA.id, dias_para_completar: 0 })).toBe('23514');
    });

    it('el mismo destino no se repite en un curso aunque sus columnas vacías sean NULL, ni con otros días', async () => {
      const { marca } = await crearDosSucursales(ds);
      const curso = await crearCurso(ds);
      const otro = await crearCurso(ds);

      expect(await destino(curso.id, { tipo: 'TODOS' })).toBeUndefined();
      expect(await destino(curso.id, { tipo: 'TODOS' })).toBe('23505');
      expect(await destino(curso.id, { tipo: 'MARCA', sab_marca_id: marca.id, dias_para_completar: 30 })).toBeUndefined();
      expect(await destino(curso.id, { tipo: 'MARCA', sab_marca_id: marca.id, dias_para_completar: 15 })).toBe('23505');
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
            empleado.id,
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
            [empleado.id, material.id, consultas],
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
