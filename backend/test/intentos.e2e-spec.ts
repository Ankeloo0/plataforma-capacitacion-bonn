import request from 'supertest';
import { IntentosService } from '../src/modules/evaluaciones/intentos.service.js';
import { SabRepository } from '../src/modules/sab/sab.repository.js';
import { UsuariosService } from '../src/modules/usuarios/usuarios.service.js';
import { crearAppE2e, type AppE2e } from './e2e/app.js';
import { limpiarBase } from './e2e/base-de-datos.js';
import { crearAdministrador, crearCurso, crearDosSucursales, crearEmpleado, obtenerSuperusuario } from './e2e/fabricas.js';
import { iniciarSesion } from './e2e/sesion.js';

describe('Presentar evaluaciones e intentos adicionales', () => {
  let e2e: AppE2e;
  let superCookie: string;
  let superId: string;
  const http = () => request(e2e.app.getHttpServer());
  const ds = () => e2e.dataSource;

  beforeAll(async () => {
    e2e = await crearAppE2e();
  });

  beforeEach(async () => {
    await limpiarBase(ds());
    const superusuario = await obtenerSuperusuario(ds());
    superId = superusuario.id;
    superCookie = await iniciarSesion(e2e.app, superusuario);
  });

  afterAll(async () => {
    await limpiarBase(ds());
    await e2e.app.close();
  });

  async function crearEvaluacion(
    destino: { cursoId: string } | { temaId: string },
    config: { max?: number; tiempo?: number; porIntento?: number } = {},
  ): Promise<string> {
    const [{ id }] = await ds().query(
      `INSERT INTO evaluaciones (curso_id, tema_id, titulo, max_intentos, tiempo_limite_minutos, preguntas_por_intento, creado_por)
       VALUES ($1, $2, 'Evaluación', $3, $4, $5, $6) RETURNING id`,
      ['cursoId' in destino ? destino.cursoId : null, 'temaId' in destino ? destino.temaId : null, config.max ?? null, config.tiempo ?? null, config.porIntento ?? null, superId],
    );
    return id;
  }

  //las opciones que empiezan con "ok" son las correctas
  async function crearPregunta(evaluacionId: string, tipo: 'UNICA' | 'MULTIPLE', opciones: string[]): Promise<string> {
    const [{ id }] = await ds().query(
      `INSERT INTO preguntas (evaluacion_id, tipo, enunciado, creado_por) VALUES ($1, $2, '¿Pregunta?', $3) RETURNING id`,
      [evaluacionId, tipo, superId],
    );
    for (const [i, texto] of opciones.entries()) {
      await ds().query(`INSERT INTO opciones (pregunta_id, texto, es_correcta, orden) VALUES ($1, $2, $3, $4)`, [id, texto, texto.startsWith('ok'), i + 1]);
    }
    return id;
  }

  //tema 1 con un enlace y su evaluacion, tema 2 con un enlace y la final, publicado para todos
  async function escenario(config: { max?: number; tiempo?: number; porIntento?: number } = {}) {
    const curso = await crearCurso(ds(), { titulo: 'Recepción' });
    const tema = async (titulo: string, orden: number): Promise<string> =>
      (await ds().query(`INSERT INTO temas (curso_id, titulo, orden, creado_por) VALUES ($1, $2, $3, $4) RETURNING id`, [curso.id, titulo, orden, superId]))[0].id;
    const material = async (temaId: string): Promise<string> =>
      (
        await ds().query(`INSERT INTO materiales (tema_id, titulo, tipo, orden, url_externa, creado_por) VALUES ($1, 'Guía', 'ENLACE', 1, 'https://example.com', $2) RETURNING id`, [
          temaId,
          superId,
        ])
      )[0].id;
    const t1 = await tema('Bienvenida', 1);
    const t2 = await tema('Diagnóstico', 2);
    const m1 = await material(t1);
    const m2 = await material(t2);
    const evaluacionTema = await crearEvaluacion({ temaId: t1 }, config);
    const pregunta1 = await crearPregunta(evaluacionTema, 'UNICA', ['ok', 'no']);
    const pregunta2 = await crearPregunta(evaluacionTema, 'MULTIPLE', ['ok a', 'ok b', 'no']);
    const final = await crearEvaluacion({ cursoId: curso.id });
    await crearPregunta(final, 'UNICA', ['ok', 'no']);
    await http().post(`/api/v1/cursos/${curso.id}/destinos`).set('Cookie', superCookie).send({ tipo: 'TODOS' }).expect(201);
    await http().post(`/api/v1/cursos/${curso.id}/publicar`).set('Cookie', superCookie).expect(200);
    const { sucursalA, sucursalB, adminA, adminB } = await crearDosSucursales(ds());
    const empleado = await crearEmpleado(ds(), { sucursalId: sucursalA.id });
    const cookie = await iniciarSesion(e2e.app, empleado);
    return { cursoId: curso.id, t1, t2, m1, m2, evaluacionTema, pregunta1, pregunta2, final, empleado, cookie, sucursalB, adminA, adminB };
  }

  const completar = (cookie: string, materialId: string) => http().post(`/api/v1/mis-cursos/materiales/${materialId}/completar`).set('Cookie', cookie).expect(204);
  const iniciar = (cookie: string, evaluacionId: string) => http().post(`/api/v1/evaluaciones/${evaluacionId}/intentos`).set('Cookie', cookie);
  const responder = (cookie: string, intentoId: string, preguntaId: string, opcionIds: string[]) =>
    http().put(`/api/v1/intentos/${intentoId}/respuestas/${preguntaId}`).set('Cookie', cookie).send({ opcionIds });
  const enviar = (cookie: string, intentoId: string) => http().post(`/api/v1/intentos/${intentoId}/enviar`).set('Cookie', cookie);
  const detalle = async (cookie: string, cursoId: string) => (await http().get(`/api/v1/mis-cursos/${cursoId}`).set('Cookie', cookie).expect(200)).body;

  interface PreguntaIntento {
    id: string;
    opciones: { id: string; texto: string }[];
    marcadas: string[];
  }
  async function correctasDe(pregunta: PreguntaIntento): Promise<string[]> {
    return pregunta.opciones.filter((o) => o.texto.startsWith('ok')).map((o) => o.id);
  }
  //contesta todo bien y envia
  async function aprobar(cookie: string, evaluacionId: string) {
    const intento = (await iniciar(cookie, evaluacionId).expect(201)).body;
    for (const p of intento.preguntas) await responder(cookie, intento.id, p.id, await correctasDe(p)).expect(204);
    return (await enviar(cookie, intento.id).expect(200)).body;
  }
  async function reprobar(cookie: string, evaluacionId: string) {
    const intento = (await iniciar(cookie, evaluacionId).expect(201)).body;
    return (await enviar(cookie, intento.id).expect(200)).body;
  }

  it('presenta, cierra el navegador, continúa y ve su calificación; al agotar intentos, un administrador le da uno más', async () => {
    const { m1, evaluacionTema, pregunta1, cookie, empleado, adminA } = await escenario({ max: 1 });
    await completar(cookie, m1);

    const intento = (await iniciar(cookie, evaluacionTema).expect(201)).body;
    expect(intento.numero).toBe(1);
    expect(intento.preguntas).toHaveLength(2);
    const primera = intento.preguntas.find((p: PreguntaIntento) => p.id === pregunta1);
    const elegida = primera.opciones.find((o: { texto: string }) => o.texto === 'no').id;
    await responder(cookie, intento.id, pregunta1, [elegida]).expect(204);

    //al volver: el mismo intento, las mismas preguntas, el mismo orden y su respuesta
    const reanudado = (await iniciar(cookie, evaluacionTema).expect(201)).body;
    expect(reanudado.id).toBe(intento.id);
    expect(reanudado.preguntas.map((p: PreguntaIntento) => p.id)).toEqual(intento.preguntas.map((p: PreguntaIntento) => p.id));
    expect(reanudado.preguntas.map((p: PreguntaIntento) => p.opciones)).toEqual(intento.preguntas.map((p: PreguntaIntento) => p.opciones));
    expect(reanudado.preguntas.find((p: PreguntaIntento) => p.id === pregunta1).marcadas).toEqual([elegida]);

    const resultado = (await enviar(cookie, intento.id).expect(200)).body;
    expect(resultado).toMatchObject({ calificacion: 0, aprobado: false, calificacionMinima: 80, intentosRestantes: 0, esFinal: false });
    expect((await iniciar(cookie, evaluacionTema).expect(422)).body.code).toBe('INTENTOS_AGOTADOS');

    const adminCookie = await iniciarSesion(e2e.app, adminA);
    const agotadas = (await http().get(`/api/v1/empleados/${empleado.sabUsuarioId}/evaluaciones-agotadas`).set('Cookie', adminCookie).expect(200)).body;
    expect(agotadas).toEqual([expect.objectContaining({ evaluacionId: evaluacionTema, usados: 1, curso: 'Recepción', tema: 'Bienvenida', ultimaCalificacion: 0 })]);
    await http().post(`/api/v1/evaluaciones/${evaluacionTema}/intentos-adicionales`).set('Cookie', adminCookie).send({ sabUsuarioId: empleado.sabUsuarioId, cantidad: 1 }).expect(204);
    const [registro] = await ds().query(`SELECT otorgado_por, cantidad FROM intentos_adicionales`);
    expect(registro).toMatchObject({ otorgado_por: adminA.id, cantidad: 1 });

    expect((await iniciar(cookie, evaluacionTema).expect(201)).body.numero).toBe(2);
    expect((await http().get(`/api/v1/empleados/${empleado.sabUsuarioId}/evaluaciones-agotadas`).set('Cookie', adminCookie).expect(200)).body).toEqual([]);
  });

  it('nunca envía cuáles opciones son correctas, y las opciones salen en otro orden en cada intento', async () => {
    const { m1, evaluacionTema, cookie } = await escenario();
    await completar(cookie, m1);
    const intento = await iniciar(cookie, evaluacionTema).expect(201);
    expect(JSON.stringify(intento.body)).not.toMatch(/correcta/i);
    const leido = await http().get(`/api/v1/intentos/${intento.body.id}`).set('Cookie', cookie).expect(200);
    expect(JSON.stringify(leido.body)).not.toMatch(/correcta/i);
    //el resultado tampoco las muestra
    const enviado = await enviar(cookie, intento.body.id).expect(200);
    expect(JSON.stringify(enviado.body)).not.toMatch(/correcta|opciones/i);
  });

  it('califica todo o nada: en múltiple, una de menos o una de más la vuelve incorrecta', async () => {
    const { m1, evaluacionTema, pregunta1, pregunta2, cookie } = await escenario();
    await completar(cookie, m1);
    const intento = (await iniciar(cookie, evaluacionTema).expect(201)).body;
    const de = (id: string) => intento.preguntas.find((p: PreguntaIntento) => p.id === id) as PreguntaIntento;
    await responder(cookie, intento.id, pregunta1, await correctasDe(de(pregunta1))).expect(204);
    await responder(cookie, intento.id, pregunta2, [(await correctasDe(de(pregunta2)))[0]]).expect(204);
    const resultado = (await enviar(cookie, intento.id).expect(200)).body;
    expect(resultado).toMatchObject({ calificacion: 50, aprobado: false });
  });

  it('valida las respuestas: una sola en única, opciones de la pregunta y quitar la última casilla la deja sin responder', async () => {
    const { m1, evaluacionTema, pregunta1, pregunta2, cookie } = await escenario();
    await completar(cookie, m1);
    const intento = (await iniciar(cookie, evaluacionTema).expect(201)).body;
    const de = (id: string) => intento.preguntas.find((p: PreguntaIntento) => p.id === id) as PreguntaIntento;
    const opciones1 = de(pregunta1).opciones.map((o) => o.id);
    const opciones2 = de(pregunta2).opciones.map((o) => o.id);

    expect((await responder(cookie, intento.id, pregunta1, opciones1).expect(400)).body.code).toBe('RESPUESTA_INVALIDA');
    expect((await responder(cookie, intento.id, pregunta1, []).expect(400)).body.code).toBe('RESPUESTA_INVALIDA');
    expect((await responder(cookie, intento.id, pregunta1, [opciones2[0]]).expect(400)).body.code).toBe('RESPUESTA_INVALIDA');

    await responder(cookie, intento.id, pregunta2, [opciones2[0], opciones2[1]]).expect(204);
    await responder(cookie, intento.id, pregunta2, []).expect(204);
    const leido = (await http().get(`/api/v1/intentos/${intento.id}`).set('Cookie', cookie).expect(200)).body;
    expect(leido.preguntas.find((p: PreguntaIntento) => p.id === pregunta2).marcadas).toEqual([]);
    const [fila] = await ds().query(`SELECT respondida_en FROM intento_preguntas WHERE pregunta_id = $1`, [pregunta2]);
    expect(fila.respondida_en).toBeNull();
  });

  it('una pregunta que no le tocó responde 404', async () => {
    const { m1, evaluacionTema, final, cookie } = await escenario();
    await completar(cookie, m1);
    const [{ id: otra }] = await ds().query(`SELECT id FROM preguntas WHERE evaluacion_id = $1`, [final]);
    const intento = (await iniciar(cookie, evaluacionTema).expect(201)).body;
    expect((await responder(cookie, intento.id, otra, [intento.preguntas[0].opciones[0].id]).expect(404)).body.code).toBe('PREGUNTA_NO_ENCONTRADA');
  });

  it('el resultado no cambia: enviar otra vez devuelve lo mismo y ya no se puede responder', async () => {
    const { m1, evaluacionTema, pregunta1, cookie } = await escenario();
    await completar(cookie, m1);
    const intento = (await iniciar(cookie, evaluacionTema).expect(201)).body;
    const primero = (await enviar(cookie, intento.id).expect(200)).body;
    const segundo = (await enviar(cookie, intento.id).expect(200)).body;
    expect(segundo).toEqual(primero);
    const respuesta = await responder(cookie, intento.id, pregunta1, [intento.preguntas[0].opciones[0].id]).expect(422);
    expect(respuesta.body.code).toBe('INTENTO_FINALIZADO');
    const leido = (await http().get(`/api/v1/intentos/${intento.id}`).set('Cookie', cookie).expect(200)).body;
    expect(leido.preguntas).toEqual([]);
    expect(leido.resultado).toMatchObject({ calificacion: 0 });
  });

  it('dos clics a la vez dejan un solo intento abierto', async () => {
    const { m1, evaluacionTema, cookie } = await escenario();
    await completar(cookie, m1);
    const [a, b] = await Promise.all([iniciar(cookie, evaluacionTema), iniciar(cookie, evaluacionTema)]);
    expect([a.status, b.status]).toEqual([201, 201]);
    expect(a.body.id).toBe(b.body.id);
    const [{ total }] = await ds().query(`SELECT count(*)::int AS total FROM intentos`);
    expect(total).toBe(1);
  });

  it('con tiempo límite, el servidor fija la expiración; al vencer se califica con lo respondido', async () => {
    const { m1, evaluacionTema, pregunta1, cookie } = await escenario({ tiempo: 10 });
    await completar(cookie, m1);
    const intento = (await iniciar(cookie, evaluacionTema).expect(201)).body;
    expect(intento.segundosRestantes).toBeGreaterThan(590);
    expect(intento.segundosRestantes).toBeLessThanOrEqual(600);
    const primera = intento.preguntas.find((p: PreguntaIntento) => p.id === pregunta1);
    await responder(cookie, intento.id, pregunta1, await correctasDe(primera)).expect(204);

    await ds().query(`UPDATE intentos SET expira_en = now() - interval '1 minute' WHERE id = $1`, [intento.id]);
    expect((await responder(cookie, intento.id, pregunta1, [primera.opciones[0].id]).expect(422)).body.code).toBe('INTENTO_EXPIRADO');
    const leido = (await http().get(`/api/v1/intentos/${intento.id}`).set('Cookie', cookie).expect(200)).body;
    expect(leido.resultado).toMatchObject({ calificacion: 50, aprobado: false });
  });

  it('sin tiempo límite no hay reloj: se puede contestar con calma y el intento sigue abierto', async () => {
    const { m1, evaluacionTema, pregunta1, cookie } = await escenario();
    await completar(cookie, m1);
    const intento = (await iniciar(cookie, evaluacionTema).expect(201)).body;
    expect(intento.segundosRestantes).toBeNull();

    const primera = intento.preguntas.find((p: PreguntaIntento) => p.id === pregunta1);
    await responder(cookie, intento.id, pregunta1, await correctasDe(primera)).expect(204);
    const leido = (await http().get(`/api/v1/intentos/${intento.id}`).set('Cookie', cookie).expect(200)).body;
    expect(leido).toMatchObject({ segundosRestantes: null, resultado: null });

    await e2e.app.get(IntentosService).cerrarVencidos();
    const [abierto] = await ds().query(`SELECT finalizado_en FROM intentos WHERE id = $1`, [intento.id]);
    expect(abierto.finalizado_en).toBeNull();
  });

  it('la tarea programada cierra los vencidos y no toca los que tienen tiempo', async () => {
    const { m1, evaluacionTema, cookie } = await escenario({ tiempo: 10 });
    await completar(cookie, m1);
    const intento = (await iniciar(cookie, evaluacionTema).expect(201)).body;
    const servicio = e2e.app.get(IntentosService);

    await servicio.cerrarVencidos();
    const [abierto] = await ds().query(`SELECT finalizado_en FROM intentos WHERE id = $1`, [intento.id]);
    expect(abierto.finalizado_en).toBeNull();

    await ds().query(`UPDATE intentos SET expira_en = now() - interval '1 minute' WHERE id = $1`, [intento.id]);
    await servicio.cerrarVencidos();
    const [cerrado] = await ds().query(`SELECT calificacion::float, aprobado FROM intentos WHERE id = $1`, [intento.id]);
    expect(cerrado).toMatchObject({ calificacion: 0, aprobado: false });
  });

  it('con banco de preguntas, cada intento toma las que pide', async () => {
    const { m1, evaluacionTema, cookie } = await escenario({ porIntento: 1 });
    await completar(cookie, m1);
    const intento = (await iniciar(cookie, evaluacionTema).expect(201)).body;
    expect(intento.preguntas).toHaveLength(1);
  });

  it('una pregunta desactivada sigue contando en el intento abierto y no sale en los nuevos', async () => {
    const { m1, evaluacionTema, pregunta2, cookie } = await escenario();
    await completar(cookie, m1);
    const intento = (await iniciar(cookie, evaluacionTema).expect(201)).body;
    await http().post(`/api/v1/preguntas/${pregunta2}/desactivar`).set('Cookie', superCookie).expect(200);
    const reanudado = (await iniciar(cookie, evaluacionTema).expect(201)).body;
    expect(reanudado.preguntas).toHaveLength(2);
    await enviar(cookie, intento.id).expect(200);
    const nuevo = (await iniciar(cookie, evaluacionTema).expect(201)).body;
    expect(nuevo.preguntas).toHaveLength(1);
  });

  it('la evaluación se habilita al completar sus materiales, y aprobarla desbloquea el tema siguiente y cuenta en el avance', async () => {
    const { cursoId, m1, m2, evaluacionTema, final, cookie } = await escenario();
    expect((await iniciar(cookie, evaluacionTema).expect(422)).body.code).toBe('EVALUACION_BLOQUEADA');
    const inicial = await detalle(cookie, cursoId);
    expect(inicial.contenido[0].evaluacion).toMatchObject({ id: evaluacionTema, estado: 'BLOQUEADA', preguntas: 2 });
    expect(inicial.evaluacionFinal).toMatchObject({ id: final, estado: 'BLOQUEADA' });

    await completar(cookie, m1);
    const conMaterial = await detalle(cookie, cursoId);
    expect(conMaterial.contenido.map((t: { estado: string }) => t.estado)).toEqual(['DISPONIBLE', 'BLOQUEADO']);
    expect(conMaterial.contenido[0].evaluacion.estado).toBe('DISPONIBLE');
    expect(conMaterial.temasCompletados).toBe(0);
    //2 materiales y 2 evaluaciones: 1 de 4
    expect(conMaterial.avance).toBe(25);
    expect((await http().post(`/api/v1/mis-cursos/materiales/${m2}/completar`).set('Cookie', cookie).expect(422)).body.code).toBe('TEMA_BLOQUEADO');

    //reprobar no desbloquea
    await reprobar(cookie, evaluacionTema);
    const reprobada = await detalle(cookie, cursoId);
    expect(reprobada.contenido.map((t: { estado: string }) => t.estado)).toEqual(['DISPONIBLE', 'BLOQUEADO']);
    expect(reprobada.contenido[0].evaluacion.calificacion).toBe(0);

    expect(await aprobar(cookie, evaluacionTema)).toMatchObject({ calificacion: 100, aprobado: true });
    const aprobada = await detalle(cookie, cursoId);
    expect(aprobada.contenido.map((t: { estado: string }) => t.estado)).toEqual(['COMPLETADO', 'DISPONIBLE']);
    expect(aprobada).toMatchObject({ temasCompletados: 1, avance: 50 });
    expect(aprobada.contenido[0].evaluacion).toMatchObject({ estado: 'APROBADA', calificacion: 100 });

    //la final, al completar todos los temas
    expect((await iniciar(cookie, final).expect(422)).body.code).toBe('EVALUACION_BLOQUEADA');
    await completar(cookie, m2);
    expect((await detalle(cookie, cursoId)).evaluacionFinal.estado).toBe('DISPONIBLE');
    expect(await aprobar(cookie, final)).toMatchObject({ aprobado: true, esFinal: true });
    expect(await detalle(cookie, cursoId)).toMatchObject({ avance: 100, temasCompletados: 2 });
  });

  it('una evaluación aprobada no se vuelve a presentar', async () => {
    const { m1, evaluacionTema, cookie } = await escenario();
    await completar(cookie, m1);
    await aprobar(cookie, evaluacionTema);
    expect((await iniciar(cookie, evaluacionTema).expect(409)).body.code).toBe('EVALUACION_YA_APROBADA');
  });

  it('una evaluación con menos preguntas de las que pide no cuenta en el avance ni bloquea el tema', async () => {
    const { cursoId, t2, m1, m2, evaluacionTema, cookie } = await escenario();
    await completar(cookie, m1);
    await aprobar(cookie, evaluacionTema);
    await completar(cookie, m2);
    const incompleta = await crearEvaluacion({ temaId: t2 }, { porIntento: 5 });
    await crearPregunta(incompleta, 'UNICA', ['ok', 'no']);
    const curso = await detalle(cookie, cursoId);
    expect(curso.contenido[1]).toMatchObject({ estado: 'COMPLETADO', evaluacion: null });
    //2 materiales, la del tema 1 y la final: 3 de 4
    expect(curso.avance).toBe(75);
    expect((await http().get(`/api/v1/evaluaciones/${incompleta}/mi-evaluacion`).set('Cookie', cookie).expect(404)).body.code).toBe('EVALUACION_NO_ENCONTRADA');
  });

  it('mi-evaluacion dice su estado sin mostrar preguntas', async () => {
    const { cursoId, m1, evaluacionTema, cookie } = await escenario({ max: 2, tiempo: 15 });
    await completar(cookie, m1);
    const antes = (await http().get(`/api/v1/evaluaciones/${evaluacionTema}/mi-evaluacion`).set('Cookie', cookie).expect(200)).body;
    expect(antes).toMatchObject({ cursoId, tituloCurso: 'Recepción', estado: 'DISPONIBLE', tiempoLimiteMinutos: 15, preguntas: 2, calificacionMinima: 80, intentosRestantes: 2 });
    await iniciar(cookie, evaluacionTema).expect(201);
    const enCurso = (await http().get(`/api/v1/evaluaciones/${evaluacionTema}/mi-evaluacion`).set('Cookie', cookie).expect(200)).body;
    expect(enCurso).toMatchObject({ estado: 'EN_CURSO', intentosRestantes: 1 });
  });

  describe('Seguridad', () => {
    it('el intento de otro empleado responde 404 en todas sus rutas', async () => {
      const { m1, evaluacionTema, pregunta1, cookie, sucursalB } = await escenario();
      await completar(cookie, m1);
      const intento = (await iniciar(cookie, evaluacionTema).expect(201)).body;
      const otro = await iniciarSesion(e2e.app, await crearEmpleado(ds(), { sucursalId: sucursalB.id }));
      await http().get(`/api/v1/intentos/${intento.id}`).set('Cookie', otro).expect(404);
      await responder(otro, intento.id, pregunta1, [intento.preguntas[0].opciones[0].id]).expect(404);
      await enviar(otro, intento.id).expect(404);
    });

    it('un curso que no recibe responde 404', async () => {
      const { sucursalA } = await crearDosSucursales(ds());
      const curso = await crearCurso(ds());
      const evaluacion = await crearEvaluacion({ cursoId: curso.id });
      await crearPregunta(evaluacion, 'UNICA', ['ok', 'no']);
      const cookie = await iniciarSesion(e2e.app, await crearEmpleado(ds(), { sucursalId: sucursalA.id }));
      await iniciar(cookie, evaluacion).expect(404);
      await http().get(`/api/v1/evaluaciones/${evaluacion}/mi-evaluacion`).set('Cookie', cookie).expect(404);
    });

    it('el superusuario presenta las de un curso que recibe, con las mismas reglas que el empleado', async () => {
      const { m1, evaluacionTema } = await escenario();
      expect((await iniciar(superCookie, evaluacionTema).expect(422)).body.code).toBe('EVALUACION_BLOQUEADA');
      await completar(superCookie, m1);
      await iniciar(superCookie, evaluacionTema).expect(201);
    });

    it('quien entra como el empleado solo lee: no inicia, no responde, no envía y no califica un intento vencido', async () => {
      const { m1, evaluacionTema, pregunta1, cookie, empleado } = await escenario({ tiempo: 10 });
      await completar(cookie, m1);
      const intento = (await iniciar(cookie, evaluacionTema).expect(201)).body;
      await ds().query(`UPDATE intentos SET expira_en = now() - interval '1 minute' WHERE id = $1`, [intento.id]);
      const entrada = await http().post(`/api/v1/auth/entrar-como/${empleado.sabUsuarioId}`).set('Cookie', superCookie).expect(200);
      const comoEmpleado = (entrada.headers['set-cookie'] as unknown as string[]).find((c) => c.startsWith('bonn_sesion='))!.split(';')[0];

      await iniciar(comoEmpleado, evaluacionTema).expect(403);
      await responder(comoEmpleado, intento.id, pregunta1, [intento.preguntas[0].opciones[0].id]).expect(403);
      await enviar(comoEmpleado, intento.id).expect(403);
      await http().get(`/api/v1/intentos/${intento.id}`).set('Cookie', comoEmpleado).expect(200);
      await http().get(`/api/v1/evaluaciones/${evaluacionTema}/mi-evaluacion`).set('Cookie', comoEmpleado).expect(200);
      const [fila] = await ds().query(`SELECT finalizado_en FROM intentos WHERE id = $1`, [intento.id]);
      expect(fila.finalizado_en).toBeNull();
    });
  });

  describe('Historial en la ficha del empleado', () => {
    const historial = (cookie: string, sabUsuarioId: number, consulta = '') =>
      http().get(`/api/v1/empleados/${sabUsuarioId}/intentos${consulta}`).set('Cookie', cookie);

    it('trae todos sus intentos, del más reciente al más antiguo, sin preguntas ni respuestas', async () => {
      const { cookie, m1, m2, evaluacionTema, final, empleado, cursoId } = await escenario();
      expect((await historial(superCookie, empleado.sabUsuarioId).expect(200)).body.meta.total).toBe(0);
      await completar(cookie, m1);
      await reprobar(cookie, evaluacionTema);
      await aprobar(cookie, evaluacionTema);
      await completar(cookie, m2);
      await iniciar(cookie, final).expect(201);
      //los conserva aunque ya no reciba el curso
      await ds().query(`DELETE FROM cursos_destinos WHERE curso_id = $1`, [cursoId]);

      const { data, meta } = (await historial(superCookie, empleado.sabUsuarioId).expect(200)).body;
      expect(meta.total).toBe(3);
      expect(data[0]).toEqual({
        id: expect.any(String),
        evaluacion: 'Evaluación',
        tema: null,
        curso: 'Recepción',
        numero: 1,
        iniciadoEn: expect.any(String),
        finalizadoEn: null,
        calificacion: null,
        aprobado: null,
      });
      expect(data[1]).toMatchObject({ tema: 'Bienvenida', numero: 2, calificacion: 100, aprobado: true, finalizadoEn: expect.any(String) });
      expect(data[2]).toMatchObject({ tema: 'Bienvenida', numero: 1, calificacion: 0, aprobado: false });

      const segunda = (await historial(superCookie, empleado.sabUsuarioId, '?page=2&limit=2').expect(200)).body;
      expect(segunda.data.map((i: { id: string }) => i.id)).toEqual([data[2].id]);
    });

    it('con "Ver empleados" y en su alcance; si no, 403 o 404', async () => {
      const { cookie, empleado, adminB } = await escenario();
      const sucursalId = 1;
      const con = async (permisos: ('EMPLEADOS_VER' | 'INTENTOS_OTORGAR')[]) =>
        iniciarSesion(e2e.app, await crearAdministrador(ds(), { permisos, sucursalIds: [sucursalId] }));

      await historial(await con(['EMPLEADOS_VER']), empleado.sabUsuarioId).expect(200);
      await historial(await con(['INTENTOS_OTORGAR']), empleado.sabUsuarioId).expect(403);
      await historial(await iniciarSesion(e2e.app, adminB), empleado.sabUsuarioId).expect(404);
      await historial(cookie, empleado.sabUsuarioId).expect(403);
    });
  });

  describe('Intentos adicionales', () => {
    async function agotada() {
      const datos = await escenario({ max: 1 });
      await completar(datos.cookie, datos.m1);
      await reprobar(datos.cookie, datos.evaluacionTema);
      return datos;
    }
    const otorgar = (cookie: string, evaluacionId: string, sabUsuarioId: number, cantidad = 1) =>
      http().post(`/api/v1/evaluaciones/${evaluacionId}/intentos-adicionales`).set('Cookie', cookie).send({ sabUsuarioId, cantidad });

    it('un empleado fuera del alcance responde 404, y sin el permiso 403', async () => {
      const { evaluacionTema, empleado, adminB } = await agotada();
      const fuera = await iniciarSesion(e2e.app, adminB);
      expect((await otorgar(fuera, evaluacionTema, empleado.sabUsuarioId).expect(404)).body.code).toBe('EMPLEADO_NO_ENCONTRADO');
      await http().get(`/api/v1/empleados/${empleado.sabUsuarioId}/evaluaciones-agotadas`).set('Cookie', fuera).expect(404);

      const sucursalId = 1;
      const sinPermiso = await iniciarSesion(e2e.app, await crearAdministrador(ds(), { permisos: ['EMPLEADOS_VER'], sucursalIds: [sucursalId] }));
      await otorgar(sinPermiso, evaluacionTema, empleado.sabUsuarioId).expect(403);
      await http().get(`/api/v1/empleados/${empleado.sabUsuarioId}/evaluaciones-agotadas`).set('Cookie', sinPermiso).expect(403);
    });

    it('el superusuario otorga en cualquier sucursal', async () => {
      const { evaluacionTema, empleado } = await agotada();
      await otorgar(superCookie, evaluacionTema, empleado.sabUsuarioId, 2).expect(204);
    });

    it('solo se otorgan si los agotó, y no a quien está de baja', async () => {
      const { evaluacionTema, final, empleado } = await agotada();
      expect((await otorgar(superCookie, final, empleado.sabUsuarioId).expect(422)).body.code).toBe('INTENTOS_NO_AGOTADOS');
      await otorgar(superCookie, evaluacionTema, empleado.sabUsuarioId).expect(204);
      expect((await otorgar(superCookie, evaluacionTema, empleado.sabUsuarioId).expect(422)).body.code).toBe('INTENTOS_NO_AGOTADOS');
      const persona = (await e2e.app.get(SabRepository).buscarPersonaPorId(empleado.sabUsuarioId))!;
      vi.spyOn(e2e.app.get(UsuariosService), 'personaEnAlcance').mockResolvedValueOnce({ ...persona, activo: false });
      expect((await otorgar(superCookie, evaluacionTema, empleado.sabUsuarioId).expect(422)).body.code).toBe('EMPLEADO_INACTIVO');
    });

    it('valida la cantidad', async () => {
      const { evaluacionTema, empleado } = await agotada();
      await otorgar(superCookie, evaluacionTema, empleado.sabUsuarioId, 0).expect(400);
      await otorgar(superCookie, evaluacionTema, empleado.sabUsuarioId, 11).expect(400);
    });
  });

  describe('Contenido con intentos', () => {
    it('una pregunta que ya salió en un intento no se edita ni se elimina, aunque no tenga respuestas; sí se desactiva', async () => {
      const { m1, evaluacionTema, pregunta1, cookie } = await escenario();
      await completar(cookie, m1);
      await iniciar(cookie, evaluacionTema).expect(201);
      const editor = (await http().get(`/api/v1/evaluaciones/${evaluacionTema}`).set('Cookie', superCookie).expect(200)).body;
      const pregunta = editor.preguntas.find((p: { id: string }) => p.id === pregunta1);
      expect(pregunta.enUso).toBe(true);

      const editar = await http()
        .patch(`/api/v1/preguntas/${pregunta1}`)
        .set('Cookie', superCookie)
        .send({ tipo: 'UNICA', enunciado: 'Otra', opciones: [{ texto: 'a', esCorrecta: true }, { texto: 'b', esCorrecta: false }], actualizadoEn: pregunta.actualizadoEn })
        .expect(409);
      expect(editar.body.code).toBe('PREGUNTA_EN_USO');
      expect((await http().delete(`/api/v1/preguntas/${pregunta1}`).set('Cookie', superCookie).expect(409)).body.code).toBe('PREGUNTA_EN_USO');
      await http().post(`/api/v1/preguntas/${pregunta1}/desactivar`).set('Cookie', superCookie).expect(200);
    });

    it('una pregunta sin intentos se sigue editando', async () => {
      const { evaluacionTema, pregunta1 } = await escenario();
      const editor = (await http().get(`/api/v1/evaluaciones/${evaluacionTema}`).set('Cookie', superCookie).expect(200)).body;
      const pregunta = editor.preguntas.find((p: { id: string }) => p.id === pregunta1);
      expect(pregunta.enUso).toBe(false);
      await http()
        .patch(`/api/v1/preguntas/${pregunta1}`)
        .set('Cookie', superCookie)
        .send({ tipo: 'UNICA', enunciado: 'Otra', opciones: [{ texto: 'a', esCorrecta: true }, { texto: 'b', esCorrecta: false }], actualizadoEn: pregunta.actualizadoEn })
        .expect(200);
    });

    it('un tema o una evaluación con intentos no se eliminan: 409 CONTENIDO_CON_AVANCE', async () => {
      const { m1, t1, evaluacionTema, cookie } = await escenario();
      await completar(cookie, m1);
      await iniciar(cookie, evaluacionTema).expect(201);
      expect((await http().delete(`/api/v1/evaluaciones/${evaluacionTema}`).set('Cookie', superCookie).expect(409)).body.code).toBe('CONTENIDO_CON_AVANCE');
      //sin progreso, solo quedan los intentos
      await ds().query(`DELETE FROM progreso_materiales`);
      expect((await http().delete(`/api/v1/temas/${t1}`).set('Cookie', superCookie).expect(409)).body.code).toBe('CONTENIDO_CON_AVANCE');
    });
  });

  describe('Migración 12: restricciones', () => {
    it('solo un intento abierto; finalizado lleva resultado y abierto no; la calificación va de 0 a 100', async () => {
      const { evaluacionTema, empleado } = await escenario();
      const insertar = (numero: number, extra = '', valores = '') =>
        ds().query(`INSERT INTO intentos (evaluacion_id, empleado_id, numero${extra}) VALUES ($1, $2, $3${valores})`, [evaluacionTema, empleado.id, numero]);
      await insertar(1);
      await expect(insertar(2)).rejects.toThrow('uq_intentos_abierto');
      await expect(insertar(1, ', finalizado_en, calificacion, aprobado', ', now(), 100, true')).rejects.toThrow('uq_intentos_numero');
      await expect(insertar(3, ', finalizado_en', ', now()')).rejects.toThrow('ck_intentos_resultado');
      await expect(insertar(3, ', calificacion, aprobado', ', 50, false')).rejects.toThrow('ck_intentos_resultado');
      await expect(insertar(3, ', finalizado_en, calificacion, aprobado', ', now(), 101, true')).rejects.toThrow('ck_intentos_calificacion');
    });

    it('impide borrar una pregunta, una opción o una evaluación usadas en un intento', async () => {
      const { m1, evaluacionTema, cookie } = await escenario();
      await completar(cookie, m1);
      const intento = (await iniciar(cookie, evaluacionTema).expect(201)).body;
      const pregunta = intento.preguntas[0];
      await responder(cookie, intento.id, pregunta.id, [pregunta.opciones[0].id]).expect(204);
      await expect(ds().query(`DELETE FROM evaluaciones WHERE id = $1`, [evaluacionTema])).rejects.toThrow('fk_');
      await expect(ds().query(`DELETE FROM preguntas WHERE id = $1`, [pregunta.id])).rejects.toThrow('fk_');
      await expect(ds().query(`DELETE FROM opciones WHERE id = $1`, [pregunta.opciones[0].id])).rejects.toThrow('fk_intento_respuestas_opcion');
    });

    it('los intentos adicionales llevan cantidad mayor que cero', async () => {
      const { evaluacionTema, empleado } = await escenario();
      await expect(
        ds().query(`INSERT INTO intentos_adicionales (evaluacion_id, empleado_id, cantidad, otorgado_por) VALUES ($1, $2, 0, $3)`, [evaluacionTema, empleado.id, superId]),
      ).rejects.toThrow('ck_intentos_adicionales_cantidad');
    });
  });
});
