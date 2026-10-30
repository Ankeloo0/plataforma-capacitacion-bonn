import sharp from 'sharp';
import request from 'supertest';
import { crearAppE2e, type AppE2e } from './e2e/app.js';
import { limpiarBase } from './e2e/base-de-datos.js';
import {
  crearArea,
  crearContenidoMinimo,
  crearCurso,
  crearDosSucursales,
  crearEmpleado,
  crearMarca,
  crearSucursal,
  obtenerSuperusuario,
} from './e2e/fabricas.js';
import { iniciarSesion } from './e2e/sesion.js';

describe('Cursos del administrador con destinos', () => {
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

  async function cursoConContenido(creadoPor?: string) {
    const curso = await crearCurso(e2e.dataSource, { creadoPor });
    await crearContenidoMinimo(e2e.dataSource, curso.id);
    return curso;
  }

  const agregar = (cursoId: string, datos: Record<string, unknown>, cookie = superCookie) =>
    http().post(`/api/v1/cursos/${cursoId}/destinos`).set('Cookie', cookie).send(datos);

  const ver = (cursoId: string, cookie: string) => http().get(`/api/v1/cursos/${cursoId}`).set('Cookie', cookie);

  const listar = async (cookie: string, query: Record<string, string> = {}) =>
    ((await http().get('/api/v1/cursos').query(query).set('Cookie', cookie).expect(200)).body.data as { id: string }[]).map((c) => c.id);

  it('el administrador agrega un destino para su área de Ventas en un curso de marca, sin editarlo ni crear destinos de marca', async () => {
    const { marca, sucursalA, adminA } = await crearDosSucursales(e2e.dataSource);
    const ventas = await crearArea(e2e.dataSource, { nombre: 'Ventas' });
    const curso = await cursoConContenido();
    await agregar(curso.id, { tipo: 'MARCA', marcaId: marca.id }).expect(201);
    await http().post(`/api/v1/cursos/${curso.id}/publicar`).set('Cookie', superCookie).expect(200);
    const cookieA = await iniciarSesion(e2e.app, adminA);

    expect(await listar(cookieA)).toContain(curso.id);
    expect((await ver(curso.id, cookieA).expect(200)).body).toMatchObject({ puedeEditar: false, puedePublicar: false, puedeArchivar: false });

    await agregar(curso.id, { tipo: 'SUCURSAL', sucursalId: sucursalA.id, areaId: ventas.id }, cookieA).expect(201);
    const { actualizadoEn } = (await ver(curso.id, cookieA)).body;
    expect(
      (await http().patch(`/api/v1/cursos/${curso.id}`).set('Cookie', cookieA).send({ titulo: 'Otro', actualizadoEn }).expect(403)).body.code,
    ).toBe('CURSO_NO_EDITABLE');
    expect((await agregar(curso.id, { tipo: 'MARCA', marcaId: marca.id }, cookieA).expect(403)).body.code).toBe('DESTINO_FUERA_DE_ALCANCE');
  });

  it('un curso que no llega a sus sucursales no aparece ni se abre', async () => {
    const { sucursalB, adminA } = await crearDosSucursales(e2e.dataSource);
    const curso = await cursoConContenido();
    await agregar(curso.id, { tipo: 'SUCURSAL', sucursalId: sucursalB.id }).expect(201);
    const cookieA = await iniciarSesion(e2e.app, adminA);
    expect(await listar(cookieA)).not.toContain(curso.id);
    await ver(curso.id, cookieA).expect(404);
  });

  it('otro administrador edita y publica un curso cuyos destinos son todos de sus sucursales', async () => {
    const { sucursalA, sucursalB, adminA } = await crearDosSucursales(e2e.dataSource);
    await crearEmpleado(e2e.dataSource, { sucursalId: sucursalA.id });
    const curso = await cursoConContenido();
    await agregar(curso.id, { tipo: 'SUCURSAL', sucursalId: sucursalA.id }).expect(201);
    const cookieA = await iniciarSesion(e2e.app, adminA);

    expect((await ver(curso.id, cookieA)).body).toMatchObject({ puedeEditar: true, puedePublicar: true, puedeEliminar: true });
    const publicado = await http().post(`/api/v1/cursos/${curso.id}/publicar`).set('Cookie', cookieA).expect(200);
    expect(publicado.body).toMatchObject({ estado: 'PUBLICADO', empleadosNuevos: 1 });

    //el superusuario lo comparte con otra sucursal: ya no es solo suyo
    await agregar(curso.id, { tipo: 'SUCURSAL', sucursalId: sucursalB.id }).expect(201);
    expect((await ver(curso.id, cookieA)).body).toMatchObject({ puedeEditar: false, puedeArchivar: false });
    expect((await http().post(`/api/v1/cursos/${curso.id}/archivar`).set('Cookie', cookieA).expect(403)).body.code).toBe('CURSO_NO_EDITABLE');
  });

  it('el creador edita siempre, pero con un destino fuera de sus sucursales no archiva ni elimina', async () => {
    const { sucursalA, sucursalB, adminA } = await crearDosSucursales(e2e.dataSource);
    const borrador = await cursoConContenido(adminA.id);
    const publicado = await cursoConContenido(adminA.id);
    for (const curso of [borrador, publicado]) {
      await agregar(curso.id, { tipo: 'SUCURSAL', sucursalId: sucursalA.id }).expect(201);
      await agregar(curso.id, { tipo: 'SUCURSAL', sucursalId: sucursalB.id }).expect(201);
    }
    await http().post(`/api/v1/cursos/${publicado.id}/publicar`).set('Cookie', superCookie).expect(200);
    const cookieA = await iniciarSesion(e2e.app, adminA);

    expect((await ver(publicado.id, cookieA)).body).toMatchObject({ puedeEditar: true, puedeArchivar: false });
    expect((await http().post(`/api/v1/cursos/${publicado.id}/archivar`).set('Cookie', cookieA).expect(403)).body.code).toBe(
      'CURSO_FUERA_DE_ALCANCE',
    );
    expect((await http().delete(`/api/v1/cursos/${borrador.id}`).set('Cookie', cookieA).expect(403)).body.code).toBe('CURSO_FUERA_DE_ALCANCE');
  });

  it('el administrador que creó un curso lo publica cuando llega a sus sucursales', async () => {
    const { sucursalA, adminA } = await crearDosSucursales(e2e.dataSource);
    const curso = await cursoConContenido(adminA.id);
    const cookieA = await iniciarSesion(e2e.app, adminA);

    expect((await http().post(`/api/v1/cursos/${curso.id}/publicar`).set('Cookie', cookieA).expect(422)).body.code).toBe('CURSO_SIN_DESTINO');
    expect((await agregar(curso.id, { tipo: 'SUCURSAL', sucursalId: sucursalA.id }, cookieA).expect(201)).body.empleadosNuevos).toBe(0);
    await http().post(`/api/v1/cursos/${curso.id}/publicar`).set('Cookie', cookieA).expect(200);
  });

  it('agregar un destino a un curso publicado dice a cuántos empleados les llegó por primera vez', async () => {
    const { sucursalA } = await crearDosSucursales(e2e.dataSource);
    const uno = await crearEmpleado(e2e.dataSource, { sucursalId: sucursalA.id });
    await crearEmpleado(e2e.dataSource, { sucursalId: sucursalA.id });
    const curso = await cursoConContenido();
    await http().post(`/api/v1/cursos/${curso.id}/publicar`).set('Cookie', superCookie).expect(200);

    expect((await agregar(curso.id, { tipo: 'SUCURSAL', sucursalId: sucursalA.id }).expect(201)).body.empleadosNuevos).toBe(2);
    expect((await agregar(curso.id, { tipo: 'EMPLEADO', empleadoId: uno.empleadoId }).expect(201)).body.empleadosNuevos).toBe(0);
  });

  it('advierte qué empleados reciben el curso por más de un destino, sin impedirlo', async () => {
    const { marca, sucursalA, sucursalB, adminA } = await crearDosSucursales(e2e.dataSource);
    const uno = await crearEmpleado(e2e.dataSource, { sucursalId: sucursalA.id });
    const otro = await crearEmpleado(e2e.dataSource, { sucursalId: sucursalB.id });
    const curso = await cursoConContenido();
    const repetidos = async (cookie = superCookie) =>
      (await http().get(`/api/v1/cursos/${curso.id}/destinos/repetidos`).set('Cookie', cookie).expect(200)).body;

    const deMarca = (await agregar(curso.id, { tipo: 'MARCA', marcaId: marca.id }).expect(201)).body;
    expect(await repetidos()).toEqual({ total: 0, empleados: [] });

    const deSucursal = (await agregar(curso.id, { tipo: 'SUCURSAL', sucursalId: sucursalA.id }).expect(201)).body;
    await agregar(curso.id, { tipo: 'EMPLEADO', empleadoId: otro.empleadoId }).expect(201);
    const todos = await repetidos();
    expect(todos.total).toBe(2);
    expect(todos.empleados).toEqual(
      expect.arrayContaining([expect.objectContaining({ id: uno.empleadoId, destinoIds: [deMarca.id, deSucursal.id] })]),
    );

    //el administrador solo ve a los de sus sucursales
    const cookieA = await iniciarSesion(e2e.app, adminA);
    expect((await repetidos(cookieA)).empleados.map((e: { id: string }) => e.id)).toEqual([uno.empleadoId]);

    //al retirar el destino repetido, la advertencia desaparece para ese empleado
    await http().delete(`/api/v1/destinos/${deSucursal.id}`).set('Cookie', superCookie).expect(204);
    expect((await repetidos()).empleados.map((e: { id: string }) => e.id)).toEqual([otro.empleadoId]);
  });

  it('filtra el listado por la marca o la sucursal a la que llegan sus destinos', async () => {
    const { marca, empresaA, sucursalA } = await crearDosSucursales(e2e.dataSource);
    const kia = await crearMarca(e2e.dataSource, { nombre: 'Kia' });
    const sucursalKia = await crearSucursal(e2e.dataSource, { empresaId: empresaA.id, marcaId: kia.id });
    const deMarca = await crearCurso(e2e.dataSource);
    const deKia = await crearCurso(e2e.dataSource);
    const deEmpresa = await crearCurso(e2e.dataSource);
    await crearCurso(e2e.dataSource);
    await agregar(deMarca.id, { tipo: 'MARCA', marcaId: marca.id }).expect(201);
    await agregar(deKia.id, { tipo: 'SUCURSAL', sucursalId: sucursalKia.id }).expect(201);
    await agregar(deEmpresa.id, { tipo: 'EMPRESA', empresaId: empresaA.id }).expect(201);

    expect((await listar(superCookie, { marcaId: marca.id })).sort()).toEqual([deMarca.id, deEmpresa.id].sort());
    expect((await listar(superCookie, { marcaId: kia.id })).sort()).toEqual([deKia.id, deEmpresa.id].sort());
    expect((await listar(superCookie, { sucursalId: sucursalA.id })).sort()).toEqual([deMarca.id, deEmpresa.id].sort());
  });

  it('la portada la ve el administrador al que llega el curso, y no otro', async () => {
    const { sucursalA, adminA, adminB } = await crearDosSucursales(e2e.dataSource);
    const curso = await cursoConContenido();
    await agregar(curso.id, { tipo: 'SUCURSAL', sucursalId: sucursalA.id }).expect(201);
    const portada = await sharp({ create: { width: 320, height: 180, channels: 3, background: '#1060a0' } }).jpeg().toBuffer();
    const { portadaUrl } = (
      await http().put(`/api/v1/cursos/${curso.id}/portada`).set('Cookie', superCookie).attach('portada', portada, 'portada.jpg').expect(200)
    ).body;

    const cookieA = await iniciarSesion(e2e.app, adminA);
    const cookieB = await iniciarSesion(e2e.app, adminB);
    await http().get(portadaUrl).set('Cookie', cookieA).expect(200);
    await http().get(portadaUrl).set('Cookie', cookieB).expect(404);
  });
});
