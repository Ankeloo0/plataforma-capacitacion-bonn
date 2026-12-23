import request from 'supertest';
import { AsignacionesService } from '../src/modules/asignaciones/asignaciones.service.js';
import { SabRepository } from '../src/modules/sab/sab.repository.js';
import { NotificacionesService } from '../src/modules/notificaciones/notificaciones.service.js';
import { crearAppE2e, type AppE2e } from './e2e/app.js';
import { limpiarBase } from './e2e/base-de-datos.js';
import { crearContenidoMinimo, crearCurso, crearDosSucursales, crearEmpleado, obtenerSuperusuario } from './e2e/fabricas.js';
import { cookieDe, iniciarSesion } from './e2e/sesion.js';

interface Aviso {
  id: string;
  tipo: string;
  titulo: string;
  mensaje: string;
  cursoId: string | null;
  leida: boolean;
}

describe('Avisos', () => {
  let e2e: AppE2e;
  let superCookie: string;
  const http = () => request(e2e.app.getHttpServer());
  const ds = () => e2e.dataSource;

  beforeAll(async () => {
    e2e = await crearAppE2e();
  });

  beforeEach(async () => {
    await limpiarBase(ds());
    superCookie = await iniciarSesion(e2e.app, await obtenerSuperusuario(ds()));
  });

  afterAll(async () => {
    await limpiarBase(ds());
    await e2e.app.close();
  });

  const avisos = async (cookie: string): Promise<Aviso[]> => (await http().get('/api/v1/notificaciones').set('Cookie', cookie).expect(200)).body.data;
  const noLeidas = async (cookie: string): Promise<number> =>
    (await http().get('/api/v1/notificaciones/no-leidas/total').set('Cookie', cookie).expect(200)).body.total;
  const avisosEnBase = (usuarioId: string): Promise<{ tipo: string; mensaje: string }[]> =>
    ds().query(`SELECT tipo, mensaje FROM notificaciones WHERE usuario_id = $1 ORDER BY creado_en, tipo`, [usuarioId]);

  async function publicarParaTodos(titulo: string): Promise<string> {
    const curso = await crearCurso(ds(), { titulo });
    await crearContenidoMinimo(ds(), curso.id);
    await http().post(`/api/v1/cursos/${curso.id}/destinos`).set('Cookie', superCookie).send({ tipo: 'TODOS' }).expect(201);
    await http().post(`/api/v1/cursos/${curso.id}/publicar`).set('Cookie', superCookie).expect(200);
    return curso.id;
  }

  async function aprobarCurso(cookie: string, cursoId: string): Promise<void> {
    const [{ id: materialId }] = await ds().query(
      `SELECT m.id FROM materiales m JOIN temas t ON t.id = m.tema_id WHERE t.curso_id = $1`,
      [cursoId],
    );
    await http().post(`/api/v1/mis-cursos/materiales/${materialId}/completar`).set('Cookie', cookie).expect(204);
    const [{ id: finalId }] = await ds().query(`SELECT id FROM evaluaciones WHERE curso_id = $1`, [cursoId]);
    const intento = (await http().post(`/api/v1/evaluaciones/${finalId}/intentos`).set('Cookie', cookie).expect(201)).body;
    for (const p of intento.preguntas as { id: string; opciones: { id: string; texto: string }[] }[]) {
      const correcta = p.opciones.find((o) => o.texto === 'Sí')!;
      await http().put(`/api/v1/intentos/${intento.id}/respuestas/${p.id}`).set('Cookie', cookie).send({ opcionIds: [correcta.id] }).expect(204);
    }
    await http().post(`/api/v1/intentos/${intento.id}/enviar`).set('Cookie', cookie).expect(200);
  }

  it('recibe el aviso del curso asignado y el del certificado, y los marca como leídos', async () => {
    const { sucursalA } = await crearDosSucursales(ds());
    const empleado = await crearEmpleado(ds(), { sucursalId: sucursalA.id });
    const cookie = await iniciarSesion(e2e.app, empleado);

    const cursoId = await publicarParaTodos('Recepción');
    const [asignado] = await avisos(cookie);
    expect(asignado).toMatchObject({ tipo: 'CURSO_ASIGNADO', titulo: 'Nuevo curso asignado', mensaje: '«Recepción» ya está en Mis cursos.', cursoId, leida: false });
    expect(await noLeidas(cookie)).toBe(1);

    await http().post(`/api/v1/notificaciones/${asignado.id}/leer`).set('Cookie', cookie).expect(204);
    expect(await noLeidas(cookie)).toBe(0);

    await aprobarCurso(cookie, cursoId);
    const lista = await avisos(cookie);
    expect(lista.map((a) => [a.tipo, a.leida])).toEqual([
      ['CERTIFICADO_EMITIDO', false],
      ['CURSO_ASIGNADO', true],
    ]);
    expect(lista[0].mensaje).toMatch(/^Aprobaste «Recepción»\. Tu certificado con folio .+-\d{4}-000001 ya está en Mis certificados\.$/);

    await http().post('/api/v1/notificaciones/leer-todas').set('Cookie', cookie).expect(204);
    expect(await noLeidas(cookie)).toBe(0);
  });

  it('el aviso de curso asignado dice la fecha límite y no se repite si otro destino le da el mismo curso', async () => {
    const { sucursalA } = await crearDosSucursales(ds());
    const empleado = await crearEmpleado(ds(), { sucursalId: sucursalA.id });
    const curso = await crearCurso(ds(), { titulo: 'Ventas' });
    await crearContenidoMinimo(ds(), curso.id);
    await ds().query(`UPDATE cursos SET fecha_limite = '2030-12-12' WHERE id = $1`, [curso.id]);
    await http().post(`/api/v1/cursos/${curso.id}/destinos`).set('Cookie', superCookie).send({ tipo: 'TODOS' }).expect(201);
    await http().post(`/api/v1/cursos/${curso.id}/publicar`).set('Cookie', superCookie).expect(200);
    await http().post(`/api/v1/cursos/${curso.id}/destinos`).set('Cookie', superCookie).send({ tipo: 'SUCURSAL', sucursalId: sucursalA.id }).expect(201);

    expect(await avisosEnBase(empleado.id)).toEqual([
      { tipo: 'CURSO_ASIGNADO', mensaje: '«Ventas» ya está en Mis cursos. Tienes hasta el 12 de diciembre para completarlo.' },
    ]);
  });

  it('un empleado que recibe el curso en la tarea nocturna también recibe su aviso', async () => {
    const nuevo = await crearEmpleado(ds(), { sucursalId: 1 });
    const sab = e2e.app.get(SabRepository);
    const todas = await sab.personasVigentes({ sinLimite: true, sucursalIds: [] });
    vi.spyOn(sab, 'personasVigentes').mockResolvedValueOnce(todas.filter((p) => p.idUsuario !== nuevo.sabUsuarioId)).mockResolvedValueOnce(todas.filter((p) => p.idUsuario !== nuevo.sabUsuarioId));
    await publicarParaTodos('Seguridad');
    expect(await avisosEnBase(nuevo.id)).toEqual([]);

    await e2e.app.get(AsignacionesService).sincronizarTodo();
    expect((await avisosEnBase(nuevo.id)).map((a) => a.tipo)).toEqual(['CURSO_ASIGNADO']);
  });

  it('"por vencer" avisa una sola vez y solo dentro de los días configurados, sin vencidos ni completados', async () => {
    const { sucursalA } = await crearDosSucursales(ds());
    const empleado = await crearEmpleado(ds(), { sucursalId: sucursalA.id });
    const cookie = await iniciarSesion(e2e.app, empleado);
    const hoy = `(now() AT TIME ZONE 'America/Mexico_City')::date`;
    const cerca = await publicarParaTodos('Cerca');
    const hoyVence = await publicarParaTodos('Hoy');
    const lejos = await publicarParaTodos('Lejos');
    const vencido = await publicarParaTodos('Vencido');
    const completado = await publicarParaTodos('Completado');
    await ds().query(`UPDATE cursos SET fecha_limite = ${hoy} + 3 WHERE id = ANY($1)`, [[cerca, completado]]);
    await ds().query(`UPDATE cursos SET fecha_limite = ${hoy} WHERE id = $1`, [hoyVence]);
    await ds().query(`UPDATE cursos SET fecha_limite = ${hoy} + 8 WHERE id = $1`, [lejos]);
    await ds().query(`UPDATE cursos SET fecha_limite = ${hoy} - 1 WHERE id = $1`, [vencido]);
    await aprobarCurso(cookie, completado);

    const servicio = e2e.app.get(NotificacionesService);
    await servicio.avisarPorVencer();
    await servicio.avisarPorVencer();

    const porVencer = await ds().query(
      `SELECT curso_id AS "cursoId", mensaje FROM notificaciones WHERE usuario_id = $1 AND tipo = 'CURSO_POR_VENCER' ORDER BY mensaje`,
      [empleado.id],
    );
    expect(porVencer).toEqual([
      { cursoId: cerca, mensaje: expect.stringMatching(/^«Cerca» vence el \d{1,2} de [a-z]+\. Complétalo para obtener tu certificado\.$/) },
      { cursoId: hoyVence, mensaje: '«Hoy» vence hoy. Complétalo para obtener tu certificado.' },
    ]);
  });

  it('"por vencer" no avisa a quien ya se dio de baja en SAB', async () => {
    const { sucursalA } = await crearDosSucursales(ds());
    const activo = await crearEmpleado(ds(), { sucursalId: sucursalA.id });
    const deBaja = await crearEmpleado(ds(), { sucursalId: sucursalA.id });
    const curso = await publicarParaTodos('Cerca');
    await ds().query(`UPDATE cursos SET fecha_limite = (now() AT TIME ZONE 'America/Mexico_City')::date + 3 WHERE id = $1`, [curso]);

    const sab = e2e.app.get(SabRepository);
    const todas = await sab.personasVigentes({ sinLimite: true, sucursalIds: [] });
    vi.spyOn(sab, 'personasVigentes').mockResolvedValueOnce(todas.filter((p) => p.idUsuario !== deBaja.sabUsuarioId));
    await e2e.app.get(NotificacionesService).avisarPorVencer();

    const avisados: { usuarioId: string }[] = await ds().query(
      `SELECT usuario_id AS "usuarioId" FROM notificaciones WHERE tipo = 'CURSO_POR_VENCER' AND usuario_id = ANY($1)`,
      [[activo.id, deBaja.id]],
    );
    expect(avisados).toEqual([{ usuarioId: activo.id }]);
  });

  it('cada quien ve y marca solo los suyos; el superusuario no tiene avisos y quien entra como el empleado solo los ve', async () => {
    const { sucursalA, adminA } = await crearDosSucursales(ds());
    const empleado = await crearEmpleado(ds(), { sucursalId: sucursalA.id });
    const otro = await crearEmpleado(ds(), { sucursalId: sucursalA.id });
    await publicarParaTodos('Privado');
    const [ajeno] = await avisos(await iniciarSesion(e2e.app, otro));
    const cookie = await iniciarSesion(e2e.app, empleado);

    const respuesta = await http().post(`/api/v1/notificaciones/${ajeno.id}/leer`).set('Cookie', cookie).expect(404);
    expect(respuesta.body.code).toBe('NOTIFICACION_NO_ENCONTRADA');
    expect(await noLeidas(cookie)).toBe(1);

    //el administrador tambien lo recibe: solo ve el suyo
    expect(await avisos(await iniciarSesion(e2e.app, adminA))).toHaveLength(1);
    await http().get('/api/v1/notificaciones').set('Cookie', superCookie).expect(403);

    const comoEmpleado = cookieDe((await http().post(`/api/v1/auth/entrar-como/${empleado.sabUsuarioId}`).set('Cookie', superCookie).expect(200)).headers['set-cookie']);
    const [mio] = await avisos(comoEmpleado);
    await http().post(`/api/v1/notificaciones/${mio.id}/leer`).set('Cookie', comoEmpleado).expect(403);
    await http().post('/api/v1/notificaciones/leer-todas').set('Cookie', comoEmpleado).expect(403);
    expect(await noLeidas(cookie)).toBe(1);
  });
});
