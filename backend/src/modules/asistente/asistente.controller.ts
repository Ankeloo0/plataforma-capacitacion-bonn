import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query, UseGuards } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { PERMISOS } from '../../common/constants/permisos.js';
import { ROLES, ROLES_CON_PERMISOS, TODOS_LOS_ROLES } from '../../common/constants/roles.js';
import { PermisoNoRequerido, RequierePermiso } from '../../common/decorators/requiere-permiso.decorator.js';
import { Roles } from '../../common/decorators/roles.decorator.js';
import { UsuarioActual } from '../../common/decorators/usuario-actual.decorator.js';
import type { PaginatedResponseDto } from '../../common/dto/paginated-response.dto.js';
import { PaginationQueryDto } from '../../common/dto/pagination-query.dto.js';
import type { UsuarioSesion } from '../../common/interfaces/usuario-sesion.interface.js';
import { AsistenteService } from './asistente.service.js';
import type { EstadoAsistenteDto } from './dto/configuracion-asistente-response.dto.js';
import { type ConversacionDetalleResponseDto, type ConversacionResponseDto, PreguntarDto } from './dto/conversacion.dto.js';
import { LimitePreguntasGuard, PREGUNTAS_POR_MINUTO } from './limite-preguntas.guard.js';

const LIMITE = { default: { limit: PREGUNTAS_POR_MINUTO, ttl: 60_000 } };

//el superusuario lo configura, no lo usa
@ApiTags('Asistente')
@Roles(...ROLES_CON_PERMISOS, ROLES.EMPLEADO)
@RequierePermiso(PERMISOS.ASISTENTE_USAR)
@Controller('asistente')
export class AsistenteController {
  constructor(private readonly asistenteService: AsistenteService) {}

  @ApiOperation({ summary: 'Saber si el asistente está disponible', description: 'No llama al proveedor.' })
  @Roles(...TODOS_LOS_ROLES)
  @PermisoNoRequerido()
  @Get('estado')
  estado(@UsuarioActual() actor: UsuarioSesion): Promise<EstadoAsistenteDto> {
    return this.asistenteService.estado(actor);
  }

  @ApiOperation({ summary: 'Mis conversaciones', description: 'Las más recientes primero.' })
  @Get('conversaciones')
  listar(@Query() query: PaginationQueryDto, @UsuarioActual() actor: UsuarioSesion): Promise<PaginatedResponseDto<ConversacionResponseDto>> {
    return this.asistenteService.listar(query, actor);
  }

  @ApiOperation({ summary: 'Ver una de mis conversaciones', description: 'La de otra persona responde 404.' })
  @Get('conversaciones/:id')
  obtener(@Param('id', ParseUUIDPipe) id: string, @UsuarioActual() actor: UsuarioSesion): Promise<ConversacionDetalleResponseDto> {
    return this.asistenteService.obtener(id, actor);
  }

  @ApiOperation({
    summary: 'Empezar una conversación con una pregunta',
    description: 'Responde solo con el contenido de los cursos de la persona. Si el modelo falla, no se guarda nada.',
  })
  @UseGuards(LimitePreguntasGuard)
  @Throttle(LIMITE)
  @Post('conversaciones')
  empezar(@Body() dto: PreguntarDto, @UsuarioActual() actor: UsuarioSesion): Promise<ConversacionDetalleResponseDto> {
    return this.asistenteService.preguntar(null, dto.pregunta, actor);
  }

  @ApiOperation({ summary: 'Seguir una conversación' })
  @UseGuards(LimitePreguntasGuard)
  @Throttle(LIMITE)
  @Post('conversaciones/:id/mensajes')
  seguir(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: PreguntarDto,
    @UsuarioActual() actor: UsuarioSesion,
  ): Promise<ConversacionDetalleResponseDto> {
    return this.asistenteService.preguntar(id, dto.pregunta, actor);
  }
}
