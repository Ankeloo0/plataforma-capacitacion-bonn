import request from 'supertest';
import { PERMISOS } from '../src/common/constants/permisos.js';
import { crearAppE2e, type AppE2e } from './e2e/app.js';
import { limpiarBase } from './e2e/base-de-datos.js';
import { crearAdministrador, crearDosSucursales, crearEmpleado, obtenerSuperusuario } from './e2e/fabricas.js';
import { cookieDe, iniciarSesion } from './e2e/sesion.js';

describe('Entrar como un empleado', () => {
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

  const entrar = (empleadoId: string, cookie = superCookie) =>
    http().post(`/api/v1/auth/entrar-como/${empleadoId}`).set('Cookie', cookie);
  const me = (cookie: string) => http().get('/api/v1/auth/me').set('Cookie', cookie);
  const accesos = () => e2e.dataSource.query(`SELECT usuario_id, empleado_id, fin FROM accesos_como_empleado`);

  it('el superusuario entra sin contraseña, solo ve, y vuelve a su cuenta', async () => {
    const { sucursalA } = await crearDosSucursales(e2e.dataSource);
    const empleado = await crearEmpleado(e2e.dataSource, { sucursalId: sucursalA.id, debeCambiarPassword: true });
    const superusuario = await obtenerSuperusuario(e2e.dataSource);

    const respuesta = await entrar(empleado.empleadoId).expect(200);
    expect(respuesta.body).toMatchObject({ id: empleado.id, rol: 'EMPLEADO', entradoPor: { id: superusuario.id } });
    const cookie = cookieDe(respuesta.headers['set-cookie']);

    //con contrasena temporal tampoco le pide crearla
    expect((await me(cookie).expect(200)).body.entradoPor.id).toBe(superusuario.id);
    await http().get('/api/v1/mis-cursos').set('Cookie', cookie).expect(200);
    const cambio = await http()
      .post('/api/v1/auth/cambiar-password')
      .set('Cookie', cookie)
      .send({ passwordActual: 'x', passwordNueva: 'OtraClave123' })
      .expect(403);
    expect(cambio.body.code).toBe('SOLO_LECTURA_ENTRANDO_COMO');

    const vuelta = await http().post('/api/v1/auth/volver').set('Cookie', cookie).expect(200);
    expect(vuelta.body).toMatchObject({ id: superusuario.id, entradoPor: null });
    await me(cookieDe(vuelta.headers['set-cookie'])).expect(200);

    //el token del empleado deja de servir aunque alguien lo haya copiado
    await me(cookie).expect(401);
    expect(await accesos()).toEqual([{ usuario_id: superusuario.id, empleado_id: empleado.empleadoId, fin: expect.any(Date) }]);
    const [{ ultimo_acceso_en }] = await e2e.dataSource.query(`SELECT ultimo_acceso_en FROM usuarios WHERE id = $1`, [empleado.id]);
    expect(ultimo_acceso_en).toBeNull();
  });

  it('un administrador necesita el permiso y solo entra a empleados de sus sucursales', async () => {
    const { sucursalA, sucursalB, adminA } = await crearDosSucursales(e2e.dataSource);
    const deA = await crearEmpleado(e2e.dataSource, { sucursalId: sucursalA.id });
    const deB = await crearEmpleado(e2e.dataSource, { sucursalId: sucursalB.id });
    const cookieA = await iniciarSesion(e2e.app, adminA);

    await entrar(deB.empleadoId, cookieA).expect(404);
    await entrar(deA.empleadoId, cookieA).expect(200);

    const sinPermiso = await crearAdministrador(e2e.dataSource, {
      permisos: [PERMISOS.EMPLEADOS_VER],
      sucursalIds: [sucursalA.id],
    });
    expect((await entrar(deA.empleadoId, await iniciarSesion(e2e.app, sinPermiso)).expect(403)).body.code).toBe('SIN_PERMISO');
  });

  it('quitarle el permiso al administrador corta el acceso al momento', async () => {
    const { sucursalA, adminA } = await crearDosSucursales(e2e.dataSource);
    const empleado = await crearEmpleado(e2e.dataSource, { sucursalId: sucursalA.id });
    const cookie = cookieDe((await entrar(empleado.empleadoId, await iniciarSesion(e2e.app, adminA)).expect(200)).headers['set-cookie']);
    await me(cookie).expect(200);

    await e2e.dataSource.query(`DELETE FROM usuarios_permisos WHERE usuario_id = $1 AND permiso = $2`, [
      adminA.id,
      PERMISOS.EMPLEADOS_ENTRAR_COMO,
    ]);
    await me(cookie).expect(401);
  });

  it('no entra a un empleado dado de baja y cerrar sesión cierra el acceso', async () => {
    const { sucursalA } = await crearDosSucursales(e2e.dataSource);
    const baja = await crearEmpleado(e2e.dataSource, { sucursalId: sucursalA.id });
    await e2e.dataSource.query(`UPDATE usuarios SET activo = false WHERE id = $1`, [baja.id]);
    expect((await entrar(baja.empleadoId).expect(422)).body.code).toBe('EMPLEADO_INACTIVO');

    const activo = await crearEmpleado(e2e.dataSource, { sucursalId: sucursalA.id });
    const cookie = cookieDe((await entrar(activo.empleadoId).expect(200)).headers['set-cookie']);
    await http().post('/api/v1/auth/logout').set('Cookie', cookie).expect(204);
    expect((await accesos())[0].fin).toBeInstanceOf(Date);
  });
});
