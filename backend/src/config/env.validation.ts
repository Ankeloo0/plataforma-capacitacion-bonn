import Joi from 'joi';
import { ZONA_HORARIA_PREDETERMINADA } from './zona-horaria.js';

// La API no arranca si falta una variable obligatoria o tiene un formato invalido.
// Asi un error de configuracion se detecta al iniciar y no a mitad de una operacion.
export const envValidationSchema = Joi.object({
  NODE_ENV: Joi.string().valid('development', 'production', 'test').default('development'),
  PORT: Joi.number().port().default(3000),
  TZ: Joi.string().default(ZONA_HORARIA_PREDETERMINADA),

  DB_HOST: Joi.string().required(),
  DB_PORT: Joi.number().port().default(5432),
  DB_NAME: Joi.string().required(),
  DB_USER: Joi.string().required(),
  DB_PASSWORD: Joi.string().required(),

  SAB_DB_HOST: Joi.string().required(),
  SAB_DB_PORT: Joi.number().port().default(3306),
  SAB_DB_NAME: Joi.string().required(),
  SAB_DB_USER: Joi.string().required(),
  SAB_DB_PASSWORD: Joi.string().required(),
  SAB_DB_SSL: Joi.boolean().default(true),
  SAB_APLICACION: Joi.string().default('PlataformaCapacitacion'),
  //va dentro del SQL, donde no puede ser un parametro: solo se acepta un nombre de columna simple
  SAB_COLUMNA_PASSWORD: Joi.string()
    .pattern(/^[A-Za-z_][A-Za-z0-9_]*$/)
    .default('passUsuario'),
  //si se da, la contraseña se comprueba con esta funcion de MySQL y la columna ya no se lee; tambien va dentro del SQL
  SAB_FUNCION_PASSWORD: Joi.string()
    .pattern(/^[A-Za-z_][A-Za-z0-9_]*(\.[A-Za-z_][A-Za-z0-9_]*)?$/)
    .allow(''),

  // Un secreto corto se puede adivinar por fuerza bruta: se exigen al menos 32 caracteres
  JWT_SECRET: Joi.string().min(32).required(),
  JWT_EXPIRES_IN: Joi.string().default('8h'),
  //llave maestra de 32 bytes en base64 (openssl rand -base64 32): cifra la clave del asistente
  ENCRYPTION_KEY: Joi.string()
    .pattern(/^[A-Za-z0-9+/]{43}=$/)
    .required()
    .messages({ 'string.pattern.base': 'ENCRYPTION_KEY debe tener 32 bytes en base64 (openssl rand -base64 32)' }),
  COOKIE_SECURE: Joi.boolean().default(false),
  LOGIN_MAX_INTENTOS: Joi.number().integer().min(1).default(5),
  LOGIN_BLOQUEO_MINUTOS: Joi.number().integer().min(1).default(15),
  LOGIN_LIMITE_POR_MINUTO: Joi.number().integer().min(1).default(10),

  CORS_ORIGIN: Joi.string().allow('').default(''),
  STORAGE_LOCAL_PATH: Joi.string().default('/storage'),
  SWAGGER_ENABLED: Joi.boolean().default(false),
  NOTIF_DIAS_ANTES_VENCER: Joi.number().integer().min(1).default(7),

  // Solo las usa el seed (npm run seed); la API las acepta vacias
  SUPERUSER_EMPRESA: Joi.string().allow(''),
  SUPERUSER_NUMERO_EMPLEADO: Joi.string().allow(''),
});
