import request from 'supertest';
import { crearAppE2e, type AppE2e } from './e2e/app.js';
import { limpiarBase } from './e2e/base-de-datos.js';
import { crearCurso, crearDosSucursales, crearEmpleado, crearEvaluacionFinal, obtenerSuperusuario } from './e2e/fabricas.js';
import { iniciarSesion } from './e2e/sesion.js';

describe('Avance y desbloqueo de temas', () => {
  let e2e: AppE2e;
  let superCookie: string;
  const http = () => request(e2e.app.getHttpServer());

  beforeAll(async () => {
    e2e = await crearAppE2e();
  });

  beforeEach(async () => {
    await limpiarBase(e2e.dataSource);
    superCookie = await iniciarSesion(e2e.app, await obtenerSuperusuario(e2e.dataSource));
  });

  afterAll(async () => {
    await limpiarBase(e2e.dataSource);
    await e2e.app.close();
  });

  //tema 1 con dos enlaces, tema 2 con uno y la final con una pregunta, publicado para todos
  async function cursoConDosTemas() {
    const superusuario = await obtenerSuperusuario(e2e.dataSource);
    const curso = await crearCurso(e2e.dataSource, { titulo: 'Recepción del vehículo' });
    const tema = async (titulo: string, orden: number) =>
      (
        await e2e.dataSource.query(`INSERT INTO temas (curso_id, titulo, orden, creado_por) VALUES ($1, $2, $3, $4) RETURNING id`, [
          curso.id,
          titulo,
          orden,
          superusuario.id,
        ])
      )[0].id as string;
    const material = async (temaId: string, titulo: string, orden: number) =>
      (
        await e2e.dataSource.query(
          `INSERT INTO materiales (tema_id, titulo, tipo, orden, url_externa, creado_por)
           VALUES ($1, $2, 'ENLACE', $3, 'https://example.com', $4) RETURNING id`,
          [temaId, titulo, orden, superusuario.id],
        )
      )[0].id as string;
    const t1 = await tema('Bienvenida', 1);
    const t2 = await tema('Diagnóstico', 2);
    const m1 = await material(t1, 'Guía', 1);
    const m2 = await material(t1, 'Video', 2);
    const m3 = await material(t2, 'Checklist', 1);
    await crearEvaluacionFinal(e2e.dataSource, curso.id);
    await http().post(`/api/v1/cursos/${curso.id}/destinos`).set('Cookie', superCookie).send({ tipo: 'TODOS' }).expect(201);
    await http().post(`/api/v1/cursos/${curso.id}/publicar`).set('Cookie', superCookie).expect(200);
    return { cursoId: curso.id, t1, t2, m1, m2, m3 };
  }

  async function empleadoConSesion() {
    const { sucursalA } = await crearDosSucursales(e2e.dataSource);
    const empleado = await crearEmpleado(e2e.dataSource, { sucursalId: sucursalA.id });
    return { empleado, cookie: await iniciarSesion(e2e.app, empleado) };
  }

  const consultar = (cookie: string, materialId: string) => http().post(`/api/v1/mis-cursos/materiales/${materialId}/consulta`).set('Cookie', cookie);
  const completar = (cookie: string, materialId: string) => http().post(`/api/v1/mis-cursos/materiales/${materialId}/completar`).set('Cookie', cookie);
  const detalle = async (cookie: string, cursoId: string) => (await http().get(`/api/v1/mis-cursos/${cursoId}`).set('Cookie', cookie).expect(200)).body;
  const estados = (curso: { contenido: { estado: string }[] }) => curso.contenido.map((t) => t.estado);

  it('el empleado completa el tema 1, el tema 2 se desbloquea y la barra de avance cambia', async () => {
    const { cursoId, m1, m2, m3 } = await cursoConDosTemas();
    const { cookie } = await empleadoConSesion();

    const inicial = await detalle(cookie, cursoId);
    expect(inicial).toMatchObject({ avance: 0, estado: 'NO_INICIADO', temasCompletados: 0 });
    expect(estados(inicial)).toEqual(['DISPONIBLE', 'BLOQUEADO']);
    expect(inicial.contenido[0].materiales.map((m: { completado: boolean }) => m.completado)).toEqual([false, false]);

    //el tema 2 no se abre todavia, aunque se llame a la API directo
    expect((await consultar(cookie, m3).expect(422)).body.code).toBe('TEMA_BLOQUEADO');
    expect((await completar(cookie, m3).expect(422)).body.code).toBe('TEMA_BLOQUEADO');

    await consultar(cookie, m1).expect(204);
    await completar(cookie, m1).expect(204);
    //3 materiales y la evaluacion final: 1 de 4
    expect(await detalle(cookie, cursoId)).toMatchObject({ avance: 25, estado: 'EN_PROCESO' });

    await completar(cookie, m2).expect(204);
    const conTema1 = await detalle(cookie, cursoId);
    expect(estados(conTema1)).toEqual(['COMPLETADO', 'DISPONIBLE']);
    expect(conTema1).toMatchObject({ avance: 50, temasCompletados: 1 });

    await completar(cookie, m3).expect(204);
    //sin aprobar la final no llega al 100 %
    const casi = await detalle(cookie, cursoId);
    expect(estados(casi)).toEqual(['COMPLETADO', 'COMPLETADO']);
    expect(casi).toMatchObject({ avance: 75, temasCompletados: 2 });

    const [lista] = (await http().get('/api/v1/mis-cursos').set('Cookie', cookie).expect(200)).body.data;
    expect(lista).toMatchObject({ id: cursoId, avance: 75, estado: 'EN_PROCESO', temas: 2, temasCompletados: 2 });
  });

  it('dentro del tema los materiales se abren uno tras otro', async () => {
    const { cursoId, m1, m2 } = await cursoConDosTemas();
    const { cookie } = await empleadoConSesion();

    const bloqueados = async () =>
      (await detalle(cookie, cursoId)).contenido[0].materiales.map((m: { bloqueado: boolean }) => m.bloqueado);
    expect(await bloqueados()).toEqual([false, true]);
    expect((await consultar(cookie, m2).expect(422)).body.code).toBe('MATERIAL_BLOQUEADO');
    expect((await completar(cookie, m2).expect(422)).body.code).toBe('MATERIAL_BLOQUEADO');

    await completar(cookie, m1).expect(204);
    expect(await bloqueados()).toEqual([false, false]);
    await completar(cookie, m2).expect(204);
  });

  it('registra la primera consulta, la última y el total; completar dos veces no cambia la fecha', async () => {
    const { m1 } = await cursoConDosTemas();
    const { empleado, cookie } = await empleadoConSesion();

    await consultar(cookie, m1).expect(204);
    await consultar(cookie, m1).expect(204);
    await completar(cookie, m1).expect(204);
    const [antes] = await e2e.dataSource.query(`SELECT * FROM progreso_materiales WHERE empleado_id = $1`, [empleado.empleadoId]);
    expect(antes.total_consultas).toBe(2);
    expect(antes.ultima_consulta_en.getTime()).toBeGreaterThanOrEqual(antes.primera_consulta_en.getTime());
    expect(antes.completado_en).not.toBeNull();

    await completar(cookie, m1).expect(204);
    const [despues] = await e2e.dataSource.query(`SELECT completado_en FROM progreso_materiales WHERE empleado_id = $1`, [empleado.empleadoId]);
    expect(despues.completado_en).toEqual(antes.completado_en);
  });

  it('hasta los intentos, la evaluación de un tema no bloquea el siguiente, pero sí cuenta en el avance', async () => {
    const { cursoId, t1, m1, m2 } = await cursoConDosTemas();
    const superusuario = await obtenerSuperusuario(e2e.dataSource);
    const [evaluacion] = await e2e.dataSource.query(
      `INSERT INTO evaluaciones (tema_id, titulo, creado_por) VALUES ($1, 'Repaso', $2) RETURNING id`,
      [t1, superusuario.id],
    );
    const { cookie } = await empleadoConSesion();

    await completar(cookie, m1).expect(204);
    await completar(cookie, m2).expect(204);
    //sin preguntas activas no cuenta: 2 de 4
    expect(await detalle(cookie, cursoId)).toMatchObject({ avance: 50 });

    await e2e.dataSource.query(`INSERT INTO preguntas (evaluacion_id, tipo, enunciado, creado_por) VALUES ($1, 'UNICA', '¿?', $2)`, [
      evaluacion.id,
      superusuario.id,
    ]);
    const conEvaluacion = await detalle(cookie, cursoId);
    expect(estados(conEvaluacion)).toEqual(['COMPLETADO', 'DISPONIBLE']);
    expect(conEvaluacion.avance).toBe(40);
  });

  it('el filtro "En proceso" trae los cursos con avance que no han vencido', async () => {
    const { cursoId, m1 } = await cursoConDosTemas();
    const otro = await cursoConDosTemas();
    const { cookie } = await empleadoConSesion();
    const ids = async (query: Record<string, string>) =>
      (await http().get('/api/v1/mis-cursos').query(query).set('Cookie', cookie).expect(200)).body.data.map((c: { id: string }) => c.id);

    expect(await ids({ enProceso: 'true' })).toEqual([]);
    await completar(cookie, m1).expect(204);
    expect(await ids({ enProceso: 'true' })).toEqual([cursoId]);

    await completar(cookie, otro.m1).expect(204);
    await e2e.dataSource.query(`UPDATE cursos SET fecha_limite = (now() AT TIME ZONE 'America/Mexico_City')::date - 1 WHERE id = $1`, [otro.cursoId]);
    expect(await ids({ enProceso: 'true' })).toEqual([cursoId]);
    const vencido = (await http().get('/api/v1/mis-cursos').set('Cookie', cookie).expect(200)).body.data.find(
      (c: { id: string }) => c.id === otro.cursoId,
    );
    expect(vencido).toMatchObject({ estado: 'VENCIDO', avance: 25 });
  });

  it('un material oculto no cuenta ni se registra, y uno de un curso ajeno responde 404', async () => {
    const { cursoId, m2 } = await cursoConDosTemas();
    const { cookie } = await empleadoConSesion();
    await e2e.dataSource.query(`UPDATE materiales SET activo = false WHERE id = $1`, [m2]);

    expect((await consultar(cookie, m2).expect(404)).body.code).toBe('MATERIAL_NO_ENCONTRADO');
    //2 materiales visibles y la final
    expect((await detalle(cookie, cursoId)).contenido[0].materiales).toHaveLength(1);

    const ajeno = await crearCurso(e2e.dataSource);
    const superusuario = await obtenerSuperusuario(e2e.dataSource);
    const [tema] = await e2e.dataSource.query(`INSERT INTO temas (curso_id, titulo, orden, creado_por) VALUES ($1, 'T', 1, $2) RETURNING id`, [
      ajeno.id,
      superusuario.id,
    ]);
    const [material] = await e2e.dataSource.query(
      `INSERT INTO materiales (tema_id, titulo, tipo, orden, url_externa, creado_por) VALUES ($1, 'M', 'ENLACE', 1, 'https://example.com', $2) RETURNING id`,
      [tema.id, superusuario.id],
    );
    await completar(cookie, material.id).expect(404);
    await completar(cookie, '00000000-0000-0000-0000-000000000000').expect(404);
  });

  it('un tema o material que algún empleado ya consultó no se elimina: se oculta', async () => {
    const { t1, t2, m1, m3 } = await cursoConDosTemas();
    const { cookie } = await empleadoConSesion();
    await consultar(cookie, m1).expect(204);

    expect((await http().delete(`/api/v1/materiales/${m1}`).set('Cookie', superCookie).expect(409)).body.code).toBe('CONTENIDO_CON_AVANCE');
    expect((await http().delete(`/api/v1/temas/${t1}`).set('Cookie', superCookie).expect(409)).body.code).toBe('CONTENIDO_CON_AVANCE');
    await http().post(`/api/v1/materiales/${m1}/ocultar`).set('Cookie', superCookie).expect(200);

    //sin consultas, se elimina como siempre
    await http().delete(`/api/v1/materiales/${m3}`).set('Cookie', superCookie).expect(204);
    await http().delete(`/api/v1/temas/${t2}`).set('Cookie', superCookie).expect(204);
  });

  it('solo el empleado registra avance (403 para el superusuario)', async () => {
    const { m1 } = await cursoConDosTemas();
    await consultar(superCookie, m1).expect(403);
  });

  describe('Continuar un video donde se quedó', () => {
    const guardarPosicion = (cookie: string, materialId: string, segundos: unknown) =>
      http().put(`/api/v1/mis-cursos/materiales/${materialId}/posicion`).set('Cookie', cookie).send({ segundos });
    const posiciones = (curso: { contenido: { materiales: { posicionSegundos: number | null }[] }[] }) =>
      curso.contenido.flatMap((t) => t.materiales.map((m) => m.posicionSegundos));

    //el segundo material del tema 1 pasa a ser un video
    async function conVideo() {
      const curso = await cursoConDosTemas();
      const superusuario = await obtenerSuperusuario(e2e.dataSource);
      const [archivo] = await e2e.dataSource.query(
        `INSERT INTO archivos (storage_key, nombre_original, mime_type, tamano_bytes, creado_por)
         VALUES ('materiales/video.mp4', 'video.mp4', 'video/mp4', 1000, $1) RETURNING id`,
        [superusuario.id],
      );
      await e2e.dataSource.query(`UPDATE materiales SET tipo = 'VIDEO', archivo_id = $1, url_externa = NULL WHERE id = $2`, [
        archivo.id,
        curso.m2,
      ]);
      return curso;
    }

    it('guarda el segundo donde se quedó, lo reemplaza al seguir viendo y lo devuelve solo a ese empleado', async () => {
      const { cursoId, m1, m2 } = await conVideo();
      const { cookie } = await empleadoConSesion();
      await completar(cookie, m1).expect(204);

      expect(posiciones(await detalle(cookie, cursoId))).toEqual([null, null, null]);
      await guardarPosicion(cookie, m2, 95).expect(204);
      expect(posiciones(await detalle(cookie, cursoId))).toEqual([null, 95, null]);
      await guardarPosicion(cookie, m2, 120).expect(204);
      expect(posiciones(await detalle(cookie, cursoId))).toEqual([null, 120, null]);
      //guardar la posicion no lo completa
      expect((await detalle(cookie, cursoId)).contenido[0].materiales[1].completado).toBe(false);

      const { cookie: otro } = await empleadoConSesion();
      expect(posiciones(await detalle(otro, cursoId))).toEqual([null, null, null]);
    });

    it('solo en videos desbloqueados y con segundos válidos', async () => {
      const { m1, m2, m3 } = await conVideo();
      const { cookie } = await empleadoConSesion();

      expect((await guardarPosicion(cookie, m2, 10).expect(422)).body.code).toBe('MATERIAL_BLOQUEADO');
      expect((await guardarPosicion(cookie, m3, 10).expect(422)).body.code).toBe('TEMA_BLOQUEADO');
      expect((await guardarPosicion(cookie, m1, 10).expect(422)).body.code).toBe('MATERIAL_NO_ES_VIDEO');
      await completar(cookie, m1).expect(204);
      for (const segundos of [-1, 1.5, 'diez', undefined]) await guardarPosicion(cookie, m2, segundos).expect(400);
      await guardarPosicion(superCookie, m2, 10).expect(403);
    });
  });
});
