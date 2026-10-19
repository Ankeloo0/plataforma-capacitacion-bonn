import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { PERMISOS } from '../../common/constants/permisos.js';
import { ROLES } from '../../common/constants/roles.js';
import { RequierePermiso } from '../../common/decorators/requiere-permiso.decorator.js';
import { Roles } from '../../common/decorators/roles.decorator.js';
import { UsuarioActual } from '../../common/decorators/usuario-actual.decorator.js';
import type { PaginatedResponseDto } from '../../common/dto/paginated-response.dto.js';
import type { UsuarioSesion } from '../../common/interfaces/usuario-sesion.interface.js';
import { DestinosService } from './destinos.service.js';
import { CrearDestinoDto, QueryAsignadosDto } from './dto/destino.dto.js';
import type { AsignadoResponseDto, DestinoResponseDto } from './dto/destino-response.dto.js';

@ApiTags('Destinos')
@Roles(ROLES.SUPERUSUARIO, ROLES.ADMIN)
@RequierePermiso(PERMISOS.CURSOS_ASIGNAR)
@Controller()
export class DestinosController {
  constructor(private readonly destinosService: DestinosService) {}

  @ApiOperation({
    summary: 'Destinos de un curso',
    description:
      'Cada destino con el número de empleados activos a los que llega, aunque el curso siga en borrador, y si quien consulta puede retirarlo. ' +
      'Al administrador solo se le cuentan los empleados de sus sucursales.',
  })
  @Get('cursos/:id/destinos')
  listar(@Param('id', ParseUUIDPipe) id: string, @UsuarioActual() actor: UsuarioSesion): Promise<DestinoResponseDto[]> {
    return this.destinosService.listar(id, actor);
  }

  @ApiOperation({
    summary: 'Agregar un destino',
    description:
      'El tipo lleva solo su dato (empresaId, marcaId, sucursalId o empleadoId; ninguno para TODOS) y, salvo EMPLEADO, un área o un puesto opcional. ' +
      'diasParaCompletar da el plazo contado desde que cada empleado recibe el curso; con fecha límite fija en el curso responde 422 DESTINO_DIAS_CON_FECHA_FIJA. ' +
      'Un administrador solo crea destinos SUCURSAL y EMPLEADO de sus sucursales (403 DESTINO_FUERA_DE_ALCANCE). Un destino repetido responde 409 DESTINO_DUPLICADO. ' +
      'empleadosNuevos dice a cuántos empleados les llegó el curso por primera vez (0 en borrador).',
  })
  @Post('cursos/:id/destinos')
  agregar(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CrearDestinoDto,
    @UsuarioActual() actor: UsuarioSesion,
  ): Promise<DestinoResponseDto> {
    return this.destinosService.agregar(id, dto, actor);
  }

  @ApiOperation({
    summary: 'Retirar un destino',
    description:
      'El avance y los certificados se conservan. Un administrador solo retira destinos de sus sucursales o de sus empleados que haya puesto un administrador (403 DESTINO_NO_RETIRABLE).',
  })
  @HttpCode(HttpStatus.NO_CONTENT)
  @Delete('destinos/:id')
  retirar(@Param('id', ParseUUIDPipe) id: string, @UsuarioActual() actor: UsuarioSesion): Promise<void> {
    return this.destinosService.retirar(id, actor);
  }

  @ApiOperation({
    summary: 'A quién llega un curso',
    description:
      'Empleados que reciben el curso publicado, con la fecha en que lo recibieron, su fecha límite y los destinos por los que les llega. ' +
      'El administrador solo ve los de sus sucursales.',
  })
  @Get('cursos/:id/asignados')
  listarAsignados(
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: QueryAsignadosDto,
    @UsuarioActual() actor: UsuarioSesion,
  ): Promise<PaginatedResponseDto<AsignadoResponseDto>> {
    return this.destinosService.listarAsignados(id, query, actor);
  }
}
