import { Body, Controller, Get, HttpCode, Post, Put } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { ROLES } from '../../common/constants/roles.js';
import { Roles } from '../../common/decorators/roles.decorator.js';
import { UsuarioActual } from '../../common/decorators/usuario-actual.decorator.js';
import { ConfiguracionAsistenteService } from './configuracion-asistente.service.js';
import type { ConfiguracionAsistenteResponseDto, ResultadoPruebaDto } from './dto/configuracion-asistente-response.dto.js';
import { GuardarConfiguracionDto, ProbarConexionDto } from './dto/configuracion-asistente.dto.js';

@ApiTags('Asistente')
@Roles(ROLES.SUPERUSUARIO)
@Controller('configuracion/asistente')
export class ConfiguracionAsistenteController {
  constructor(private readonly configuracionService: ConfiguracionAsistenteService) {}

  @ApiOperation({ summary: 'Ver la configuración del asistente', description: 'De la clave solo devuelve sus últimos 4 caracteres.' })
  @Get()
  obtener(): Promise<ConfiguracionAsistenteResponseDto> {
    return this.configuracionService.obtener();
  }

  @ApiOperation({
    summary: 'Guardar la configuración del asistente',
    description: 'Sin `apiKey` se conserva la guardada, salvo que cambie el proveedor o la dirección.',
  })
  @Put()
  guardar(@Body() dto: GuardarConfiguracionDto, @UsuarioActual('id') actorId: string): Promise<ConfiguracionAsistenteResponseDto> {
    return this.configuracionService.guardar(dto, actorId);
  }

  @ApiOperation({ summary: 'Probar la conexión con el proveedor', description: 'Hace una consulta mínima con los datos enviados. No guarda nada.' })
  @Post('probar')
  @HttpCode(200)
  probar(@Body() dto: ProbarConexionDto): Promise<ResultadoPruebaDto> {
    return this.configuracionService.probar(dto);
  }
}
