import { ConfigService } from '@nestjs/config';
import { existsSync } from 'node:fs';
import { sembrarSuperusuario, type DatosSuperusuario } from './superusuario.seed.js';

// Datos iniciales de la instalacion: el superusuario, que se busca en SAB. Se puede ejecutar varias veces.
// Docker: docker compose -f infra/dev/docker-compose.yml exec api npm run seed
// Fuera de el: cd backend && npm run build && npm run seed (lee backend/.env)

function leerDatosSuperusuario(): DatosSuperusuario {
  const empresa = process.env.SUPERUSER_EMPRESA?.trim();
  const numeroEmpleado = process.env.SUPERUSER_NUMERO_EMPLEADO?.trim();
  if (!empresa || !numeroEmpleado) {
    throw new Error('Faltan variables del superusuario: SUPERUSER_EMPRESA y SUPERUSER_NUMERO_EMPLEADO.');
  }
  if (!/^\d{1,9}$/.test(numeroEmpleado)) throw new Error('SUPERUSER_NUMERO_EMPLEADO solo lleva números.');
  return { empresa, numeroEmpleado: Number(numeroEmpleado) };
}

async function main(): Promise<void> {
  // Fuera de Docker las variables estan en backend/.env; en Docker ya vienen en el entorno
  if (process.env.IGNORE_ENV_FILE !== 'true' && existsSync('.env')) {
    process.loadEnvFile('.env');
  }
  const datos = leerDatosSuperusuario();

  // Se importan despues de cargar el .env, porque leen process.env
  const { default: dataSource } = await import('../data-source.js');
  const { default: configuration } = await import('../../config/configuration.js');
  const { SabService } = await import('../../modules/sab/sab.service.js');
  const { SabRepository } = await import('../../modules/sab/sab.repository.js');
  const config = new ConfigService(configuration());
  const sab = new SabService(config);
  try {
    await dataSource.initialize();
    const resultado = await dataSource.transaction((manager) => sembrarSuperusuario(manager, new SabRepository(sab, config), datos));
    console.log(
      resultado === 'creado'
        ? `Superusuario creado: entra con "${datos.empresa}", el número ${datos.numeroEmpleado} y su contraseña de SAB.`
        : 'El superusuario ya existía; no se modificó.',
    );
  } finally {
    await sab.onModuleDestroy();
    if (dataSource.isInitialized) await dataSource.destroy();
  }
}

main().catch((error: unknown) => {
  console.error('El seed falló:', error instanceof Error ? error.message : error);
  process.exit(1);
});
