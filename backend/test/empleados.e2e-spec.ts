import request from 'supertest';
import { PERMISOS } from '../src/common/constants/permisos.js';
import { ROLES } from '../src/common/constants/roles.js';
import { crearAppE2e, type AppE2e } from './e2e/app.js';
import { limpiarBase } from './e2e/base-de-datos.js';
import { crearAdministrador, crearCurso, crearDosSucursales, crearEmpleado, obtenerSuperusuario, PUESTOS, vigentes } from './e2e/fabricas.js';
import { PERSONAS } from './e2e/personas-sab.js';
import { iniciarSesion } from './e2e/sesion.js';

//los datos de las personas son los de la SAB simulada (infra/dev/sab/02-datos.sql)
describe('Empleados', () => {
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

  interface Fila {
    sabUsuarioId: number;
    rol: string;
    activo: boolean;
    sucursal: { id: number };
  }

  const listar = async (query = '', cookie = superCookie): Promise<{ data: Fila[]; meta: { total: number } }> =>
    (await http().get(`/api/v1/empleados?${query}`).set('Cookie', cookie).expect(200)).body;
  const ids = async (query: string, cookie?: string) => (await listar(query, cookie)).data.map((e) => e.sabUsuarioId);
  const ver = (sabUsuarioId: number, cookie = superCookie) => http().get(`/api/v1/empleados/${sabUsuarioId}`).set('Cookie', cookie);

  describe('Listado', () => {
    it('cada administrador ve solo a los de sus sucursales, y un filtro no amplía su alcance', async () => {
      const { sucursalA, sucursalB, adminA } = await crearDosSucursales(e2e.dataSource);
      const cookie = await iniciarSesion(e2e.app, adminA);

      const { data, meta } = await listar('limit=100', cookie);
      expect(data.every((e) => e.sucursal.id === sucursalA.id)).toBe(true);
      expect(meta.total).toBe((await listar(`sucursalId=${sucursalA.id}`)).meta.total);
      expect((await listar(`sucursalId=${sucursalB.id}`, cookie)).meta.total).toBe(0);
      expect((await listar()).meta.total).toBeGreaterThan(meta.total);
    });

    it('sin sucursales la lista está vacía', async () => {
      const admin = await crearAdministrador(e2e.dataSource, { permisos: [PERMISOS.EMPLEADOS_VER] });
      expect(await listar('', await iniciarSesion(e2e.app, admin))).toMatchObject({ data: [], meta: { total: 0 } });
    });

    it('busca por nombre completo o número', async () => {
      expect(await ids('search=9001')).toEqual([9001]);
      expect(await ids(`search=${encodeURIComponent('Persona Trasladada')}`)).toEqual([9004]);
      expect(await ids(`search=${encodeURIComponent('%')}`)).toEqual([]);
    });

    it('filtra por empresa, marca, sucursal, área, puesto y estado', async () => {
      //el superusuario tambien esta en SAB, y vigentes() no lo cuenta
      const total = async (query: string) => (await listar(`${query}&activo=true&search=1`)).meta.total;
      const esperado = async (cumple: Parameters<typeof vigentes>[1]) =>
        (await vigentes(e2e.app, (p) => String(p.noEmpleado).includes('1') && cumple!(p))).length;

      expect(await total('empresaId=1')).toBe(await esperado((p) => p.idEmpresa === 1));
      expect(await total('marcaId=3')).toBe(await esperado((p) => p.idMarca === 3));
      expect(await total('sucursalId=4')).toBe(await esperado((p) => p.idSucursal === 4));
      expect(await total(`areaId=${PUESTOS.vendedor.areaId}`)).toBe(await esperado((p) => p.idDepartamento === PUESTOS.vendedor.areaId));
      expect(await total(`puestoId=${PUESTOS.jefe.id}`)).toBe(await esperado((p) => p.idPuesto === PUESTOS.jefe.id));
      expect(await ids('activo=false&search=9003')).toEqual([9003]);
      expect(await ids('activo=true&search=9003')).toEqual([]);
    });

    it('pagina sin repetir a nadie, con las bajas al final', async () => {
      const { meta } = await listar('limit=1');
      const primera = await listar('limit=50&page=1');
      const segunda = await listar('limit=50&page=2');
      const ultima = await listar(`limit=50&page=${Math.ceil(meta.total / 50)}`);
      expect(new Set([...primera.data, ...segunda.data].map((e) => e.sabUsuarioId)).size).toBe(100);
      expect(primera.data.every((e) => e.activo)).toBe(true);
      expect(ultima.data.length).toBeGreaterThan(0);
      expect(ultima.data.every((e) => !e.activo)).toBe(true);
    });

    it('filtra por rol; un rol retirado, vacío o de otra aplicación cuenta como empleado', async () => {
      expect((await ids('rol=ADMIN')).sort((a, b) => a - b)).toEqual([9016, 9018, 9019]);
      expect(await ids('rol=INSTRUCTOR')).toEqual([9017]);
      const empleados = await listar(`rol=EMPLEADO&limit=100&search=${encodeURIComponent('Capacitación')}`);
      expect(empleados.data.map((e) => e.sabUsuarioId).sort((a, b) => a - b)).toEqual([9020, 9021, 9022, 9023]);
      expect(await ids('rol=EMPLEADO&search=9002')).toEqual([]);
      expect((await listar('search=9002')).data[0].rol).toBe(ROLES.SUPERUSUARIO);
      //9031 tambien tiene el rol de administrador: cuenta solo como superusuario
      expect((await ids('rol=SUPERUSUARIO')).sort((a, b) => a - b)).toEqual([9002, 9030, 9031]);
    });

    it('rechaza filtros inválidos', async () => {
      for (const query of ['sucursalId=abc', 'rol=DUENO', 'activo=quizas']) {
        await http().get(`/api/v1/empleados?${query}`).set('Cookie', superCookie).expect(400);
      }
    });
  });

  describe('Ficha', () => {
    it('une los datos de SAB con los de la plataforma, también de quien nunca ha entrado', async () => {
      const { body } = await ver(9001).expect(200);
      expect(body).toEqual({
        sabUsuarioId: 9001,
        numeroEmpleado: '9001',
        fechaIngreso: '2020-03-01',
        nombres: 'Gerente',
        apellidoPaterno: 'Con rol Papeleta',
        apellidoMaterno: null,
        fotoUrl: null,
        rol: ROLES.EMPLEADO,
        activo: true,
        bloqueadoHasta: null,
        ultimoAccesoEn: null,
        puesto: { id: 4, nombre: 'Gerente de servicio' },
        area: { id: 1, nombre: 'Servicio' },
        sucursal: { id: 1, nombre: 'Volkswagen Bonn Oaxaca' },
        empresa: { id: 1, nombre: 'Automotriz Bonn' },
        marca: { id: 1, nombre: 'Volkswagen' },
      });
      //consultar no crea su fila
      expect(await e2e.dataSource.query('SELECT 1 FROM usuarios WHERE sab_usuario_id = 9001')).toEqual([]);

      await iniciarSesion(e2e.app, PERSONAS.empleado);
      await e2e.dataSource.query(`UPDATE usuarios SET bloqueado_hasta = now() + interval '5 minutes' WHERE sab_usuario_id = 9001`);
      expect((await ver(9001).expect(200)).body).toMatchObject({ ultimoAccesoEn: expect.any(String), bloqueadoHasta: expect.any(String) });
      await e2e.dataSource.query(`UPDATE usuarios SET bloqueado_hasta = now() - interval '1 minute' WHERE sab_usuario_id = 9001`);
      expect((await ver(9001).expect(200)).body.bloqueadoHasta).toBeNull();
    });

    it('muestra a quien está de baja, a quien no tiene puesto y el rol que aplica', async () => {
      expect((await ver(9003).expect(200)).body.activo).toBe(false);
      expect((await ver(9010).expect(200)).body).toMatchObject({ puesto: null, area: null });
      expect((await ver(9018).expect(200)).body.rol).toBe(ROLES.ADMIN);
    });

    it('fuera del alcance o inexistente, 404', async () => {
      const { sucursalA, sucursalB, adminA } = await crearDosSucursales(e2e.dataSource);
      const propio = await crearEmpleado(e2e.dataSource, { sucursalId: sucursalA.id });
      const ajeno = await crearEmpleado(e2e.dataSource, { sucursalId: sucursalB.id });
      const cookie = await iniciarSesion(e2e.app, adminA);

      await ver(propio.sabUsuarioId, cookie).expect(200);
      expect((await ver(ajeno.sabUsuarioId, cookie).expect(404)).body.code).toBe('EMPLEADO_NO_ENCONTRADO');
      await http().get(`/api/v1/empleados/${ajeno.sabUsuarioId}/resumen`).set('Cookie', cookie).expect(404);
      await ver(999_999).expect(404);
    });

    it('el resumen cuenta los cursos que recibe, aunque nunca haya entrado', async () => {
      const curso = await crearCurso(e2e.dataSource, { estado: 'PUBLICADO' });
      await e2e.dataSource.query(`INSERT INTO cursos_destinos (curso_id, tipo, creado_por) SELECT id, 'TODOS', creado_por FROM cursos WHERE id = $1`, [
        curso.id,
      ]);
      const { body } = await http().get('/api/v1/empleados/9001/resumen').set('Cookie', superCookie).expect(200);
      expect(body).toMatchObject({ asignados: 1, sinIniciar: 1, completados: 0, certificados: 0 });
    });
  });

  it('hace falta "Ver empleados", y un empleado no entra; altas y ediciones ya no existen', async () => {
    const { sucursalA } = await crearDosSucursales(e2e.dataSource);
    const sinPermiso = await crearAdministrador(e2e.dataSource, { sucursalIds: [sucursalA.id] });
    const empleado = await crearEmpleado(e2e.dataSource, { sucursalId: sucursalA.id });
    for (const persona of [sinPermiso, empleado]) {
      const cookie = await iniciarSesion(e2e.app, persona);
      await http().get('/api/v1/empleados').set('Cookie', cookie).expect(403);
      await ver(empleado.sabUsuarioId, cookie).expect(403);
    }
    await http().post('/api/v1/empleados').set('Cookie', superCookie).send({}).expect(404);
    await http().patch(`/api/v1/empleados/${empleado.sabUsuarioId}`).set('Cookie', superCookie).send({}).expect(404);
  });
});
