import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import request from 'supertest';
import { SabService } from '../src/modules/sab/sab.service.js';
import { crearAppE2e, type AppE2e } from './e2e/app.js';

//contra la SAB simulada de infra/dev (servicio sab)
describe('Conexión con SAB', () => {
  let e2e: AppE2e;
  let sab: SabService;

  beforeAll(async () => {
    e2e = await crearAppE2e();
    sab = e2e.app.get(SabService);
  });

  afterAll(async () => {
    await e2e.app.close();
  });

  it('GET /health/sab responde up sin sesión', async () => {
    const respuesta = await request(e2e.app.getHttpServer()).get('/api/v1/health/sab').expect(200);
    expect(respuesta.body).toEqual({ sab: 'up' });
  });

  it('lee con parámetros, acentos y fechas sin cambiar de día', async () => {
    const filas = await sab.consultar('SELECT nombres, fechaIngresoLaboral FROM tb_user WHERE idUsuario = ?', [9005]);
    expect(filas).toEqual([{ nombres: 'Número repetido', fechaIngresoLaboral: '2023-02-01' }]);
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

  it('corta una consulta que tarda demasiado y la conexión sigue sirviendo', async () => {
    await expect(sab.consultar('SELECT SLEEP(8)')).rejects.toMatchObject({ response: { code: 'SAB_NO_DISPONIBLE' } });
    await expect(sab.consultar('SELECT 1 AS uno')).resolves.toEqual([{ uno: 1 }]);
  }, 20_000);

  it('con SAB caído responde 503 y /health sigue en 200', async () => {
    const config = e2e.app.get(ConfigService);
    const caido = new SabService({ get: (clave: string) => (clave === 'sab.port' ? 1 : config.get(clave)) } as ConfigService);
    const consultar = vi.spyOn(sab, 'consultar').mockImplementation((sql) => caido.consultar(sql));

    const respuesta = await request(e2e.app.getHttpServer()).get('/api/v1/health/sab').expect(503);
    expect(respuesta.body).toMatchObject({ code: 'SAB_NO_DISPONIBLE' });
    await request(e2e.app.getHttpServer()).get('/api/v1/health').expect(200);

    consultar.mockRestore();
    await caido.onModuleDestroy();
  });
});
