import 'reflect-metadata';
import { existsSync } from 'node:fs';
import { DataSource } from 'typeorm';

//para las migraciones; lee el .env igual que la API y el seed
if (process.env.IGNORE_ENV_FILE !== 'true' && existsSync('.env')) {
  process.loadEnvFile('.env');
}

export default new DataSource({
  type: 'postgres',
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT ?? 5432),
  database: process.env.DB_NAME,
  username: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  entities: ['dist/**/*.entity.js'],
  migrations: ['dist/database/migrations/*.js'],
  synchronize: false,
});
