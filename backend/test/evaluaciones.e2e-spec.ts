import request from 'supertest';
import { PERMISOS } from '../src/common/constants/permisos.js';
import { crearAppE2e, type AppE2e } from './e2e/app.js';
import { limpiarBase } from './e2e/base-de-datos.js';
import { crearAdministrador, crearCurso, crearDosSucursales, crearEmpleado, obtenerSuperusuario } from './e2e/fabricas.js';
import { iniciarSesion } from './e2e/sesion.js';

describe('Evaluaciones', () => {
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

  //curso del superusuario con un tema con un enlace, sin evaluaciones
  async function cursoConTema(cookie = superCookie) {
    const curso = await http()
      .post('/api/v1/cursos')
      .set('Cookie', cookie)
      .send({ titulo: 'Recepción del vehículo', esObligatorio: true, calificacionMinima: 80 })
      .expect(201);
    const tema = await http().post(`/api/v1/cursos/${curso.body.id}/temas`).set('Cookie', cookie).send({ titulo: 'Bienvenida' }).expect(201);
    await http()
      .post(`/api/v1/temas/${tema.body.id}/materiales`)
      .set('Cookie', cookie)
      .send({ tipo: 'ENLACE', titulo: 'Manual', urlExterna: 'https://www.vw.com.mx/manual' })
      .expect(201);
    return { cursoId: curso.body.id as string, temaId: tema.body.id as string };
  }

  const crearFinal = (cursoId: string, datos: Record<string, unknown> = {}, cookie = superCookie) =>
    http()
      .post(`/api/v1/cursos/${cursoId}/evaluacion-final`)
      .set('Cookie', cookie)
      .send({ titulo: 'Evaluación final', ...datos });

  const crearDeTema = (temaId: string, datos: Record<string, unknown> = {}, cookie = superCookie) =>
    http()
      .post(`/api/v1/temas/${temaId}/evaluacion`)
      .set('Cookie', cookie)
      .send({ titulo: 'Repaso', ...datos });

  const unica = { tipo: 'UNICA', enunciado: '¿Qué se revisa primero al recibir un vehículo?', opciones: [
    { texto: 'Los niveles de aceite', esCorrecta: false },
    { texto: 'El estado de la carrocería con el cliente', esCorrecta: true },
    { texto: 'La presión de las llantas', esCorrecta: false },
  ] };
  const multiple = { tipo: 'MULTIPLE', enunciado: 'Selecciona los documentos de la orden de servicio', opciones: [
    { texto: 'Inventario del vehículo', esCorrecta: true },
    { texto: 'Firma del cliente', esCorrecta: true },
    { texto: 'Factura de compra', esCorrecta: false },
  ] };

  const agregarPregunta = (evaluacionId: string, datos: Record<string, unknown> = unica, cookie = superCookie) =>
    http().post(`/api/v1/evaluaciones/${evaluacionId}/preguntas`).set('Cookie', cookie).send(datos);

  const publicar = (cursoId: string) => http().post(`/api/v1/cursos/${cursoId}/publicar`).set('Cookie', superCookie);

  it('crea la evaluación de un tema y la final con preguntas de los dos tipos; sin final no se publica', async () => {
    const { cursoId, temaId } = await cursoConTema();

    const sinFinal = await publicar(cursoId).expect(422);
    expect(sinFinal.body).toMatchObject({ code: 'CURSO_INCOMPLETO', message: 'Agrega la evaluación final del curso antes de publicarlo.' });

    const deTema = await crearDeTema(temaId, { instrucciones: 'Responde con lo visto en el tema.', maxIntentos: 3 }).expect(201);
    expect(deTema.body).toMatchObject({
      cursoId,
      temaId,
      titulo: 'Repaso',
      instrucciones: 'Responde con lo visto en el tema.',
      tiempoLimiteMinutos: null,
      maxIntentos: 3,
      preguntasPorIntento: null,
      preguntasActivas: 0,
      preguntas: [],
    });
    const final = await crearFinal(cursoId, { tiempoLimiteMinutos: 20 }).expect(201);
    expect(final.body).toMatchObject({ cursoId, temaId: null, tiempoLimiteMinutos: 20, maxIntentos: null });

    const pregunta = await agregarPregunta(deTema.body.id, unica).expect(201);
    expect(pregunta.body).toMatchObject({
      tipo: 'UNICA',
      activo: true,
      opciones: [
        { texto: 'Los niveles de aceite', esCorrecta: false },
        { texto: 'El estado de la carrocería con el cliente', esCorrecta: true },
        { texto: 'La presión de las llantas', esCorrecta: false },
      ],
    });
    await agregarPregunta(final.body.id, unica).expect(201);
    await agregarPregunta(final.body.id, multiple).expect(201);

    const lista = await http().get(`/api/v1/cursos/${cursoId}/evaluaciones`).set('Cookie', superCookie).expect(200);
    expect(lista.body).toEqual([
      expect.objectContaining({ id: deTema.body.id, temaId, preguntasActivas: 1 }),
      expect.objectContaining({ id: final.body.id, temaId: null, preguntasActivas: 2 }),
    ]);

    const detalle = await http().get(`/api/v1/evaluaciones/${final.body.id}`).set('Cookie', superCookie).expect(200);
    expect(detalle.body.preguntas.map((p: { tipo: string }) => p.tipo)).toEqual(['UNICA', 'MULTIPLE']);

    await publicar(cursoId).expect(200);
  });

  it('valida cada pregunta al guardarla', async () => {
    const { cursoId } = await cursoConTema();
    const final = await crearFinal(cursoId).expect(201);

    const dosCorrectas = await agregarPregunta(final.body.id, {
      ...unica,
      opciones: unica.opciones.map((o) => ({ ...o, esCorrecta: true })),
    }).expect(400);
    expect(dosCorrectas.body).toMatchObject({ code: 'PREGUNTA_INVALIDA', message: expect.stringContaining('exactamente una') });

    const sinCorrectas = await agregarPregunta(final.body.id, {
      ...multiple,
      opciones: multiple.opciones.map((o) => ({ ...o, esCorrecta: false })),
    }).expect(400);
    expect(sinCorrectas.body.code).toBe('PREGUNTA_INVALIDA');

    await agregarPregunta(final.body.id, { ...unica, opciones: [unica.opciones[1]] }).expect(400);
    await agregarPregunta(final.body.id, { ...unica, tipo: 'ABIERTA' }).expect(400);
    const once = Array.from({ length: 11 }, (_, i) => ({ texto: `Opción ${i}`, esCorrecta: i === 0 }));
    await agregarPregunta(final.body.id, { ...unica, opciones: once }).expect(400);

    expect((await http().get(`/api/v1/evaluaciones/${final.body.id}`).set('Cookie', superCookie).expect(200)).body.preguntas).toEqual([]);
  });

  it('una sola final por curso y una sola evaluación por tema: 409', async () => {
    const { cursoId, temaId } = await cursoConTema();
    await crearFinal(cursoId).expect(201);
    expect((await crearFinal(cursoId).expect(409)).body.code).toBe('EVALUACION_FINAL_DUPLICADA');
    await crearDeTema(temaId).expect(201);
    expect((await crearDeTema(temaId).expect(409)).body.code).toBe('EVALUACION_TEMA_DUPLICADA');
  });

  it('editar una pregunta reemplaza sus opciones; con un actualizadoEn viejo responde 409', async () => {
    const { cursoId } = await cursoConTema();
    const final = await crearFinal(cursoId).expect(201);
    const pregunta = await agregarPregunta(final.body.id).expect(201);

    const editada = await http()
      .patch(`/api/v1/preguntas/${pregunta.body.id}`)
      .set('Cookie', superCookie)
      .send({ ...multiple, actualizadoEn: pregunta.body.actualizadoEn })
      .expect(200);
    expect(editada.body).toMatchObject({ tipo: 'MULTIPLE', enunciado: multiple.enunciado });
    expect(editada.body.opciones.map((o: { texto: string }) => o.texto)).toEqual(multiple.opciones.map((o) => o.texto));
    const [{ total }] = await e2e.dataSource.query(`SELECT count(*)::int AS total FROM opciones`);
    expect(total).toBe(3);

    const vieja = await http()
      .patch(`/api/v1/preguntas/${pregunta.body.id}`)
      .set('Cookie', superCookie)
      .send({ ...unica, actualizadoEn: pregunta.body.actualizadoEn })
      .expect(409);
    expect(vieja.body.code).toBe('CURSO_MODIFICADO');

    const evaluacion = await http()
      .patch(`/api/v1/evaluaciones/${final.body.id}`)
      .set('Cookie', superCookie)
      .send({ titulo: 'Examen final', maxIntentos: 2, actualizadoEn: final.body.actualizadoEn })
      .expect(200);
    expect(evaluacion.body).toMatchObject({ titulo: 'Examen final', maxIntentos: 2, preguntasActivas: 1 });
    await http()
      .patch(`/api/v1/evaluaciones/${final.body.id}`)
      .set('Cookie', superCookie)
      .send({ titulo: 'Otro', actualizadoEn: final.body.actualizadoEn })
      .expect(409);
  });

  it('para publicar, cada evaluación de un tema visible necesita preguntas, y no menos de las que pide por intento', async () => {
    const { cursoId, temaId } = await cursoConTema();
    const final = await crearFinal(cursoId, { preguntasPorIntento: 2 }).expect(201);
    await agregarPregunta(final.body.id).expect(201);
    await crearDeTema(temaId, { titulo: 'Repaso de bienvenida' }).expect(201);

    const respuesta = await publicar(cursoId).expect(422);
    expect(respuesta.body).toMatchObject({
      code: 'CURSO_INCOMPLETO',
      message:
        'Revisa las evaluaciones: "Repaso de bienvenida" no tiene preguntas activas; "Evaluación final" pide 2 preguntas por intento y tiene 1.',
    });

    await agregarPregunta(final.body.id, multiple).expect(201);
    //la evaluacion de un tema oculto no cuenta
    const otro = await http().post(`/api/v1/cursos/${cursoId}/temas`).set('Cookie', superCookie).send({ titulo: 'Diagnóstico' }).expect(201);
    await http()
      .post(`/api/v1/temas/${otro.body.id}/materiales`)
      .set('Cookie', superCookie)
      .send({ tipo: 'ENLACE', titulo: 'Guía', urlExterna: 'https://www.vw.com.mx/guia' })
      .expect(201);
    await http().post(`/api/v1/temas/${temaId}/ocultar`).set('Cookie', superCookie).expect(200);
    await publicar(cursoId).expect(200);
  });

  describe('en un curso publicado', () => {
    async function cursoPublicado() {
      const { cursoId, temaId } = await cursoConTema();
      const final = await crearFinal(cursoId).expect(201);
      const pregunta = await agregarPregunta(final.body.id).expect(201);
      await publicar(cursoId).expect(200);
      return { cursoId, temaId, finalId: final.body.id as string, preguntaId: pregunta.body.id as string };
    }

    it('la evaluación final no se queda sin preguntas ni se elimina', async () => {
      const { finalId, preguntaId } = await cursoPublicado();

      expect((await http().post(`/api/v1/preguntas/${preguntaId}/desactivar`).set('Cookie', superCookie).expect(422)).body.code).toBe(
        'EVALUACION_EN_USO',
      );
      await http().delete(`/api/v1/preguntas/${preguntaId}`).set('Cookie', superCookie).expect(422);
      const final = await http().get(`/api/v1/evaluaciones/${finalId}`).set('Cookie', superCookie).expect(200);
      expect(final.body).toMatchObject({ preguntasActivas: 1 });
      await http()
        .patch(`/api/v1/evaluaciones/${finalId}`)
        .set('Cookie', superCookie)
        .send({ preguntasPorIntento: 5, actualizadoEn: final.body.actualizadoEn })
        .expect(422);
      expect((await http().delete(`/api/v1/evaluaciones/${finalId}`).set('Cookie', superCookie).expect(409)).body.code).toBe(
        'EVALUACION_FINAL_OBLIGATORIA',
      );

      //con otra pregunta activa ya se puede desactivar la primera
      await agregarPregunta(finalId, multiple).expect(201);
      const desactivada = await http().post(`/api/v1/preguntas/${preguntaId}/desactivar`).set('Cookie', superCookie).expect(200);
      expect(desactivada.body.activo).toBe(false);
      await http().post(`/api/v1/preguntas/${preguntaId}/activar`).set('Cookie', superCookie).expect(200);
    });

    it('se agrega la evaluación de un tema y se arma pregunta por pregunta; también se puede eliminar', async () => {
      const { temaId } = await cursoPublicado();
      const deTema = await crearDeTema(temaId).expect(201);
      const pregunta = await agregarPregunta(deTema.body.id).expect(201);
      await http().delete(`/api/v1/preguntas/${pregunta.body.id}`).set('Cookie', superCookie).expect(422);
      await http().delete(`/api/v1/evaluaciones/${deTema.body.id}`).set('Cookie', superCookie).expect(204);
    });
  });

  it('la final de un borrador se elimina con sus preguntas, y cada cambio marca el curso como modificado', async () => {
    const { cursoId } = await cursoConTema();
    const final = await crearFinal(cursoId).expect(201);
    await agregarPregunta(final.body.id).expect(201);
    const antes = (await http().get(`/api/v1/cursos/${cursoId}`).set('Cookie', superCookie).expect(200)).body.actualizadoEn;

    await http().delete(`/api/v1/evaluaciones/${final.body.id}`).set('Cookie', superCookie).expect(204);
    const [{ total }] = await e2e.dataSource.query(`SELECT (SELECT count(*) FROM preguntas) + (SELECT count(*) FROM opciones) AS total`);
    expect(Number(total)).toBe(0);
    const despues = (await http().get(`/api/v1/cursos/${cursoId}`).set('Cookie', superCookie).expect(200)).body.actualizadoEn;
    expect(new Date(despues).getTime()).toBeGreaterThan(new Date(antes).getTime());
  });

  describe('permisos', () => {
    it('un administrador edita las evaluaciones de su curso; sin "Gestionar cursos" solo las consulta', async () => {
      const { sucursalA } = await crearDosSucursales(e2e.dataSource);
      const gestor = await crearAdministrador(e2e.dataSource, { permisos: [PERMISOS.CURSOS_GESTIONAR], sucursalIds: [sucursalA.id] });
      const cookieGestor = await iniciarSesion(e2e.app, gestor);
      const { cursoId } = await cursoConTema(cookieGestor);
      const final = await crearFinal(cursoId, {}, cookieGestor).expect(201);
      await agregarPregunta(final.body.id, unica, cookieGestor).expect(201);

      const publicador = await crearAdministrador(e2e.dataSource, { permisos: [PERMISOS.CURSOS_PUBLICAR], sucursalIds: [sucursalA.id] });
      await e2e.dataSource.query(`UPDATE cursos SET creado_por = $1 WHERE id = $2`, [publicador.id, cursoId]);
      const cookiePublicador = await iniciarSesion(e2e.app, publicador);
      await http().get(`/api/v1/evaluaciones/${final.body.id}`).set('Cookie', cookiePublicador).expect(200);
      await agregarPregunta(final.body.id, multiple, cookiePublicador).expect(403);
    });

    it('en un curso que no puede editar responde 403, y en uno que no ve, 404', async () => {
      const { sucursalA, sucursalB, adminA } = await crearDosSucursales(e2e.dataSource);
      const cookieA = await iniciarSesion(e2e.app, adminA);
      const { cursoId, temaId } = await cursoConTema();
      const final = await crearFinal(cursoId).expect(201);

      //sin destinos, el curso del superusuario no le llega: no lo ve
      await http().get(`/api/v1/evaluaciones/${final.body.id}`).set('Cookie', cookieA).expect(404);
      await crearDeTema(temaId, {}, cookieA).expect(404);

      //le llega, pero tambien a otra sucursal: lo ve y no lo edita
      for (const sucursalId of [sucursalA.id, sucursalB.id]) {
        await http().post(`/api/v1/cursos/${cursoId}/destinos`).set('Cookie', superCookie).send({ tipo: 'SUCURSAL', sucursalId }).expect(201);
      }
      await http().get(`/api/v1/cursos/${cursoId}/evaluaciones`).set('Cookie', cookieA).expect(200);
      expect((await agregarPregunta(final.body.id, unica, cookieA).expect(403)).body.code).toBe('CURSO_NO_EDITABLE');
      await crearDeTema(temaId, {}, cookieA).expect(403);
    });

    it('un empleado no entra al editor de evaluaciones', async () => {
      const curso = await crearCurso(e2e.dataSource);
      const { sucursalA } = await crearDosSucursales(e2e.dataSource);
      const empleado = await crearEmpleado(e2e.dataSource, { sucursalId: sucursalA.id });
      const cookie = await iniciarSesion(e2e.app, empleado);
      await http().get(`/api/v1/cursos/${curso.id}/evaluaciones`).set('Cookie', cookie).expect(403);
    });
  });
});
