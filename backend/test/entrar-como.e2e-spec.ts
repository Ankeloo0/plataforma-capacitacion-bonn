import request from 'supertest';
import { SabRepository } from '../src/modules/sab/sab.repository.js';
import { crearAppE2e, type AppE2e } from './e2e/app.js';
import { limpiarBase } from './e2e/base-de-datos.js';
import { crearUsuario, PERSONAS, type PersonaPrueba } from './e2e/personas-sab.js';
import { cookieDe, iniciarSesion } from './e2e/sesion.js';

describe('Entrar como un empleado', () => {
  let e2e: AppE2e;
  let superId: string;
  let superCookie: string;
  const http = () => request(e2e.app.getHttpServer());

  beforeAll(async () => {
    e2e = await crearAppE2e();
  });

  beforeEach(async () => {
    await limpiarBase(e2e.dataSource);
    superId = await crearUsuario(e2e.dataSource, PERSONAS.superusuario);
    superCookie = await iniciarSesion(e2e.app, PERSONAS.superusuario);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  afterAll(async () => {
    await limpiarBase(e2e.dataSource);
    await e2e.app.close();
  });

  const entrar = ({ sabUsuarioId }: PersonaPrueba, cookie = superCookie) =>
    http().post(`/api/v1/auth/entrar-como/${sabUsuarioId}`).set('Cookie', cookie);
  const me = (cookie: string) => http().get('/api/v1/auth/me').set('Cookie', cookie);
  const accesos = () => e2e.dataSource.query(`SELECT usuario_id, empleado_id, fin FROM accesos_como_empleado`);

  it('el superusuario entra sin contraseña a quien nunca ha entrado, solo ve, y vuelve a su cuenta', async () => {
    const respuesta = await entrar(PERSONAS.empleado).expect(200);
    expect(respuesta.body).toMatchObject({
      sabUsuarioId: 9001,
      rol: 'EMPLEADO',
      ultimoAccesoEn: null,
      entradoPor: { id: superId, nombre: 'Gerente Con rol Administrador' },
    });
    const cookie = cookieDe(respuesta.headers['set-cookie']);

    expect((await me(cookie).expect(200)).body.entradoPor.id).toBe(superId);
    expect((await http().delete('/api/v1/perfil/foto').set('Cookie', cookie).expect(403)).body.code).toBe('SOLO_LECTURA_ENTRANDO_COMO');

    const vuelta = await http().post('/api/v1/auth/volver').set('Cookie', cookie).expect(200);
    expect(vuelta.body).toMatchObject({ id: superId, entradoPor: null });
    await me(cookieDe(vuelta.headers['set-cookie'])).expect(200);

    //el token del empleado deja de servir aunque alguien lo haya copiado
    await me(cookie).expect(401);
    expect(await accesos()).toEqual([{ usuario_id: superId, empleado_id: respuesta.body.id, fin: expect.any(Date) }]);
  });

  it('el administrador solo entra a empleados sin rol de sus sucursales, y el instructor no entra', async () => {
    await crearUsuario(e2e.dataSource, PERSONAS.admin);
    const cookie = await iniciarSesion(e2e.app, PERSONAS.admin);
    await entrar(PERSONAS.empleadoDeOtraEmpresa, cookie).expect(404);
    await entrar(PERSONAS.instructor, cookie).expect(404);
    await entrar(PERSONAS.superusuario, cookie).expect(404);
    await entrar(PERSONAS.empleado, cookie).expect(200);

    const sinPermiso = await iniciarSesion(e2e.app, PERSONAS.instructor);
    expect((await entrar(PERSONAS.empleado, sinPermiso).expect(403)).body.code).toBe('SIN_PERMISO');
  });

  it('quitarle la sucursal en SAB, o cambiarlo a instructor, corta el acceso al momento', async () => {
    await crearUsuario(e2e.dataSource, PERSONAS.admin);
    const cookie = cookieDe((await entrar(PERSONAS.empleado, await iniciarSesion(e2e.app, PERSONAS.admin)).expect(200)).headers['set-cookie']);
    await me(cookie).expect(200);

    const sab = e2e.app.get(SabRepository);
    const leerAcceso = sab.leerAcceso.bind(sab);
    const sinSucursal = vi.spyOn(sab, 'leerAcceso').mockImplementation(async (id) => ({ ...(await leerAcceso(id)), idsSucursales: [2] }));
    await me(cookie).expect(401);
    sinSucursal.mockRestore();
    await me(cookie).expect(200);

    vi.spyOn(sab, 'leerAcceso').mockImplementation(async (id) => {
      const acceso = await leerAcceso(id);
      return id === PERSONAS.admin.sabUsuarioId ? { ...acceso, roles: ['INSTRUCTOR'] } : acceso;
    });
    await me(cookie).expect(401);
  });

  it('si el empleado recibe un rol en SAB, quien entró como él no toma sus permisos', async () => {
    const cookie = cookieDe((await entrar(PERSONAS.empleado).expect(200)).headers['set-cookie']);
    vi.spyOn(e2e.app.get(SabRepository), 'leerAcceso').mockResolvedValue({ roles: ['ADMIN'], idsSucursales: [1] });
    await me(cookie).expect(401);
  });

  it('no entra a un empleado dado de baja y cerrar sesión cierra el acceso', async () => {
    expect((await entrar(PERSONAS.deBaja).expect(422)).body.code).toBe('EMPLEADO_INACTIVO');

    const cookie = cookieDe((await entrar(PERSONAS.empleado).expect(200)).headers['set-cookie']);
    await http().post('/api/v1/auth/logout').set('Cookie', cookie).expect(204);
    expect((await accesos())[0].fin).toBeInstanceOf(Date);
  });
});
