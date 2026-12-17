import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { ApiOperation, ApiServiceUnavailableResponse, ApiTags } from '@nestjs/swagger';
import { ROLES } from '../../common/constants/roles.js';
import { Public } from '../../common/decorators/public.decorator.js';
import { Roles } from '../../common/decorators/roles.decorator.js';
import { SabService } from '../sab/sab.service.js';
import { HealthService, HealthStatus } from './health.service.js';

// Verifica que la API este arriba y conectada a PostgreSQL.
// Lo usa el healthcheck de Docker en produccion: nginx no arranca hasta que responde 200.
@ApiTags('Sistema')
@Controller('health')
export class HealthController {
  constructor(
    private readonly healthService: HealthService,
    private readonly sabService: SabService,
  ) {}

  @ApiOperation({ summary: 'Estado de la API y de la base de datos', description: 'Lo usa el healthcheck de Docker en producción. Responde 503 si la base no responde.' })
  @ApiServiceUnavailableResponse({ description: 'La base de datos no responde.' })
  @Public()
  @Get()
  async check(): Promise<HealthStatus> {
    const health = await this.healthService.check();
    if (health.status !== 'ok') {
      throw new ServiceUnavailableException({ message: 'Base de datos no disponible', code: 'DB_DOWN' });
    }
    return health;
  }

  //aparte de /health: si SAB se cae, Docker no debe dar por caida la API
  @ApiOperation({ summary: 'Estado de la conexión con SAB', description: 'Solo el superusuario.' })
  @ApiServiceUnavailableResponse({ description: 'SAB no responde.' })
  @Roles(ROLES.SUPERUSUARIO)
  @Get('sab')
  async checkSab(): Promise<{ sab: 'up' }> {
    await this.sabService.consultar('SELECT 1');
    return { sab: 'up' };
  }
}
