import request from 'supertest';
import { PERMISOS } from '../src/common/constants/permisos.js';
import { ROLES } from '../src/common/constants/roles.js';
import { SabRepository } from '../src/modules/sab/sab.repository.js';
import { SabService } from '../src/modules/sab/sab.service.js';
import { crearAppE2e, type AppE2e } from './e2e/app.js';
import { limpiarBase } from './e2e/base-de-datos.js';
import { crearUsuario, PASSWORD_SAB, PERSONAS, type PersonaPrueba } from './e2e/personas-sab.js';
import { iniciarSesion } from './e2e/sesion.js';

describe('Autenticación y sesión con SAB', () => {
  let e2e: AppE2e;
  let sab: SabRepository;
  const http = () => request(e2e.app.getHttpServer());

  beforeAll(async () => {
    e2e = await crearAppE2e();
    sab = e2e.app.get(SabRepository);
  });

  beforeEach(async () => {
    await limpiarBase(e2e.dataSource);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  afterAll(async () => {
    await limpiarBase(e2e.dataSource);
    await e2e.app.close();
  });

  const login = ({ empresaId, numeroEmpleado }: Pick<PersonaPrueba, 'empresaId' | 'numeroEmpleado'>, password = PASSWORD_SAB) =>
    http().post('/api/v1/auth/login').send({ empresaId, numeroEmpleado, password });
  const me = (cookie: string) => http().get('/api/v1/auth/me').set('Cookie', cookie);
  const filas = () => e2e.dataSource.query(`SELECT sab_usuario_id, intentos_fallidos, ultimo_acceso_en FROM usuarios`);
  const sabCaida = () => vi.spyOn(e2e.app.get(SabService)['pool'], 'getConnection').mockRejectedValue(new Error('sin red'));

  describe('POST /auth/login', () => {
    it('entrega la sesión en una cookie httpOnly y SameSite=Strict, y el perfil con los datos de SAB', async () => {
      const id = await crearUsuario(e2e.dataSource, PERSONAS.admin, [PERMISOS.REPORTES_VER]);

      const respuesta = await login(PERSONAS.admin).expect(200);

      const cookie = String(respuesta.headers['set-cookie']);
      expect(cookie).toMatch(/bonn_sesion=/);
      expect(cookie).toMatch(/HttpOnly/);
      expect(cookie).toMatch(/SameSite=Strict/);
      expect(cookie).toMatch(/Path=\/api/);
      expect(respuesta.body).toEqual({
        id,
        sabUsuarioId: 9016,
        numeroEmpleado: '9016',
        rol: ROLES.ADMIN,
        nombres: 'Capacitación',
        apellidoPaterno: 'Administrador',
        apellidoMaterno: null,
        fotoUrl: null,
        ultimoAccesoEn: expect.any(String),
        permisos: [PERMISOS.REPORTES_VER],
        sucursales: [
          { id: 1, nombre: 'Volkswagen Bonn Oaxaca', empresa: { id: 1, nombre: 'Automotriz Bonn' }, marca: { id: 1, nombre: 'Volkswagen' } },
          { id: 2, nombre: 'Volkswagen Plaza Bonn', empresa: { id: 1, nombre: 'Automotriz Bonn' }, marca: { id: 1, nombre: 'Volkswagen' } },
        ],
        sucursal: { id: 1, nombre: 'Volkswagen Bonn Oaxaca', empresa: { id: 1, nombre: 'Automotriz Bonn' }, marca: { id: 1, nombre: 'Volkswagen' } },
        fechaIngreso: '2021-01-15',
        puesto: { id: 13, nombre: 'Analista de nómina' },
        area: { id: 5, nombre: 'Recursos Humanos' },
        entradoPor: null,
      });
    });

    it('cada rol entra por el mismo acceso; con los dos roles manda el de administrador', async () => {
      await crearUsuario(e2e.dataSource, PERSONAS.superusuario);
      const rolDe = async (persona: PersonaPrueba) => (await login(persona).expect(200)).body.rol;
      expect(await rolDe(PERSONAS.superusuario)).toBe(ROLES.SUPERUSUARIO);
      expect(await rolDe(PERSONAS.admin)).toBe(ROLES.ADMIN);
      expect(await rolDe(PERSONAS.instructor)).toBe(ROLES.INSTRUCTOR);
      expect(await rolDe(PERSONAS.dosRoles)).toBe(ROLES.ADMIN);
      expect(await rolDe(PERSONAS.empleado)).toBe(ROLES.EMPLEADO);
    });

    it('la primera vez crea su fila, sin permisos ni superusuario, y las siguientes usa la misma', async () => {
      const primera = await login(PERSONAS.admin).expect(200);
      const segunda = await login(PERSONAS.admin).expect(200);
      expect(primera.body.permisos).toEqual([]);
      expect(segunda.body.id).toBe(primera.body.id);
      expect(await filas()).toEqual([
        { sab_usuario_id: 9016, intentos_fallidos: 0, ultimo_acceso_en: expect.any(Date) },
      ]);
    });

    it.each([
      [{ empresaId: 'uno', numeroEmpleado: '9001', password: 'x' }, /Elige tu empresa/],
      [{ empresaId: 1, numeroEmpleado: '', password: 'x' }, /Escribe tu número de empleado/],
      [{ empresaId: 1, numeroEmpleado: "1' OR 1=1", password: 'x' }, /solo lleva números/],
      [{ empresaId: 1, numeroEmpleado: '9001', password: '' }, /Escribe tu contraseña/],
    ])('valida los datos del acceso: %o', async (datos, mensaje) => {
      const respuesta = await http().post('/api/v1/auth/login').send(datos).expect(400);
      expect(JSON.stringify(respuesta.body)).toMatch(mensaje);
    });

    it('responde lo mismo a cualquier dato incorrecto o cuenta que no puede entrar, sin crear su fila', async () => {
      const casos: [Pick<PersonaPrueba, 'empresaId' | 'numeroEmpleado'>, string?][] = [
        [{ empresaId: 1, numeroEmpleado: '999999' }],
        [{ empresaId: 2, numeroEmpleado: '9001' }],
        [{ empresaId: 1, numeroEmpleado: '9007' }],
        [{ empresaId: 1, numeroEmpleado: '0' }],
        [PERSONAS.deBaja],
        [PERSONAS.sucursalInactiva],
        [PERSONAS.empresaInactiva],
      ];
      for (const [cuenta, password] of casos) {
        const respuesta = await login(cuenta, password).expect(401);
        expect(respuesta.body).toMatchObject({
          code: 'CREDENCIALES_INVALIDAS',
          message: 'Empresa, número de empleado o contraseña incorrectos.',
        });
      }
      expect(await filas()).toEqual([]);

      const malaPassword = await login(PERSONAS.empleado, 'Mala12345').expect(401);
      expect(malaPassword.body.code).toBe('CREDENCIALES_INVALIDAS');
    });

    it('entra quien está en una sucursal en P, como las de Seminuevos y Sumafin', async () => {
      await login(PERSONAS.sucursalEnP).expect(200);
    });

    it('quien está bloqueado en SAB no entra, pero solo se le dice si su contraseña es correcta', async () => {
      expect((await login(PERSONAS.bloqueadaEnSab).expect(403)).body.code).toBe('BLOQUEADO_EN_SAB');
      expect((await login(PERSONAS.bloqueadaEnSab, 'Mala12345').expect(401)).body.code).toBe('CREDENCIALES_INVALIDAS');
    });

    it('entra quien tiene el bloqueo programado para otro día, o la fecha en ceros', async () => {
      await login(PERSONAS.bloqueoProgramado).expect(200);
      await login(PERSONAS.bloqueoEnCeros).expect(200);
    });

    it('con la contraseña genérica no entra hasta cambiarla en SAB', async () => {
      expect((await login(PERSONAS.passwordGenerica, '1234').expect(403)).body.code).toBe('PASSWORD_GENERICA');
    });

    it('sin fecha de ingreso en SAB, el perfil la trae vacía', async () => {
      const cookie = String((await login(PERSONAS.sinFechaIngreso).expect(200)).headers['set-cookie']);
      expect((await http().get('/api/v1/perfil').set('Cookie', cookie).expect(200)).body.fechaIngreso).toBeNull();
    });

    it('bloquea tras 5 intentos fallidos a quien nunca había entrado, aunque después la contraseña sea correcta', async () => {
      for (let i = 0; i < 5; i++) await login(PERSONAS.empleado, 'Mala12345').expect(401);
      const respuesta = await login(PERSONAS.empleado).expect(429);
      expect(respuesta.body.code).toBe('CUENTA_BLOQUEADA');
      expect(respuesta.body.message).toMatch(/15 minutos/);
    });

    it('un acceso correcto reinicia el contador de intentos fallidos', async () => {
      for (let i = 0; i < 4; i++) await login(PERSONAS.empleado, 'Mala12345').expect(401);
      expect((await filas())[0].intentos_fallidos).toBe(4);
      await login(PERSONAS.empleado).expect(200);
      expect((await filas())[0].intentos_fallidos).toBe(0);
    });

    it('si SAB no responde nadie entra y no cuenta como intento fallido', async () => {
      await crearUsuario(e2e.dataSource, PERSONAS.empleado);
      sabCaida();
      const respuesta = await login(PERSONAS.empleado).expect(503);
      expect(respuesta.body.code).toBe('SAB_NO_DISPONIBLE');
      expect((await filas())[0].intentos_fallidos).toBe(0);
    });
  });

  it('GET /auth/empresas es pública y solo da id y nombre de las empresas activas de SAB', async () => {
    const respuesta = await http().get('/api/v1/auth/empresas').expect(200);
    expect(respuesta.body).toEqual([
      { id: 1, nombre: 'Automotriz Bonn' },
      { id: 2, nombre: 'Bonn Dorada' },
      { id: 3, nombre: 'Empresa Kia de Prueba' },
      { id: 4, nombre: 'Sumafin' },
    ]);
  });

  describe('Sesión en cada petición', () => {
    it('varios superusuarios de SAB entran al mismo tiempo, y el superusuario manda sobre el rol de administrador', async () => {
      const cookies = [
        await iniciarSesion(e2e.app, PERSONAS.superusuario),
        await iniciarSesion(e2e.app, PERSONAS.otroSuperusuario),
        await iniciarSesion(e2e.app, PERSONAS.superusuarioConRol),
      ];
      for (const cookie of cookies) expect((await me(cookie).expect(200)).body).toMatchObject({ rol: ROLES.SUPERUSUARIO });
    });

    it('si SAB le quita el superusuario, lo pierde en su siguiente petición sin cerrar la sesión', async () => {
      const otro = await iniciarSesion(e2e.app, PERSONAS.otroSuperusuario);
      const conRol = await iniciarSesion(e2e.app, PERSONAS.superusuarioConRol);
      const buscar = sab.buscarPersonaPorId.bind(sab);
      vi.spyOn(sab, 'buscarPersonaPorId').mockImplementation(async (id) => {
        const persona = await buscar(id);
        return persona && { ...persona, esSuperusuario: false };
      });
      expect((await me(otro).expect(200)).body).toMatchObject({ rol: ROLES.EMPLEADO });
      expect((await me(conRol).expect(200)).body).toMatchObject({ rol: ROLES.ADMIN });
    });

    it('acepta el token solo en la cookie httpOnly, no en la cabecera Authorization', async () => {
      const cookie = await iniciarSesion(e2e.app, PERSONAS.admin);
      await me(cookie).expect(200);
      await http().get('/api/v1/auth/me').set('Authorization', `Bearer ${cookie.split('=')[1]}`).expect(401);
    });

    it('rechaza peticiones sin sesión o con un token alterado', async () => {
      await http().get('/api/v1/auth/me').expect(401);
      expect((await me('bonn_sesion=token.inventado.x').expect(401)).body.code).toBe('SESION_REQUERIDA');
    });

    it('la baja en SAB cierra la sesión en la siguiente petición', async () => {
      const cookie = await iniciarSesion(e2e.app, PERSONAS.empleado);
      const persona = await sab.buscarPersonaPorId(9001);
      vi.spyOn(sab, 'buscarPersonaPorId').mockResolvedValue({ ...persona!, activo: false });
      expect((await me(cookie).expect(401)).body.code).toBe('SESION_REQUERIDA');
    });

    it('si llega su fecha de bloqueo con la sesión abierta, se le cierra en la siguiente petición', async () => {
      const cookie = await iniciarSesion(e2e.app, PERSONAS.bloqueoProgramado);
      await me(cookie).expect(200);
      const persona = await sab.buscarPersonaPorId(9028);
      vi.spyOn(sab, 'buscarPersonaPorId').mockResolvedValue({ ...persona!, bloqueadoEnSab: true });
      expect((await me(cookie).expect(401)).body.code).toBe('SESION_REQUERIDA');
    });

    it('quitar el rol en SAB quita los permisos en la siguiente petición', async () => {
      await crearUsuario(e2e.dataSource, PERSONAS.admin, [PERMISOS.REPORTES_VER]);
      const cookie = await iniciarSesion(e2e.app, PERSONAS.admin);
      vi.spyOn(sab, 'leerAcceso').mockResolvedValue({ roles: [], idsSucursales: [] });
      expect((await me(cookie).expect(200)).body).toMatchObject({ rol: ROLES.EMPLEADO, permisos: [], sucursales: [] });
    });

    it('si SAB se cae responde 503 sin dar por terminada la sesión, que sirve cuando vuelve', async () => {
      const cookie = await iniciarSesion(e2e.app, PERSONAS.empleado);
      const caida = sabCaida();
      expect((await me(cookie).expect(503)).body.code).toBe('SAB_NO_DISPONIBLE');
      caida.mockRestore();
      await me(cookie).expect(200);
    });

    it('un cambio de version_token invalida el token', async () => {
      const cookie = await iniciarSesion(e2e.app, PERSONAS.empleado);
      await e2e.dataSource.query(`UPDATE usuarios SET version_token = version_token + 1`);
      await me(cookie).expect(401);
    });
  });

  it('las contraseñas se manejan en SAB: ya no hay cambio de contraseña en la plataforma', async () => {
    const cookie = await iniciarSesion(e2e.app, PERSONAS.empleado);
    await http().post('/api/v1/auth/cambiar-password').set('Cookie', cookie).send({}).expect(404);
  });

  it('POST /auth/logout borra la cookie de sesión', async () => {
    const respuesta = await http().post('/api/v1/auth/logout').expect(204);
    expect(String(respuesta.headers['set-cookie'])).toMatch(/bonn_sesion=;.*Expires=Thu, 01 Jan 1970/);
  });
});
