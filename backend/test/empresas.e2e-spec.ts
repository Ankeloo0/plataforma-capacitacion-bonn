import request from 'supertest';
import { TODOS_LOS_PERMISOS } from '../src/common/constants/permisos.js';
import { crearAppE2e, type AppE2e } from './e2e/app.js';
import { limpiarBase } from './e2e/base-de-datos.js';
import { crearAdministrador, obtenerSuperusuario, vigentes } from './e2e/fabricas.js';
import { iniciarSesion } from './e2e/sesion.js';

//el logotipo y la firma se prueban en certificados.e2e-spec.ts
describe('Empresas de SAB y su configuración', () => {
  let e2e: AppE2e;
  let superCookie: string;
  const http = () => request(e2e.app.getHttpServer());
  const configurar = (id: number | string, datos: object) => http().patch(`/api/v1/empresas/${id}`).set('Cookie', superCookie).send(datos);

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

  it('salen de SAB, también las inactivas, con sus sucursales y empleados activos', async () => {
    const { body } = await http().get('/api/v1/empresas').set('Cookie', superCookie).expect(200);
    expect(body.map((e: { id: number }) => e.id).sort()).toEqual([1, 2, 3, 4, 5]);
    const porId = new Map(body.map((e: { id: number }) => [e.id, e]));
    expect(porId.get(3)).toEqual({
      id: 3,
      nombre: 'Empresa Kia de Prueba',
      activo: true,
      sucursalesActivas: 2,
      empleadosActivos: (await vigentes(e2e.app, (p) => p.idEmpresa === 3)).length,
      prefijoFolio: 'E3',
      logoUrl: null,
      firmaUrl: null,
      firmanteNombre: null,
      firmanteCargo: null,
      actualizadoEn: null,
      actualizadoPor: null,
    });
    expect(porId.get(5)).toMatchObject({ activo: false, empleadosActivos: 0 });
  });

  it('guarda el prefijo en mayúsculas y el firmante, con quién lo hizo', async () => {
    const { body } = await configurar(1, { prefijoFolio: ' gb ', firmanteNombre: ' Laura Peña ' }).expect(200);
    expect(body).toMatchObject({ nombre: 'Automotriz Bonn', prefijoFolio: 'GB', firmanteNombre: 'Laura Peña', actualizadoPor: expect.any(String) });
    //lo que no se envia no cambia
    expect((await configurar(1, { firmanteCargo: 'RH' }).expect(200)).body).toMatchObject({ prefijoFolio: 'GB', firmanteNombre: 'Laura Peña', firmanteCargo: 'RH' });
    expect(await e2e.dataSource.query(`SELECT sab_empresa_id FROM empresas`)).toEqual([{ sab_empresa_id: 1 }]);
  });

  it('el prefijo es único y no puede ser el provisional de otra empresa', async () => {
    await configurar(1, { prefijoFolio: 'GB' }).expect(200);
    expect((await configurar(2, { prefijoFolio: 'GB' }).expect(409)).body.code).toBe('EMPRESA_PREFIJO_DUPLICADO');
    expect((await configurar(2, { prefijoFolio: 'E3' }).expect(409)).body.code).toBe('EMPRESA_PREFIJO_DUPLICADO');
    await configurar(2, { prefijoFolio: 'E2' }).expect(200);
    await configurar(2, { prefijoFolio: 'G' }).expect(400);
    await configurar(2, { prefijoFolio: null }).expect(400);
  });

  it('no cambia los datos de SAB, y una empresa que no existe es 404', async () => {
    await configurar(1, { nombre: 'Otra' }).expect(400);
    await http().post('/api/v1/empresas').set('Cookie', superCookie).send({ nombre: 'Otra' }).expect(404);
    await configurar(999, { prefijoFolio: 'GB' }).expect(404);
    await http().get('/api/v1/empresas/999').set('Cookie', superCookie).expect(404);
    await configurar('x', {}).expect(400);
  });

  it('un administrador no las ve ni las configura, aunque tenga todos los permisos', async () => {
    const cookie = await iniciarSesion(e2e.app, await crearAdministrador(e2e.dataSource, { permisos: TODOS_LOS_PERMISOS, sucursalIds: [1] }));
    await http().get('/api/v1/empresas').set('Cookie', cookie).expect(403);
    await http().get('/api/v1/empresas/1').set('Cookie', cookie).expect(403);
    await http().patch('/api/v1/empresas/1').set('Cookie', cookie).send({ prefijoFolio: 'GB' }).expect(403);
  });
});
