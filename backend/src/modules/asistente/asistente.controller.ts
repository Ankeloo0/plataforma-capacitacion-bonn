import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { TODOS_LOS_ROLES } from '../../common/constants/roles.js';
import { PermisoNoRequerido } from '../../common/decorators/requiere-permiso.decorator.js';
import { Roles } from '../../common/decorators/roles.decorator.js';
import { ConfiguracionAsistenteService } from './configuracion-asistente.service.js';
import type { EstadoAsistenteDto } from './dto/configuracion-asistente-response.dto.js';

@ApiTags('Asistente')
@Controller('asistente')
export class AsistenteController {
  constructor(private readonly configuracionService: ConfiguracionAsistenteService) {}

  @ApiOperation({ summary: 'Saber si el asistente está disponible', description: 'No llama al proveedor.' })
  @Roles(...TODOS_LOS_ROLES)
  @PermisoNoRequerido()
  @Get('estado')
  estado(): Promise<EstadoAsistenteDto> {
    return this.configuracionService.estado();
  }
}
