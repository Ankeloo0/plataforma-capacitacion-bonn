import { Body, Controller, Get, Param, ParseIntPipe, Patch } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { PERMISOS } from '../../common/constants/permisos.js';
import { ROLES } from '../../common/constants/roles.js';
import { PermisoNoRequerido, RequierePermiso } from '../../common/decorators/requiere-permiso.decorator.js';
import { Roles } from '../../common/decorators/roles.decorator.js';
import { UsuarioActual } from '../../common/decorators/usuario-actual.decorator.js';
import { ConfigurarMarcaDto } from './dto/marca.dto.js';
import type { MarcaResponseDto } from './dto/marca-response.dto.js';
import { MarcasService } from './marcas.service.js';

@ApiTags('Marcas')
@Roles(ROLES.SUPERUSUARIO, ROLES.ADMIN)
@RequierePermiso(PERMISOS.MARCAS_GESTIONAR)
@Controller('marcas')
export class MarcasController {
  constructor(private readonly marcasService: MarcasService) {}

  //lo usan los selectores de sucursal y de destinos de cualquier administrador
  @ApiOperation({ summary: 'Listar marcas', description: 'Las de SAB, sin paginar, con cuántas sucursales y empresas activas usan cada una.' })
  @PermisoNoRequerido()
  @Get()
  listar(): Promise<MarcaResponseDto[]> {
    return this.marcasService.listar();
  }

  @ApiOperation({ summary: 'Ver una marca', description: 'Incluye las instrucciones del asistente para la marca.' })
  @Get(':id')
  obtener(@Param('id', ParseIntPipe) id: number): Promise<MarcaResponseDto> {
    return this.marcasService.obtener(id);
  }

  @ApiOperation({
    summary: 'Configurar una marca',
    description: 'Las instrucciones del asistente. El cambio afecta a todas las sucursales que la venden, de cualquier empresa.',
  })
  @Patch(':id')
  configurar(@Param('id', ParseIntPipe) id: number, @Body() dto: ConfigurarMarcaDto, @UsuarioActual('id') actorId: string): Promise<MarcaResponseDto> {
    return this.marcasService.configurar(id, dto, actorId);
  }
}
