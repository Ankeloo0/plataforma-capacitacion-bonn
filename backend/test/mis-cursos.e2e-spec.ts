import sharp from 'sharp';
import request from 'supertest';
import { crearAppE2e, type AppE2e } from './e2e/app.js';
import { limpiarBase } from './e2e/base-de-datos.js';
import { crearAdministrador, crearContenidoMinimo, crearCurso, crearDosSucursales, crearEmpleado, obtenerSuperusuario, PUESTOS } from './e2e/fabricas.js';
import { iniciarSesion } from './e2e/sesion.js';

describe('Mis cursos del empleado', () => {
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

  async function hoyMas(dias: number): Promise<string> {
    const [{ fecha }] = await e2e.dataSource.query(`SELECT to_char((now() AT TIME ZONE $1)::date + $2::int, 'YYYY-MM-DD') AS fecha`, [
      process.env.TZ ?? 'America/Mexico_City',
      dias,
    ]);
    return fecha;
  }

  async function cursoPublicado(datos: Record<string, unknown>, extra: { obligatorio?: boolean; fechaLimite?: string; titulo?: string } = {}) {
    const curso = await crearCurso(e2e.dataSource, { titulo: extra.titulo });
    await crearContenidoMinimo(e2e.dataSource, curso.id);
    await e2e.dataSource.query(`UPDATE cursos SET es_obligatorio = $2, fecha_limite = $3 WHERE id = $1`, [
      curso.id,
      extra.obligatorio ?? false,
      extra.fechaLimite ?? null,
    ]);
    await http().post(`/api/v1/cursos/${curso.id}/destinos`).set('Cookie', superCookie).send(datos).expect(201);
    await http().post(`/api/v1/cursos/${curso.id}/publicar`).set('Cookie', superCookie).expect(200);
    return curso;
  }

  const misCursos = async (cookie: string, query: Record<string, string> = {}) =>
    (await http().get('/api/v1/mis-cursos').query(query).set('Cookie', cookie).expect(200)).body;

  it('un jefe de taller ve el curso, lo abre y consulta sus materiales', async () => {
    const { marca, sucursalA } = await crearDosSucursales(e2e.dataSource);
    const { jefe, vendedor } = PUESTOS;
    const curso = await cursoPublicado({ tipo: 'MARCA', marcaId: marca.id, puestoId: jefe.id, diasParaCompletar: 30 });
    //un tema y un material ocultos no se ven
    const [tema] = await e2e.dataSource.query(`SELECT id FROM temas WHERE curso_id = $1`, [curso.id]);
    const superusuario = await obtenerSuperusuario(e2e.dataSource);
    await e2e.dataSource.query(
      `INSERT INTO materiales (tema_id, titulo, tipo, orden, url_externa, activo, creado_por)
       VALUES ($1, 'Oculto', 'ENLACE', 2, 'https://example.com/oculto', false, $2)`,
      [tema.id, superusuario.id],
    );
    await e2e.dataSource.query(`INSERT INTO temas (curso_id, titulo, orden, activo, creado_por) VALUES ($1, 'Tema oculto', 2, false, $2)`, [
      curso.id,
      superusuario.id,
    ]);

    const nuevo = await crearEmpleado(e2e.dataSource, { sucursalId: sucursalA.id, puestoId: jefe.id });
    const otro = await crearEmpleado(e2e.dataSource, { sucursalId: sucursalA.id, puestoId: vendedor.id });
    const cookie = await iniciarSesion(e2e.app, nuevo);

    const lista = await misCursos(cookie);
    expect(lista.meta.total).toBe(1);
    expect(lista.data[0]).toMatchObject({
      id: curso.id,
      fechaLimite: await hoyMas(30),
      estado: 'NO_INICIADO',
      temas: 1,
      portadaUrl: null,
    });
    expect(lista.data[0].asignadoEn).toEqual(expect.any(String));

    const detalle = (await http().get(`/api/v1/mis-cursos/${curso.id}`).set('Cookie', cookie).expect(200)).body;
    expect(detalle.contenido.map((t: { titulo: string }) => t.titulo)).toEqual(['Tema']);
    expect(detalle.contenido[0].materiales.map((m: { titulo: string }) => m.titulo)).toEqual(['Enlace']);

    const cookieOtro = await iniciarSesion(e2e.app, otro);
    expect((await misCursos(cookieOtro)).meta.total).toBe(0);
    expect((await http().get(`/api/v1/mis-cursos/${curso.id}`).set('Cookie', cookieOtro).expect(404)).body.code).toBe('CURSO_NO_ENCONTRADO');
  });

  it('solo publicados, una vez aunque lleguen por dos destinos; obligatorios y próximos a vencer primero, con filtros', async () => {
    const { empresaA, sucursalA } = await crearDosSucursales(e2e.dataSource);
    const empleado = await crearEmpleado(e2e.dataSource, { sucursalId: sucursalA.id });
    const todos = { tipo: 'TODOS' };
    const obligatorio = await cursoPublicado(todos, { obligatorio: true, titulo: 'Obligatorio sin fecha' });
    const vencido = await cursoPublicado(todos, { obligatorio: true, fechaLimite: await hoyMas(-3), titulo: 'Obligatorio vencido' });
    const porVencer = await cursoPublicado(todos, { fechaLimite: await hoyMas(5), titulo: 'Opcional con fecha' });
    //vence mucho despues de NOTIF_DIAS_ANTES_VENCER (7 por defecto): no esta por vencer
    const lejano = await cursoPublicado(todos, { fechaLimite: await hoyMas(400), titulo: 'Lejano' });
    await http()
      .post(`/api/v1/cursos/${porVencer.id}/destinos`)
      .set('Cookie', superCookie)
      .send({ tipo: 'EMPRESA', empresaId: empresaA.id })
      .expect(201);
    await crearCurso(e2e.dataSource, { titulo: 'Borrador' });
    const cookie = await iniciarSesion(e2e.app, empleado);

    const lista = await misCursos(cookie);
    expect(lista.data.map((c: { id: string }) => c.id)).toEqual([vencido.id, obligatorio.id, porVencer.id, lejano.id]);
    expect(lista.data[0].estado).toBe('VENCIDO');

    expect((await misCursos(cookie, { obligatorio: 'true' })).data.map((c: { id: string }) => c.id)).toEqual([vencido.id, obligatorio.id]);
    expect((await misCursos(cookie, { porVencer: 'true' })).data.map((c: { id: string }) => c.id)).toEqual([porVencer.id]);
    expect((await http().get('/api/v1/mis-cursos/resumen').set('Cookie', cookie).expect(200)).body.porVencer).toBe(1);
    expect((await misCursos(cookie, { search: 'opcional' })).data.map((c: { id: string }) => c.id)).toEqual([porVencer.id]);
  });

  it('un curso archivado deja de aparecer', async () => {
    const { sucursalA } = await crearDosSucursales(e2e.dataSource);
    const empleado = await crearEmpleado(e2e.dataSource, { sucursalId: sucursalA.id });
    const curso = await cursoPublicado({ tipo: 'SUCURSAL', sucursalId: sucursalA.id });
    await http().post(`/api/v1/cursos/${curso.id}/archivar`).set('Cookie', superCookie).expect(200);
    const cookie = await iniciarSesion(e2e.app, empleado);
    expect((await misCursos(cookie)).meta.total).toBe(0);
    await http().get(`/api/v1/mis-cursos/${curso.id}`).set('Cookie', cookie).expect(404);
  });

  it('la portada de un curso la ve el empleado que lo recibe, y no otro', async () => {
    const { sucursalA, sucursalB } = await crearDosSucursales(e2e.dataSource);
    const conCurso = await crearEmpleado(e2e.dataSource, { sucursalId: sucursalA.id });
    const sinCurso = await crearEmpleado(e2e.dataSource, { sucursalId: sucursalB.id });
    const curso = await cursoPublicado({ tipo: 'SUCURSAL', sucursalId: sucursalA.id });
    const portada = await sharp({ create: { width: 320, height: 180, channels: 3, background: '#1060a0' } }).jpeg().toBuffer();
    await http().put(`/api/v1/cursos/${curso.id}/portada`).set('Cookie', superCookie).attach('portada', portada, 'portada.jpg').expect(200);

    const cookie = await iniciarSesion(e2e.app, conCurso);
    const cookieSin = await iniciarSesion(e2e.app, sinCurso);
    const { portadaUrl } = (await misCursos(cookie)).data[0];
    expect(portadaUrl).toMatch(/^\/api\/v1\/archivos\/[0-9a-f-]{36}\/contenido$/);
    await http().get(portadaUrl).set('Cookie', cookie).expect(200);
    await http().get(portadaUrl).set('Cookie', cookieSin).expect(404);
  });

  it('un administrador también toma cursos, aunque no opere su propia sucursal; el superusuario ve solo los que recibe', async () => {
    const admin = await crearAdministrador(e2e.dataSource);
    const curso = await cursoPublicado({ tipo: 'SUCURSAL', sucursalId: admin.sucursalId });
    const cookie = await iniciarSesion(e2e.app, admin);
    expect((await misCursos(cookie)).data.map((c: { id: string }) => c.id)).toEqual([curso.id]);
    await http().get(`/api/v1/mis-cursos/${curso.id}`).set('Cookie', cookie).expect(200);
    //tomarlo no le da acceso a administrarlo
    await http().get(`/api/v1/cursos/${curso.id}/destinos`).set('Cookie', cookie).expect(404);
    expect((await misCursos(superCookie)).data).toEqual([]);
  });
});
