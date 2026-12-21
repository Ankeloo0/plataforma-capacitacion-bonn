import request from 'supertest';
import { PERMISOS } from '../src/common/constants/permisos.js';
import { crearAppE2e, type AppE2e } from './e2e/app.js';
import { limpiarBase } from './e2e/base-de-datos.js';
import { crearAdministrador, obtenerSuperusuario } from './e2e/fabricas.js';
import { iniciarSesion } from './e2e/sesion.js';

describe('Marcas de SAB y su configuración', () => {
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

  it('salen de SAB, con las sucursales y empresas activas a las que afecta un cambio', async () => {
    const { body } = await http().get('/api/v1/marcas').set('Cookie', superCookie).expect(200);
    expect(body.map((m: { nombre: string }) => m.nombre)).toEqual(['BYD', 'Kia', 'Multimarca', 'Volkswagen']);
    expect(body[3]).toEqual({
      id: 1,
      nombre: 'Volkswagen',
      activo: true,
      sucursales: 3,
      empresas: 2,
      logoUrl: null,
      instruccionesAsistente: null,
      actualizadoEn: null,
      actualizadoPor: null,
    });
    //ni la sucursal inactiva de Kia ni la de la empresa cerrada
    expect(body[1]).toMatchObject({ sucursales: 2, empresas: 1 });
    expect(body[2]).toMatchObject({ sucursales: 1, empresas: 1 });
  });

  it('el superusuario guarda y borra las instrucciones del asistente', async () => {
    const guardar = (instruccionesAsistente: string) =>
      http().patch('/api/v1/marcas/1').set('Cookie', superCookie).send({ instruccionesAsistente }).expect(200);
    expect((await guardar(' Usa el vocabulario de VW. ')).body).toMatchObject({
      nombre: 'Volkswagen',
      instruccionesAsistente: 'Usa el vocabulario de VW.',
      actualizadoEn: expect.any(String),
      actualizadoPor: expect.any(String),
    });
    expect((await guardar('')).body.instruccionesAsistente).toBeNull();
    expect(await e2e.dataSource.query(`SELECT sab_marca_id FROM marcas`)).toEqual([{ sab_marca_id: 1 }]);
  });

  it('no cambia los datos de SAB, y una marca que no existe es 404', async () => {
    await http().patch('/api/v1/marcas/1').set('Cookie', superCookie).send({ nombre: 'Otra' }).expect(400);
    await http().post('/api/v1/marcas').set('Cookie', superCookie).send({ nombre: 'Seat' }).expect(404);
    await http().get('/api/v1/marcas/999').set('Cookie', superCookie).expect(404);
    await http().patch('/api/v1/marcas/999').set('Cookie', superCookie).send({ instruccionesAsistente: 'x' }).expect(404);
    await http().get('/api/v1/marcas/x').set('Cookie', superCookie).expect(400);
  });

  it('un administrador con "Gestionar marcas" las configura; sin el permiso solo las lista', async () => {
    const conPermiso = await crearAdministrador(e2e.dataSource, { permisos: [PERMISOS.MARCAS_GESTIONAR] });
    const cookieCon = await iniciarSesion(e2e.app, conPermiso);
    const cookieSin = await iniciarSesion(e2e.app, await crearAdministrador(e2e.dataSource, { permisos: [PERMISOS.REPORTES_VER] }));

    const editada = await http().patch('/api/v1/marcas/2').set('Cookie', cookieCon).send({ instruccionesAsistente: 'Kia' }).expect(200);
    expect(editada.body.actualizadoPor).toBe(conPermiso.nombre);

    await http().get('/api/v1/marcas').set('Cookie', cookieSin).expect(200);
    await http().get('/api/v1/marcas/2').set('Cookie', cookieSin).expect(403);
    await http().patch('/api/v1/marcas/2').set('Cookie', cookieSin).send({ instruccionesAsistente: 'x' }).expect(403);
  });
});
