import request from 'supertest';
import { PERMISOS } from '../src/common/constants/permisos.js';
import { crearAppE2e, type AppE2e } from './e2e/app.js';
import { limpiarBase } from './e2e/base-de-datos.js';
import { crearAdministrador, crearDosSucursales, crearEmpleado, obtenerSuperusuario } from './e2e/fabricas.js';
import { crearProveedorLlm } from './e2e/proveedor-llm.js';
import { iniciarSesion } from './e2e/sesion.js';

const RUTA = '/api/v1/configuracion/asistente';
const CLAVE = 'gsk_clave-secreta-1a2b';

describe('Configuración del asistente', () => {
  let e2e: AppE2e;
  let proveedor: Awaited<ReturnType<typeof crearProveedorLlm>>;
  let cookie: string;
  const http = () => request(e2e.app.getHttpServer());

  const datos = (cambios: object = {}) => ({
    activo: true,
    proveedor: 'GROQ',
    urlBase: proveedor.url,
    modelo: 'openai/gpt-oss-120b',
    apiKey: CLAVE,
    temperatura: 0.2,
    maxTokensRespuesta: 1024,
    instruccionesSistema: 'Responde en español.',
    ...cambios,
  });
  const guardar = (cambios: object = {}) => http().put(RUTA).set('Cookie', cookie).send(datos(cambios));
  const probar = (cambios: object = {}) =>
    http()
      .post(`${RUTA}/probar`)
      .set('Cookie', cookie)
      .send({ proveedor: 'GROQ', urlBase: proveedor.url, modelo: 'openai/gpt-oss-120b', apiKey: CLAVE, ...cambios });
  const disponible = async () => (await http().get('/api/v1/asistente/estado').set('Cookie', cookie).expect(200)).body.disponible;

  beforeAll(async () => {
    e2e = await crearAppE2e();
    proveedor = await crearProveedorLlm();
  });

  beforeEach(async () => {
    await limpiarBase(e2e.dataSource);
    proveedor.reiniciar();
    cookie = await iniciarSesion(e2e.app, await obtenerSuperusuario(e2e.dataSource));
  });

  afterAll(async () => {
    await limpiarBase(e2e.dataSource);
    await proveedor.cerrar();
    await e2e.app.close();
  });

  it('empieza apagado y sin configurar', async () => {
    const { body } = await http().get(RUTA).set('Cookie', cookie).expect(200);
    expect(body).toMatchObject({ activo: false, proveedor: null, claveUltimos4: null, temperatura: 0.2, maxTokensRespuesta: 1024, actualizadoEn: null });
    expect(await disponible()).toBe(false);
  });

  it('guarda la clave cifrada y no la devuelve en ninguna respuesta', async () => {
    const guardada = await guardar().expect(200);
    const leida = await http().get(RUTA).set('Cookie', cookie).expect(200);
    for (const { text, body } of [guardada, leida]) {
      expect(text).not.toContain(CLAVE);
      expect(body).toMatchObject({ claveUltimos4: '1a2b', claveIlegible: false, modelo: 'openai/gpt-oss-120b' });
      expect(body).not.toHaveProperty('apiKeyCifrada');
    }
    const [fila] = await e2e.dataSource.query(`SELECT * FROM configuracion_asistente`);
    expect(JSON.stringify(fila)).not.toContain(CLAVE);
    expect(await disponible()).toBe(true);
  });

  it('sin clave nueva conserva la guardada; apagarlo no borra nada', async () => {
    await guardar().expect(200);
    const { body } = await guardar({ apiKey: '', activo: false, temperatura: 0.75 }).expect(200);
    expect(body).toMatchObject({ activo: false, claveUltimos4: '1a2b', temperatura: 0.75 });
    expect(await disponible()).toBe(false);
    expect(proveedor.peticiones).toHaveLength(0);
  });

  it('la clave guardada nunca se usa con otro proveedor ni con otra dirección', async () => {
    await guardar({ urlBase: 'http://127.0.0.1:9/v1' }).expect(200);
    for (const cambios of [{ apiKey: null }, { apiKey: null, proveedor: 'OPENAI', urlBase: 'http://127.0.0.1:9/v1' }]) {
      expect((await probar(cambios).expect(422)).body.code).toBe('ASISTENTE_CLAVE_REQUERIDA');
      expect((await guardar(cambios).expect(422)).body.code).toBe('ASISTENTE_CLAVE_REQUERIDA');
    }
    expect(proveedor.peticiones).toHaveLength(0);
  });

  it('un modelo local no lleva clave y se olvida la anterior', async () => {
    await guardar().expect(200);
    const { body } = await guardar({ proveedor: 'OLLAMA', modelo: 'llama3.1' }).expect(200);
    expect(body.claveUltimos4).toBeNull();
    expect(await disponible()).toBe(true);
    await probar({ proveedor: 'OLLAMA', modelo: 'llama3.1' }).expect(200);
    expect(proveedor.peticiones[0].headers.authorization).toBeUndefined();
    expect(proveedor.peticiones[0].cuerpo).toHaveProperty('max_tokens');
  });

  it('si la clave ya no se puede descifrar, el asistente no está disponible', async () => {
    await guardar().expect(200);
    await e2e.dataSource.query(`UPDATE configuracion_asistente SET api_key_cifrada = 'AAAA:AAAA:AAAA'`);
    expect((await http().get(RUTA).set('Cookie', cookie).expect(200)).body.claveIlegible).toBe(true);
    expect(await disponible()).toBe(false);
  });

  it.each([
    [{ proveedor: 'ANTHROPIC' }],
    [{ modelo: ' ' }],
    [{ urlBase: 'ftp://servidor/v1' }],
    [{ urlBase: 'http://usuario:clave@servidor/v1' }],
    [{ apiKey: 'gsk con espacios' }],
    [{ temperatura: 2.1 }],
    [{ maxTokensRespuesta: 0 }],
  ])('rechaza datos inválidos: %o', async (cambios) => {
    await guardar(cambios).expect(400);
  });

  describe('probar conexión', () => {
    it('consulta al proveedor con los datos enviados y no guarda nada', async () => {
      expect((await probar().expect(200)).body.exito).toBe(true);
      expect(proveedor.peticiones).toHaveLength(1);
      expect(proveedor.peticiones[0]).toMatchObject({
        ruta: '/v1/chat/completions',
        headers: { authorization: `Bearer ${CLAVE}` },
        cuerpo: { model: 'openai/gpt-oss-120b' },
      });
      expect((await http().get(RUTA).set('Cookie', cookie)).body.proveedor).toBeNull();
    });

    it('usa la clave guardada si la dirección es la misma, aunque termine en diagonal', async () => {
      await guardar().expect(200);
      expect((await probar({ apiKey: '', urlBase: `${proveedor.url}/` }).expect(200)).body.exito).toBe(true);
      expect(proveedor.peticiones[0].headers.authorization).toBe(`Bearer ${CLAVE}`);
    });

    it.each([
      [401, /clave/],
      [404, /modelo/],
      [429, /límite de uso/],
      [500, /problema/],
      [400, /modelo retirado/],
    ])('explica el error %i del proveedor', async (estado, mensaje) => {
      proveedor.siguiente.estado = estado;
      proveedor.siguiente.cuerpo = { error: { message: 'modelo retirado' } };
      const { body } = await probar().expect(200);
      expect(body.exito).toBe(false);
      expect(body.mensaje).toMatch(mensaje);
    });

    it('explica una respuesta con otro formato, una redirección y un servidor apagado', async () => {
      proveedor.siguiente.cuerpo = { hola: 1 };
      expect((await probar().expect(200)).body.mensaje).toMatch(/formato/);
      proveedor.siguiente.estado = 307;
      proveedor.siguiente.headers = { Location: `${proveedor.url}/otro` };
      expect((await probar().expect(200)).body.mensaje).toMatch(/No se pudo conectar/);
      expect(proveedor.peticiones).toHaveLength(2);
      expect((await probar({ urlBase: 'http://127.0.0.1:9/v1' }).expect(200)).body.mensaje).toMatch(/No se pudo conectar/);
    });
  });

  it('solo el superusuario configura; todos pueden consultar el estado', async () => {
    const { sucursalA } = await crearDosSucursales(e2e.dataSource);
    const admin = await crearAdministrador(e2e.dataSource, { permisos: [PERMISOS.ASISTENTE_USAR] });
    const empleado = await crearEmpleado(e2e.dataSource, { sucursalId: sucursalA.id });
    for (const usuario of [admin, empleado]) {
      const otra = await iniciarSesion(e2e.app, usuario);
      await http().get(RUTA).set('Cookie', otra).expect(403);
      await http().put(RUTA).set('Cookie', otra).send(datos()).expect(403);
      await http().post(`${RUTA}/probar`).set('Cookie', otra).send({}).expect(403);
      await http().get('/api/v1/asistente/estado').set('Cookie', otra).expect(200);
    }
    await http().get('/api/v1/asistente/estado').expect(401);
  });
});
