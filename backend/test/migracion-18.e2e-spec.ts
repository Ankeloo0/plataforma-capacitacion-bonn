import type { DataSource } from 'typeorm';
import { envValidationSchema } from '../src/config/env.validation.js';
import { crearDataSourcePruebas, limpiarBase } from './e2e/base-de-datos.js';

const ESTRUCTURA = `
  SELECT 'columna' AS que, table_name || '.' || column_name AS nombre,
         concat_ws(' ', data_type, character_maximum_length, is_nullable, column_default) AS detalle
    FROM information_schema.columns WHERE table_schema = 'public'
  UNION ALL
  SELECT 'restriccion', conrelid::regclass || '.' || conname, pg_get_constraintdef(oid)
    FROM pg_constraint WHERE connamespace = 'public'::regnamespace
  UNION ALL
  SELECT 'indice', indexname, indexdef FROM pg_indexes WHERE schemaname = 'public'
  ORDER BY 1, 2`;

describe('Migración 18: integración con SAB', () => {
  let ds: DataSource;

  beforeAll(async () => {
    ds = crearDataSourcePruebas();
    await ds.initialize();
    await limpiarBase(ds);
  });

  afterAll(async () => {
    await ds.runMigrations();
    await limpiarBase(ds);
    await ds.destroy();
  });

  //la 20 y la 19 van despues: se deshacen primero. la 20 regresa la tabla de permisos y la 19 la columna
  //es_superusuario, que la 18 sabe quitar
  const deshacerHasta18 = async () => {
    await ds.undoLastMigration();
    await ds.undoLastMigration();
    expect((await ds.query(ESTRUCTURA)).map((f: { nombre: string }) => f.nombre)).toContain('usuarios.es_superusuario');
  };
  const deshacer18 = async () => {
    await deshacerHasta18();
    await ds.undoLastMigration();
  };

  const tablas = async () =>
    (await ds.query(`SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> 'migrations'`)).map(
      (t: { tablename: string }) => t.tablename,
    );

  it('quita las seis tablas cuyos datos viven en SAB, y revertirla deja la misma estructura', async () => {
    await deshacerHasta18();
    const despues = await tablas();
    await ds.undoLastMigration();
    const antes = await tablas();
    const estructura = await ds.query(ESTRUCTURA);
    expect(antes.filter((t: string) => !despues.includes(t)).sort()).toEqual([
      'administradores_sucursales',
      'areas',
      'empleados',
      'puestos',
      'roles',
      'sucursales',
    ]);
    expect(despues.filter((t: string) => !antes.includes(t))).toEqual([]);

    await ds.runMigrations();
    await deshacer18();
    expect(await ds.query(ESTRUCTURA)).toEqual(estructura);
    await ds.runMigrations();
  });

  it('si hay usuarios se detiene sin cambiar nada', async () => {
    await ds.query(`INSERT INTO usuarios (sab_usuario_id) VALUES (9001)`);
    await ds.undoLastMigration();
    await ds.undoLastMigration();
    await expect(ds.undoLastMigration()).rejects.toThrow(/base sin usuarios/);
    expect(await tablas()).not.toContain('roles');
    await limpiarBase(ds);
    await ds.runMigrations();
  });

  it('SAB_COLUMNA_PASSWORD solo acepta un nombre de columna, porque va dentro del SQL', () => {
    const regla = envValidationSchema.extract('SAB_COLUMNA_PASSWORD');
    expect(regla.validate('contrasena_2').error).toBeUndefined();
    expect(regla.validate('x = 1 OR passUsuario').error).toBeDefined();
  });

  it('SAB_FUNCION_PASSWORD solo acepta el nombre de una función, con su base o sin ella', () => {
    const regla = envValidationSchema.extract('SAB_FUNCION_PASSWORD');
    for (const valido of ['', 'validar_password', 'sab.validar_password']) expect(regla.validate(valido).error).toBeUndefined();
    for (const invalido of ['f() OR 1', 'a.b.c', 'sab.f; DROP']) expect(regla.validate(invalido).error).toBeDefined();
  });
});
