import request from 'supertest';
import { PERMISOS_ADMIN, PERMISOS_INSTRUCTOR, TODOS_LOS_PERMISOS } from '../src/common/constants/permisos.js';
import { crearAppE2e, type AppE2e } from './e2e/app.js';
import { limpiarBase } from './e2e/base-de-datos.js';
import { crearUsuario, PERSONAS, type PersonaPrueba } from './e2e/personas-sab.js';
import { iniciarSesion } from './e2e/sesion.js';

describe('Permisos por rol y desbloqueo', () => {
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

  const yo = (cookie: string) => http().get('/api/v1/auth/me').set('Cookie', cookie);

  it('cada rol trae sus permisos fijos; con los dos roles, los del administrador', async () => {
    expect((await yo(await iniciarSesion(e2e.app, PERSONAS.admin)).expect(200)).body.permisos.sort()).toEqual([...PERMISOS_ADMIN].sort());
    expect((await yo(await iniciarSesion(e2e.app, PERSONAS.instructor)).expect(200)).body.permisos.sort()).toEqual([...PERMISOS_INSTRUCTOR].sort());
    expect((await yo(await iniciarSesion(e2e.app, PERSONAS.dosRoles)).expect(200)).body.permisos).toHaveLength(TODOS_LOS_PERMISOS.length);
    expect((await yo(await iniciarSesion(e2e.app, PERSONAS.empleado)).expect(200)).body.permisos).toEqual([]);
  });

  it('el administrador tiene los 11 y el instructor 8', () => {
    expect(PERMISOS_ADMIN).toHaveLength(11);
    expect(PERMISOS_INSTRUCTOR).toHaveLength(8);
  });

  it('ya no hay rutas para marcar permisos', async () => {
    await http().get('/api/v1/permisos/catalogo').set('Cookie', superCookie).expect(404);
    await http().get(`/api/v1/empleados/${PERSONAS.admin.sabUsuarioId}/permisos`).set('Cookie', superCookie).expect(404);
    await http().put(`/api/v1/empleados/${PERSONAS.admin.sabUsuarioId}/permisos`).set('Cookie', superCookie).send({ permisos: [] }).expect(404);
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
      const cookie = await iniciarSesion(e2e.app, PERSONAS.admin);

      await desbloquear(PERSONAS.empleado, cookie).expect(204);
      await iniciarSesion(e2e.app, PERSONAS.empleado);
      await desbloquear(PERSONAS.empleadoDeOtraEmpresa, cookie).expect(404);
      await desbloquear(PERSONAS.instructor, cookie).expect(404);
      await desbloquear(PERSONAS.instructor, superCookie).expect(204);
    });

    it('el instructor no desbloquea: responde 403', async () => {
      const cookie = await iniciarSesion(e2e.app, PERSONAS.instructor);
      await desbloquear(PERSONAS.empleado, cookie).expect(403);
    });
  });

  describe('Cerrar sesiones', () => {
    const cerrar = ({ sabUsuarioId }: PersonaPrueba, cookie: string) =>
      http().post(`/api/v1/empleados/${sabUsuarioId}/cerrar-sesiones`).set('Cookie', cookie);
    it('las sesiones que ya tenía dejan de servir y puede volver a entrar', async () => {
      const vieja = await iniciarSesion(e2e.app, PERSONAS.empleado);
      await cerrar(PERSONAS.empleado, superCookie).expect(204);
      await yo(vieja).expect(401);
      await yo(await iniciarSesion(e2e.app, PERSONAS.empleado)).expect(200);
    });

    it('a quien nunca ha entrado no le pasa nada; solo el superusuario', async () => {
      await cerrar(PERSONAS.empleadoDeOtraEmpresa, superCookie).expect(204);
      await cerrar(PERSONAS.empleado, await iniciarSesion(e2e.app, PERSONAS.admin)).expect(403);
    });
  });
});
