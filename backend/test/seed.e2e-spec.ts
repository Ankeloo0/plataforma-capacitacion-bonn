import type { DataSource } from 'typeorm';
import { sembrarSuperusuario } from '../src/database/seeds/superusuario.seed.js';
import { SabRepository } from '../src/modules/sab/sab.repository.js';
import { crearAppE2e, type AppE2e } from './e2e/app.js';
import { limpiarBase } from './e2e/base-de-datos.js';
import { crearUsuario, PERSONAS } from './e2e/personas-sab.js';

describe('Seed: superusuario tomado de SAB', () => {
  let e2e: AppE2e;
  let ds: DataSource;

  beforeAll(async () => {
    e2e = await crearAppE2e();
    ds = e2e.dataSource;
  });

  beforeEach(async () => {
    await limpiarBase(ds);
  });

  afterAll(async () => {
    await limpiarBase(ds);
    await e2e.app.close();
  });

  const sembrar = (empresa: string, numeroEmpleado: number) =>
    sembrarSuperusuario(ds.manager, e2e.app.get(SabRepository), { empresa, numeroEmpleado });
  const usuarios = () => ds.query(`SELECT sab_usuario_id, es_superusuario FROM usuarios`);

  it('lo busca por empresa y número, y repetirlo no cambia nada', async () => {
    expect(await sembrar('automotriz bonn', 9002)).toBe('creado');
    expect(await sembrar('Automotriz Bonn', 9001)).toBe('ya-existia');
    expect(await usuarios()).toEqual([{ sab_usuario_id: 9002, es_superusuario: true }]);
  });

  it('usa la fila de quien ya había entrado', async () => {
    await crearUsuario(ds, PERSONAS.empleado);
    expect(await sembrar('Automotriz Bonn', 9001)).toBe('creado');
    expect(await usuarios()).toEqual([{ sab_usuario_id: 9001, es_superusuario: true }]);
  });

  it.each([
    ['Empresa Cerrada de Prueba', 9015, /SUPERUSER_EMPRESA/],
    ['No existe', 9001, /SUPERUSER_EMPRESA/],
    ['Automotriz Bonn', 9003, /SUPERUSER_NUMERO_EMPLEADO/],
    ['Automotriz Bonn', 9007, /SUPERUSER_NUMERO_EMPLEADO/],
    ['Automotriz Bonn', 999_999, /SUPERUSER_NUMERO_EMPLEADO/],
  ])('con "%s" y %i se detiene sin crear nada', async (empresa, numero, mensaje) => {
    await expect(sembrar(empresa, numero)).rejects.toThrow(mensaje);
    expect(await usuarios()).toEqual([]);
  });

  it('la base no permite un segundo superusuario', async () => {
    await sembrar('Automotriz Bonn', 9002);
    await expect(ds.query(`INSERT INTO usuarios (sab_usuario_id, es_superusuario) VALUES (9001, true)`)).rejects.toThrow(
      /uq_usuarios_un_superusuario/,
    );
  });
});
