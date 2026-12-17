import { Injectable, Logger, type OnModuleDestroy, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createPool, type Pool, type RowDataPacket } from 'mysql2/promise';

const LIMITE_MS = 5_000;

//unica puerta a SAB, el sistema de la empresa: los demas modulos le piden los datos a este
@Injectable()
export class SabService implements OnModuleDestroy {
  private readonly logger = new Logger(SabService.name);
  private readonly pool: Pool;

  constructor(config: ConfigService) {
    //el pool no se conecta hasta la primera consulta: la API arranca aunque SAB este caido
    this.pool = createPool({
      host: config.get<string>('sab.host'),
      port: config.get<number>('sab.port'),
      database: config.get<string>('sab.name'),
      user: config.get<string>('sab.user'),
      password: config.get<string>('sab.password'),
      //cifra sin comprobar la identidad del servidor: el certificado que genera MySQL es autofirmado
      ssl: config.get<boolean>('sab.ssl') ? { rejectUnauthorized: false } : undefined,
      charset: 'utf8mb4',
      connectionLimit: 3,
      connectTimeout: LIMITE_MS,
      //fechas como texto: un DATE convertido a Date cambia de dia segun la zona
      dateStrings: true,
    });
  }

  async consultar<T>(sql: string, parametros: (string | number | null)[] = []): Promise<T[]> {
    try {
      const [filas] = await this.pool.execute<RowDataPacket[]>({ sql, timeout: LIMITE_MS }, parametros);
      return filas as T[];
    } catch (error) {
      //solo el motivo: los parametros pueden traer una contraseña
      this.logger.error(`SAB no respondió: ${(error as { code?: string }).code ?? 'ERROR'}`);
      throw new ServiceUnavailableException({ message: 'SAB no está disponible. Intenta más tarde.', code: 'SAB_NO_DISPONIBLE' });
    }
  }

  async onModuleDestroy(): Promise<void> {
    await this.pool.end();
  }
}
