import request from 'supertest';
import { PERMISOS, PERMISOS_INSTRUCTOR, TODOS_LOS_PERMISOS } from '../src/common/constants/permisos.js';
import { ROLES } from '../src/common/constants/roles.js';
import { crearAppE2e, type AppE2e } from './e2e/app.js';
import { limpiarBase } from './e2e/base-de-datos.js';
import { crearUsuario, PERSONAS, type PersonaPrueba } from './e2e/personas-sab.js';
import { iniciarSesion } from './e2e/sesion.js';

describe('Permisos por persona y desbloqueo', () => {
  let e2e: AppE2e;
  let superCookie: string;
  const http = () => request(e2e.app.getHttpServer());

  beforeAll(async () => {
    e2e = await crearAppE2e();
  });

  beforeEach(async () => {
    await limpiarBase(e2e.dataSource);
    await crearUsuario(e2e.dataSource, PERSONAS.superusuario);
    superCookie = await iniciarSesion(e2e.app, PERSONAS.superusuario);
  });

  afterAll(async () => {
    await limpiarBase(e2e.dataSource);
    await e2e.app.close();
  });

  const ver = ({ sabUsuarioId }: PersonaPrueba, cookie = superCookie) =>
    http().get(`/api/v1/empleados/${sabUsuarioId}/permisos`).set('Cookie', cookie);
  const marcar = ({ sabUsuarioId }: PersonaPrueba, permisos: string[], cookie = superCookie) =>
    http().put(`/api/v1/empleados/${sabUsuarioId}/permisos`).set('Cookie', cookie).send({ permisos });

  it('el catálogo trae los 11 permisos y los 8 del instructor', async () => {
    const { body } = await http().get('/api/v1/permisos/catalogo').set('Cookie', superCookie).expect(200);
    expect(body.permisos.map((p: { permiso: string }) => p.permiso).sort()).toEqual([...TODOS_LOS_PERMISOS].sort());
    expect(body.permisos).toHaveLength(11);
    expect(body.permisosInstructor).toHaveLength(8);
  });

  it('la base acepta todos los permisos del catálogo', async () => {
    expect((await marcar(PERSONAS.admin, TODOS_LOS_PERMISOS).expect(200)).body.permisos.sort()).toEqual([...TODOS_LOS_PERMISOS].sort());
  });

  it('marca permisos a quien nunca ha entrado y tienen efecto en su sesión sin cerrarla', async () => {
    expect((await ver(PERSONAS.admin).expect(200)).body).toMatchObject({ rol: ROLES.ADMIN, permisos: [], sucursales: [{ id: 1 }, { id: 2 }] });
    const cookie = await iniciarSesion(e2e.app, PERSONAS.admin);

    await marcar(PERSONAS.admin, [PERMISOS.REPORTES_VER, PERMISOS.EMPLEADOS_VER]).expect(200);
    await marcar(PERSONAS.admin, [PERMISOS.REPORTES_VER]).expect(200);
    expect((await http().get('/api/v1/auth/me').set('Cookie', cookie).expect(200)).body.permisos).toEqual([PERMISOS.REPORTES_VER]);
  });

  it('el instructor solo admite los suyos; con los dos roles aplica el límite del administrador', async () => {
    await marcar(PERSONAS.instructor, PERMISOS_INSTRUCTOR).expect(200);
    const respuesta = await marcar(PERSONAS.instructor, [PERMISOS.MARCAS_GESTIONAR]).expect(422);
    expect(respuesta.body.code).toBe('PERMISO_NO_DISPONIBLE');
    expect((await ver(PERSONAS.instructor)).body.permisos).toHaveLength(8);
    await marcar(PERSONAS.dosRoles, [PERMISOS.MARCAS_GESTIONAR]).expect(200);
  });

  it('un permiso guardado que el instructor no puede tener no le sirve', async () => {
    await crearUsuario(e2e.dataSource, PERSONAS.instructor, [PERMISOS.MARCAS_GESTIONAR, PERMISOS.CURSOS_GESTIONAR]);
    expect((await ver(PERSONAS.instructor).expect(200)).body.permisos).toEqual([PERMISOS.CURSOS_GESTIONAR]);
  });

  it('no marca permisos al superusuario, a quien no tiene rol en SAB ni a quien no existe', async () => {
    for (const persona of [PERSONAS.superusuario, PERSONAS.empleado]) {
      expect((await marcar(persona, [PERMISOS.REPORTES_VER]).expect(422)).body.code).toBe('SIN_ROL_CON_PERMISOS');
    }
    await marcar({ ...PERSONAS.empleado, sabUsuarioId: 999_999 }, []).expect(404);
    await marcar(PERSONAS.admin, ['EMPLEADOS_GESTIONAR']).expect(400);
  });

  it('solo el superusuario ve y marca permisos', async () => {
    await marcar(PERSONAS.admin, TODOS_LOS_PERMISOS).expect(200);
    const cookie = await iniciarSesion(e2e.app, PERSONAS.admin);
    await ver(PERSONAS.admin, cookie).expect(403);
    await marcar(PERSONAS.admin, [], cookie).expect(403);
    await http().get('/api/v1/permisos/catalogo').set('Cookie', cookie).expect(403);
  });

  describe('Desbloquear', () => {
    const desbloquear = ({ sabUsuarioId }: PersonaPrueba, cookie: string) =>
      http().post(`/api/v1/empleados/${sabUsuarioId}/desbloquear`).set('Cookie', cookie);
    const bloquear = async (persona: PersonaPrueba) => {
      const id = await crearUsuario(e2e.dataSource, persona);
      await e2e.dataSource.query(`UPDATE usuarios SET bloqueado_hasta = now() + interval '10 minutes' WHERE id = $1`, [id]);
    };

    it('el administrador, a empleados de sus sucursales', async () => {
      await bloquear(PERSONAS.empleado);
      await bloquear(PERSONAS.empleadoDeOtraEmpresa);
      await bloquear(PERSONAS.instructor);
      await marcar(PERSONAS.admin, [PERMISOS.EMPLEADOS_DESBLOQUEAR]).expect(200);
      const cookie = await iniciarSesion(e2e.app, PERSONAS.admin);

      await desbloquear(PERSONAS.empleado, cookie).expect(204);
      await iniciarSesion(e2e.app, PERSONAS.empleado);
      await desbloquear(PERSONAS.empleadoDeOtraEmpresa, cookie).expect(404);
      await desbloquear(PERSONAS.instructor, cookie).expect(404);
      await desbloquear(PERSONAS.instructor, superCookie).expect(204);
    });

    it('sin el permiso responde 403', async () => {
      const cookie = await iniciarSesion(e2e.app, PERSONAS.admin);
      await desbloquear(PERSONAS.empleado, cookie).expect(403);
    });
  });

  describe('Cerrar sesiones', () => {
    const cerrar = ({ sabUsuarioId }: PersonaPrueba, cookie: string) =>
      http().post(`/api/v1/empleados/${sabUsuarioId}/cerrar-sesiones`).set('Cookie', cookie);
    const yo = (cookie: string) => http().get('/api/v1/auth/me').set('Cookie', cookie);

    it('las sesiones que ya tenía dejan de servir y puede volver a entrar', async () => {
      const vieja = await iniciarSesion(e2e.app, PERSONAS.empleado);
      await cerrar(PERSONAS.empleado, superCookie).expect(204);
      await yo(vieja).expect(401);
      await yo(await iniciarSesion(e2e.app, PERSONAS.empleado)).expect(200);
    });

    it('a quien nunca ha entrado no le pasa nada; solo el superusuario', async () => {
      await cerrar(PERSONAS.empleadoDeOtraEmpresa, superCookie).expect(204);
      await marcar(PERSONAS.admin, TODOS_LOS_PERMISOS).expect(200);
      await cerrar(PERSONAS.empleado, await iniciarSesion(e2e.app, PERSONAS.admin)).expect(403);
    });
  });
});
