import request from 'supertest';
import { crearAppE2e, type AppE2e } from './e2e/app.js';
import { limpiarBase } from './e2e/base-de-datos.js';
import { crearAdministrador, crearEmpleado, obtenerSuperusuario } from './e2e/fabricas.js';
import { iniciarSesion } from './e2e/sesion.js';

describe('Catálogos de SAB para los selectores', () => {
  let e2e: AppE2e;
  const ver = (ruta: string, cookie: string) => request(e2e.app.getHttpServer()).get(`/api/v1/${ruta}`).set('Cookie', cookie);

  beforeAll(async () => {
    e2e = await crearAppE2e();
    await limpiarBase(e2e.dataSource);
  });

  afterAll(async () => {
    await limpiarBase(e2e.dataSource);
    await e2e.app.close();
  });

  it('áreas y puestos salen de SAB, con su estado', async () => {
    const cookie = await iniciarSesion(e2e.app, await obtenerSuperusuario(e2e.dataSource));
    expect((await ver('areas', cookie).expect(200)).body).toContainEqual({ id: 1, nombre: 'Servicio', activo: true });
    expect((await ver('puestos', cookie).expect(200)).body).toContainEqual({ id: 5, nombre: 'Asesor de ventas', activo: true });
  });

  it('el superusuario ve todas las sucursales activas; un administrador, solo las suyas; un empleado, ninguna', async () => {
    const ids = async (cookie: string) => ((await ver('sucursales', cookie).expect(200)).body as { id: number }[]).map((s) => s.id).sort((a, b) => a - b);
    const todas = await ids(await iniciarSesion(e2e.app, await obtenerSuperusuario(e2e.dataSource)));
    expect(todas).toEqual(expect.arrayContaining([1, 4]));
    expect(todas).not.toContain(9);

    expect(await ids(await iniciarSesion(e2e.app, await crearAdministrador(e2e.dataSource, { sucursalIds: [1] })))).toEqual([1]);
    expect(await ids(await iniciarSesion(e2e.app, await crearAdministrador(e2e.dataSource)))).toEqual([]);
    await ver('sucursales', await iniciarSesion(e2e.app, await crearEmpleado(e2e.dataSource, { sucursalId: 1 }))).expect(403);
  });
});
