import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import request from 'supertest';
import { SabService } from '../src/modules/sab/sab.service.js';
import { crearAppE2e, type AppE2e } from './e2e/app.js';
import { limpiarBase } from './e2e/base-de-datos.js';
import { crearAdministrador, obtenerSuperusuario } from './e2e/fabricas.js';
import { iniciarSesion } from './e2e/sesion.js';

//contra la SAB simulada de infra/dev (servicio sab)
describe('Conexión con SAB', () => {
  let e2e: AppE2e;
  let sab: SabService;
  let superCookie: string;

  beforeAll(async () => {
    e2e = await crearAppE2e();
    sab = e2e.app.get(SabService);
    await limpiarBase(e2e.dataSource);
    superCookie = await iniciarSesion(e2e.app, await obtenerSuperusuario(e2e.dataSource));
  });

  afterAll(async () => {
    await limpiarBase(e2e.dataSource);
    await e2e.app.close();
  });

  it('GET /health/sab solo responde al superusuario', async () => {
    const http = request(e2e.app.getHttpServer());
    const administrador = await crearAdministrador(e2e.dataSource);
    const adminCookie = await iniciarSesion(e2e.app, administrador);

    await http.get('/api/v1/health/sab').expect(401);
    await http.get('/api/v1/health/sab').set('Cookie', adminCookie).expect(403);
    const respuesta = await http.get('/api/v1/health/sab').set('Cookie', superCookie).expect(200);
    expect(respuesta.body).toEqual({ sab: 'up' });
  });

  it.each([
    ['con todo activo', 1, 9001, 'Prueba2026', 1],
    ['con otra contraseña', 1, 9001, 'otra', 0],
    ['en una sucursal inactiva', 3, 9013, 'Prueba2026', 0],
    ['en una empresa inactiva', 5, 9015, 'Prueba2026', 0],
  ])('fn_validar_acceso %s', async (_caso, empresa, numero, password, esperado) => {
    const [fila] = await sab.consultar<{ acceso: number }>('SELECT fn_validar_acceso(?, ?, ?) AS acceso', [empresa, numero, password]);
    expect(fila.acceso).toBe(esperado);
  });

  it('lee con parámetros, acentos y fechas sin cambiar de día', async () => {
    const filas = await sab.consultar('SELECT nombres, fechaIngresoLaboral FROM tb_user WHERE idUsuario = ?', [9005]);
    expect(filas).toEqual([{ nombres: 'Número repetido', fechaIngresoLaboral: '2023-02-01' }]);
  });

  it.each([
    ['administrador', 9016, 'ADMINISTRADOR', '1,2'],
    ['instructor', 9017, 'INSTRUCTOR', '1'],
    ['los dos roles', 9018, 'ADMINISTRADOR,INSTRUCTOR', '4,5'],
    ['sin sucursales', 9019, 'ADMINISTRADOR', null],
    ['rol retirado', 9020, null, null],
    ['rol vacío', 9021, null, null],
    ['rol de otra aplicación', 9022, null, null],
  ])('rol y sucursales de Capacitación: %s', async (_caso, idUsuario, roles, sucursales) => {
    const [fila] = await sab.consultar(
      `SELECT
         (SELECT GROUP_CONCAT(r.rol ORDER BY r.rol)
          FROM tbl_permisos_especiales p
          JOIN cat_roles_aplicaciones r ON r.idRol = p.idRol AND r.estatus = 'A'
          WHERE p.idUsuario = u.idUsuario AND p.idAplicacion = a.idAplicacion AND p.estatus = 'A') AS roles,
         (SELECT GROUP_CONCAT(s.ID_sucSIIB ORDER BY s.ID_sucSIIB)
          FROM tbl_permisos_sucursal s
          WHERE s.idUsuario = u.idUsuario AND s.idAplicacion = a.idAplicacion AND s.estatus = 'A') AS sucursales
       FROM tb_user u
       JOIN cat_aplicaciones a ON a.aplicacion = 'Capacitacion' AND a.estatus = 'A'
       WHERE u.idUsuario = ?`,
      [idUsuario],
    );
    expect(fila).toEqual({ roles, sucursales });
  });

  it('la conexión va cifrada', async () => {
    const [estado] = await sab.consultar<{ Value: string }>("SHOW SESSION STATUS LIKE 'Ssl_cipher'");
    expect(estado.Value).not.toBe('');
  });

  it.each([
    ['leer contraseñas', 'SELECT passUsuario FROM tb_user', 'ER_COLUMNACCESS_DENIED_ERROR'],
    ['modificar datos', "UPDATE tb_user SET nombres = 'x'", 'ER_TABLEACCESS_DENIED_ERROR'],
    ['borrar datos', 'DELETE FROM tb_rol', 'ER_TABLEACCESS_DENIED_ERROR'],
  ])('el usuario de la plataforma no puede %s', async (_caso, sql, motivo) => {
    //la respuesta es igual para cualquier falla: el motivo solo queda en el log
    const log = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    try {
      await expect(sab.consultar(sql)).rejects.toMatchObject({ response: { code: 'SAB_NO_DISPONIBLE' } });
      expect(log).toHaveBeenCalledWith(`SAB no respondió: ${motivo}`);
    } finally {
      log.mockRestore();
    }
  });

  it('con las 3 conexiones atoradas nadie espera más del límite y SAB vuelve a servir', async () => {
    const inicio = Date.now();
    const lentas = [1, 2, 3].map(() => sab.consultar('SELECT SLEEP(15)'));
    const enEspera = sab.consultar('SELECT 1 AS uno');

    const resultados = await Promise.allSettled([...lentas, enEspera]);
    expect(resultados.slice(0, 3).map((r) => r.status)).toEqual(['rejected', 'rejected', 'rejected']);
    await expect(sab.consultar('SELECT 1 AS uno')).resolves.toEqual([{ uno: 1 }]);
    //las consultas lentas siguen en SAB hasta los 15 s
    expect(Date.now() - inicio).toBeLessThan(8_000);
  }, 20_000);

  it('con SAB caído responde 503 y /health sigue en 200', async () => {
    const config = e2e.app.get(ConfigService);
    const caido = new SabService({ get: (clave: string) => (clave === 'sab.port' ? 1 : config.get(clave)) } as ConfigService);
    const consultar = vi.spyOn(sab, 'consultar').mockImplementation((sql) => caido.consultar(sql));

    const respuesta = await request(e2e.app.getHttpServer()).get('/api/v1/health/sab').set('Cookie', superCookie).expect(503);
    expect(respuesta.body).toMatchObject({ code: 'SAB_NO_DISPONIBLE' });
    await request(e2e.app.getHttpServer()).get('/api/v1/health').expect(200);

    consultar.mockRestore();
    await caido.onModuleDestroy();
  });
});
