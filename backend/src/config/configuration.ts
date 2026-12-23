import { ZONA_HORARIA_PREDETERMINADA } from './zona-horaria.js';

export default () => ({
  env: process.env.NODE_ENV ?? 'development',
  port: Number(process.env.PORT ?? 3000),
  //"hoy" para los plazos de los cursos
  zonaHoraria: process.env.TZ ?? ZONA_HORARIA_PREDETERMINADA,
  database: {
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT ?? 5432),
    name: process.env.DB_NAME,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
  },
  sab: {
    host: process.env.SAB_DB_HOST,
    port: Number(process.env.SAB_DB_PORT ?? 3306),
    name: process.env.SAB_DB_NAME,
    user: process.env.SAB_DB_USER,
    password: process.env.SAB_DB_PASSWORD,
    ssl: process.env.SAB_DB_SSL !== 'false',
    aplicacion: process.env.SAB_APLICACION ?? 'PlataformaCapacitacion',
    columnaPassword: process.env.SAB_COLUMNA_PASSWORD ?? 'passUsuario',
    funcionPassword: process.env.SAB_FUNCION_PASSWORD || null,
  },
  auth: {
    jwtSecret: process.env.JWT_SECRET,
    jwtExpiresIn: process.env.JWT_EXPIRES_IN ?? '8h',
    cookieSecure: process.env.COOKIE_SECURE === 'true',
    loginMaxIntentos: Number(process.env.LOGIN_MAX_INTENTOS ?? 5),
    loginBloqueoMinutos: Number(process.env.LOGIN_BLOQUEO_MINUTOS ?? 15),
    loginLimitePorMinuto: Number(process.env.LOGIN_LIMITE_POR_MINUTO ?? 10),
  },
  seguridad: {
    encryptionKey: process.env.ENCRYPTION_KEY,
  },
  cors: {
    origin: process.env.CORS_ORIGIN ?? '',
  },
  swagger: {
    enabled: process.env.SWAGGER_ENABLED === 'true',
  },
  notificaciones: {
    diasAntesDeVencer: Number(process.env.NOTIF_DIAS_ANTES_VENCER ?? 7),
  },
  storage: {
    localPath: process.env.STORAGE_LOCAL_PATH ?? '/storage',
  },
});
