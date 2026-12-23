import { Injectable, Logger, type OnModuleDestroy, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createPool, type Pool, type PoolConnection, type RowDataPacket } from 'mysql2/promise';

const LIMITE_MS = 5_000;
//la espera de una conexion libre va aparte: con varias pantallas abiertas a la vez se hace fila
const ESPERA_MS = 15_000;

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
      connectionLimit: 10,
      connectTimeout: LIMITE_MS,
      //fechas como texto: un DATE convertido a Date cambia de dia segun la zona
      dateStrings: true,
    });
  }

  async consultar<T>(sql: string, parametros: (string | number | null)[] = []): Promise<T[]> {
    try {
      return await this.ejecutar<T>(sql, parametros);
    } catch (error) {
      //solo el motivo: los parametros pueden traer una contraseña
      this.logger.error(`SAB no respondió: ${(error as { code?: string }).code ?? 'ERROR'}`);
      throw new ServiceUnavailableException({ message: 'SAB no está disponible. Intenta más tarde.', code: 'SAB_NO_DISPONIBLE' });
    }
  }

  //un limite para conseguir la conexion y otro para la consulta
  private async ejecutar<T>(sql: string, parametros: (string | number | null)[]): Promise<T[]> {
    const temporizadores: NodeJS.Timeout[] = [];
    let vencida = false;
    const limite = (ms: number, alVencer: () => void = () => {}) =>
      new Promise<never>((_, rechazar) => {
        temporizadores.push(
          setTimeout(() => {
            alVencer();
            rechazar(Object.assign(new Error('SAB tardó demasiado'), { code: 'LIMITE_DE_TIEMPO' }));
          }, ms),
        );
      });

    const pedida = this.pool.getConnection();
    let conexion: PoolConnection | undefined;
    try {
      conexion = await Promise.race([pedida, limite(ESPERA_MS)]);
      const consulta = conexion.execute<RowDataPacket[]>(sql, parametros);
      const [filas] = await Promise.race([
        consulta,
        limite(LIMITE_MS, () => {
          vencida = true;
        }),
      ]);
      return filas as T[];
    } finally {
      temporizadores.forEach(clearTimeout);
      if (!conexion) {
        //si la conexion llega despues del limite, se devuelve al pool
        pedida.then((tardia) => tardia.release()).catch(() => undefined);
      } else if (vencida) {
        //sigue ocupada con la consulta atorada: se cierra para dejar su lugar a otra
        conexion.destroy();
      } else {
        conexion.release();
      }
    }
  }

  async onModuleDestroy(): Promise<void> {
    await this.pool.end();
  }
}
