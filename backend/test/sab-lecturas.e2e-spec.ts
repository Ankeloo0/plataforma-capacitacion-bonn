import { ConfigService } from '@nestjs/config';
import { createConnection, type RowDataPacket } from 'mysql2/promise';
import { ROLES } from '../src/common/constants/roles.js';
import { BLOQUEADO, SabRepository } from '../src/modules/sab/sab.repository.js';
import { SabService } from '../src/modules/sab/sab.service.js';
import { crearAppE2e, type AppE2e } from './e2e/app.js';

//contra la SAB simulada de infra/dev (servicio sab)
describe('Lecturas de SAB', () => {
  let e2e: AppE2e;
  let sab: SabRepository;

  beforeAll(async () => {
    e2e = await crearAppE2e();
    sab = e2e.app.get(SabRepository);
  });

  afterAll(async () => {
    await e2e.app.close();
  });

  describe('buscarPersona', () => {
    it('trae sus datos, puesto, área, sucursal, marca y empresa', async () => {
      expect(await sab.buscarPersona(1, 9001)).toEqual({
        idUsuario: 9001,
        noEmpleado: 9001,
        nombres: 'Gerente',
        apellidoPaterno: 'Con rol Papeleta',
        apellidoMaterno: null,
        fechaIngreso: '2020-03-01',
        idPuesto: 4,
        puesto: 'Gerente de servicio',
        idDepartamento: 1,
        departamento: 'Servicio',
        idSucursal: 1,
        sucursal: 'Volkswagen Bonn Oaxaca',
        idMarca: 1,
        marca: 'Volkswagen',
        idEmpresa: 1,
        empresa: 'Automotriz Bonn',
        activo: true,
        bloqueadoEnSab: false,
        esSuperusuario: false,
      });
    });

    it('la sucursal en P cuenta como activa; el bloqueo de SAB no la da de baja; la fecha de ingreso puede venir vacía', async () => {
      expect(await sab.buscarPersona(4, 9024)).toMatchObject({ activo: true, sucursal: 'Sumafin Centro' });
      expect(await sab.buscarPersona(1, 9025)).toMatchObject({ activo: true, bloqueadoEnSab: true });
      expect(await sab.buscarPersona(1, 9027)).toMatchObject({ activo: true, fechaIngreso: null });
      expect((await sab.listarSucursales()).find((s) => s.id === 8)).toMatchObject({ activo: true });
    });

    it('el bloqueo cuenta desde su fecha; programado o con fecha en ceros sigue entrando', async () => {
      expect(await sab.buscarPersona(1, 9025)).toMatchObject({ bloqueadoEnSab: true });
      expect(await sab.buscarPersona(1, 9028)).toMatchObject({ activo: true, bloqueadoEnSab: false });
      expect(await sab.buscarPersona(1, 9029)).toMatchObject({ activo: true, bloqueadoEnSab: false });
      expect(await sab.buscarPersona(1, 9001)).toMatchObject({ bloqueadoEnSab: false });
    });

    //9025 tiene fechaBloqueo 2026-12-01. Se mueve el reloj de la sesion para ver ese dia, el anterior y el siguiente
    it.each([
      ['un día antes está programado', '2026-11-30 23:59:59', false],
      ['ese mismo día ya no entra', '2026-12-01 00:00:00', true],
      ['días después sigue bloqueado', '2026-12-02 08:00:00', true],
    ])('%s', async (_caso, ahora, bloqueado) => {
      const conexion = await createConnection({
        host: process.env.SAB_DB_HOST,
        port: Number(process.env.SAB_DB_PORT),
        database: process.env.SAB_DB_NAME,
        user: process.env.SAB_DB_USER,
        password: process.env.SAB_DB_PASSWORD,
        ssl: process.env.SAB_DB_SSL === 'false' ? undefined : { rejectUnauthorized: false },
      });
      try {
        await conexion.query('SET timestamp = UNIX_TIMESTAMP(?)', [ahora]);
        const [filas] = await conexion.query<RowDataPacket[]>(`SELECT (${BLOQUEADO}) AS bloqueado FROM tb_user u WHERE u.idUsuario = 9025`);
        expect(Number(filas[0].bloqueado) === 1).toBe(bloqueado);
      } finally {
        await conexion.end();
      }
    });

    it.each([
      ['de baja', 1, 9003],
      ['en una sucursal inactiva', 3, 9013],
      ['con la asignación vencida', 3, 9014],
      ['en una empresa inactiva', 5, 9015],
    ])('%s: la encuentra, pero inactiva', async (_caso, empresa, numero) => {
      expect(await sab.buscarPersona(empresa, numero)).toMatchObject({ noEmpleado: numero, activo: false });
    });

    it('el mismo número en dos empresas son dos personas', async () => {
      expect(await sab.buscarPersona(1, 9005)).toMatchObject({ idUsuario: 9005, activo: true });
      expect(await sab.buscarPersona(2, 9005)).toMatchObject({ idUsuario: 9006, activo: true });
    });

    it.each([
      ['repetido en la misma empresa', 1, 9007],
      ['de otra empresa', 2, 9001],
      ['sin asignación', 1, 9009],
      ['que no existe', 1, 999_999],
    ])('número %s: no devuelve a nadie', async (_caso, empresa, numero) => {
      expect(await sab.buscarPersona(empresa, numero)).toBeNull();
    });

    it('sin puesto ni área también la encuentra', async () => {
      expect(await sab.buscarPersona(3, 9010)).toMatchObject({ idPuesto: null, puesto: null, idDepartamento: null, departamento: null, activo: true });
    });

    it('el área sale de la asignación, no del puesto', async () => {
      expect(await sab.buscarPersona(3, 9011)).toMatchObject({ idPuesto: 17, idDepartamento: 4, departamento: 'Administración' });
    });
  });

  //las dos formas de comprobarla dan lo mismo: con la columna y con la funcion de 04-funcion-password.sh,
  //que va dentro de la base de SAB, se llame como se llame
  const funcionPassword = `${process.env.SAB_DB_NAME}.validar_password`;
  const conFuncion = () =>
    new SabRepository(
      e2e.app.get(SabService),
      new ConfigService({ sab: { aplicacion: 'PlataformaCapacitacion', columnaPassword: 'passUsuario', funcionPassword } }),
    );
  describe.each([
    ['con la columna', () => sab],
    ['con la función', conFuncion],
  ])('validarPassword %s', (_forma, repositorio) => {
    it.each([
      ['correcta', 1, 9001, 'Prueba2026', true],
      ['incorrecta', 1, 9001, 'otra', false],
      ['vacía', 1, 9001, '', false],
      ['de una persona de baja', 1, 9003, 'Prueba2026', false],
      ['en una sucursal inactiva', 3, 9013, 'Prueba2026', false],
      ['en una empresa inactiva', 5, 9015, 'Prueba2026', false],
      ['con la de otra persona con su mismo número', 2, 9005, 'Prueba2026', false],
      ['de un número repetido', 1, 9007, 'Prueba2026', false],
      ['de alguien que no existe', 1, 999_999, 'Prueba2026', false],
    ])('%s', async (_caso, empresa, numero, password, esperado) => {
      expect(await repositorio().validarPassword(empresa, numero, password)).toBe(esperado);
    });
  });

  it.each([
    ['administrador, sin la sucursal retirada', 9016, [ROLES.ADMIN], [1, 2]],
    ['instructor', 9017, [ROLES.INSTRUCTOR], [1]],
    ['los dos roles', 9018, [ROLES.ADMIN, ROLES.INSTRUCTOR], [4, 5]],
    ['sin sucursales marcadas', 9019, [ROLES.ADMIN], []],
    ['rol retirado', 9020, [], []],
    ['rol vacío', 9021, [], []],
    ['rol de otra aplicación', 9022, [], []],
    ['administrador de baja', 9023, [], []],
    ['empleado sin rol', 9001, [], []],
  ])('leerAcceso: %s', async (_caso, idUsuario, roles, idsSucursales) => {
    expect(await sab.leerAcceso(idUsuario)).toEqual({ roles, idsSucursales });
  });

  it('lee quién es superusuario en SAB: pueden ser varios, y uno de ellos tiene además el rol de administrador', async () => {
    for (const numero of [9002, 9030, 9031]) expect(await sab.buscarPersona(1, numero)).toMatchObject({ esSuperusuario: true });
    expect(await sab.buscarPersona(1, 9016)).toMatchObject({ esSuperusuario: false });
    expect((await sab.listarSuperusuarios()).sort()).toEqual([9002, 9030, 9031]);
    expect(await sab.leerAcceso(9031)).toMatchObject({ roles: [ROLES.ADMIN] });
  });

  it('buscarPersonaPorId trae también a quien está de baja, y null si no existe', async () => {
    expect(await sab.buscarPersonaPorId(9001)).toEqual(await sab.buscarPersona(1, 9001));
    expect(await sab.buscarPersonaPorId(9003)).toMatchObject({ activo: false });
    expect(await sab.buscarPersonaPorId(999_999)).toBeNull();
  });

  it('el nombre de la aplicación y la columna de la contraseña salen de la configuración', async () => {
    const otra = new SabRepository(
      e2e.app.get(SabService),
      new ConfigService({ sab: { aplicacion: 'Nomina', columnaPassword: 'nombres' } }),
    );
    expect((await otra.leerAcceso(9022)).roles).toEqual([ROLES.ADMIN]);
    expect((await otra.leerAcceso(9016)).roles).toEqual([]);
    expect(await otra.validarPassword(1, 9001, 'Prueba2026')).toBe(false);
  });

  it('un rol que la plataforma no conoce no da acceso', async () => {
    const consultar = vi.spyOn(e2e.app.get(SabService), 'consultar').mockResolvedValueOnce([{ rol: 'SUPERUSUARIO' }, { rol: 'Instructor' }]);
    try {
      expect((await sab.leerAcceso(9017)).roles).toEqual([ROLES.INSTRUCTOR]);
    } finally {
      consultar.mockRestore();
    }
  });

  it('los catálogos traen también lo inactivo, marcado', async () => {
    const [empresas, marcas, sucursales, departamentos, puestos] = [
      await sab.listarEmpresas(),
      await sab.listarMarcas(),
      await sab.listarSucursales(),
      await sab.listarDepartamentos(),
      await sab.listarPuestos(),
    ];
    expect([empresas, marcas, sucursales, departamentos, puestos].map((lista) => lista.length)).toEqual([5, 4, 10, 7, 17]);
    expect(empresas).toContainEqual({ id: 5, nombre: 'Empresa Cerrada de Prueba', activo: false });
    expect(marcas).toContainEqual({ id: 3, nombre: 'BYD', activo: true });
    expect(sucursales).toContainEqual({ id: 9, nombre: 'Kia Cerrada', idEmpresa: 3, idMarca: 2, activo: false });
    expect(departamentos).toContainEqual({ id: 7, nombre: 'Hojalatería y Pintura', activo: true });
    expect(puestos).toContainEqual({ id: 17, nombre: 'Puesto sin subdepartamento', activo: true });
  });
});
