import { Body, Controller, Get, HttpCode, HttpStatus, Param, ParseIntPipe, ParseUUIDPipe, Post, Put, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { PERMISOS } from '../../common/constants/permisos.js';
import { ROLES, ROLES_CON_PERMISOS } from '../../common/constants/roles.js';
import { PermisoNoRequerido, RequierePermiso } from '../../common/decorators/requiere-permiso.decorator.js';
import { Roles } from '../../common/decorators/roles.decorator.js';
import { UsuarioActual } from '../../common/decorators/usuario-actual.decorator.js';
import type { PaginatedResponseDto } from '../../common/dto/paginated-response.dto.js';
import { PaginationQueryDto } from '../../common/dto/pagination-query.dto.js';
import type { UsuarioSesion } from '../../common/interfaces/usuario-sesion.interface.js';
import type { EvaluacionAgotadaDto, IntentoDelHistorialDto, IntentoResponseDto, MiEvaluacionResponseDto, ResultadoIntentoDto } from './dto/intento-response.dto.js';
import { OtorgarIntentosDto, ResponderDto } from './dto/intento.dto.js';
import { IntentosService } from './intentos.service.js';

@ApiTags('Presentar evaluaciones')
@Roles(...ROLES_CON_PERMISOS, ROLES.EMPLEADO)
@PermisoNoRequerido()
@Controller()
export class IntentosController {
  constructor(private readonly intentosService: IntentosService) {}

  @ApiOperation({
    summary: 'Una evaluación antes de presentarla',
    description:
      'Sus datos y su estado para el empleado: BLOQUEADA, DISPONIBLE, EN_CURSO, APROBADA o AGOTADA, sin preguntas. ' +
      '404 EVALUACION_NO_ENCONTRADA si no recibe el curso, el tema está oculto o le faltan preguntas.',
  })
  @Get('evaluaciones/:id/mi-evaluacion')
  miEvaluacion(@Param('id', ParseUUIDPipe) id: string, @UsuarioActual() actor: UsuarioSesion): Promise<MiEvaluacionResponseDto> {
    return this.intentosService.miEvaluacion(id, actor);
  }

  @ApiOperation({
    summary: 'Iniciar o continuar un intento',
    description:
      'Si ya tiene uno abierto y con tiempo, lo devuelve. Si no, crea uno con preguntas al azar y el servidor fija la expiración. ' +
      '409 EVALUACION_YA_APROBADA; 422 EVALUACION_BLOQUEADA o INTENTOS_AGOTADOS.',
  })
  @Post('evaluaciones/:id/intentos')
  iniciar(@Param('id', ParseUUIDPipe) id: string, @UsuarioActual() actor: UsuarioSesion): Promise<IntentoResponseDto> {
    return this.intentosService.iniciar(id, actor);
  }

  @ApiOperation({
    summary: 'Ver un intento',
    description:
      'Abierto: preguntas en su orden, sin decir cuáles son correctas, con lo marcado y los segundos restantes. Calificado: solo el resultado. ' +
      'Si venció, se califica con lo respondido. 404 si es de otro empleado.',
  })
  @Get('intentos/:id')
  obtener(@Param('id', ParseUUIDPipe) id: string, @UsuarioActual() actor: UsuarioSesion): Promise<IntentoResponseDto> {
    return this.intentosService.obtener(id, actor);
  }

  @ApiOperation({
    summary: 'Guardar una respuesta',
    description:
      'Reemplaza la respuesta de esa pregunta. UNICA lleva exactamente una opción; MULTIPLE, las que marque, y vacía queda sin responder (400 RESPUESTA_INVALIDA). ' +
      '422 INTENTO_FINALIZADO o INTENTO_EXPIRADO.',
  })
  @HttpCode(HttpStatus.NO_CONTENT)
  @Put('intentos/:id/respuestas/:preguntaId')
  responder(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('preguntaId', ParseUUIDPipe) preguntaId: string,
    @Body() dto: ResponderDto,
    @UsuarioActual() actor: UsuarioSesion,
  ): Promise<void> {
    return this.intentosService.responder(id, preguntaId, dto.opcionIds, actor);
  }

  @ApiOperation({
    summary: 'Enviar un intento',
    description: 'Lo califica todo o nada por pregunta y devuelve la calificación y si aprobó. Enviarlo otra vez devuelve el mismo resultado.',
  })
  @HttpCode(HttpStatus.OK)
  @Post('intentos/:id/enviar')
  enviar(@Param('id', ParseUUIDPipe) id: string, @UsuarioActual() actor: UsuarioSesion): Promise<ResultadoIntentoDto> {
    return this.intentosService.enviar(id, actor);
  }
}

@ApiTags('Evaluaciones')
@Roles(ROLES.SUPERUSUARIO, ...ROLES_CON_PERMISOS)
@RequierePermiso(PERMISOS.INTENTOS_OTORGAR)
@Controller()
export class IntentosAdicionalesController {
  constructor(private readonly intentosService: IntentosService) {}

  @ApiOperation({
    summary: 'Historial de evaluaciones de un empleado',
    description:
      'Todos sus intentos, del más reciente al más antiguo, también de cursos que ya no recibe. Sin preguntas ni respuestas. ' +
      'Con "Ver empleados"; 404 si el empleado está fuera del alcance.',
  })
  @RequierePermiso(PERMISOS.EMPLEADOS_VER)
  @Get('empleados/:sabUsuarioId/intentos')
  historial(
    @Param('sabUsuarioId', ParseIntPipe) sabUsuarioId: number,
    @Query() query: PaginationQueryDto,
    @UsuarioActual() actor: UsuarioSesion,
  ): Promise<PaginatedResponseDto<IntentoDelHistorialDto>> {
    return this.intentosService.historial(sabUsuarioId, query, actor);
  }

  @ApiOperation({
    summary: 'Evaluaciones con intentos agotados de un empleado',
    description: 'De los cursos que recibe hoy: sin aprobar, sin intento abierto y sin intentos disponibles. 404 si el empleado está fuera del alcance.',
  })
  @Get('empleados/:sabUsuarioId/evaluaciones-agotadas')
  agotadas(@Param('sabUsuarioId', ParseIntPipe) sabUsuarioId: number, @UsuarioActual() actor: UsuarioSesion): Promise<EvaluacionAgotadaDto[]> {
    return this.intentosService.agotadas(sabUsuarioId, actor);
  }

  @ApiOperation({
    summary: 'Otorgar intentos adicionales',
    description:
      'Solo si el empleado agotó sus intentos (422 INTENTOS_NO_AGOTADOS). Queda registrado quién y cuándo. ' +
      '404 si el empleado está fuera del alcance; 422 EMPLEADO_INACTIVO.',
  })
  @HttpCode(HttpStatus.NO_CONTENT)
  @Post('evaluaciones/:id/intentos-adicionales')
  otorgar(@Param('id', ParseUUIDPipe) id: string, @Body() dto: OtorgarIntentosDto, @UsuarioActual() actor: UsuarioSesion): Promise<void> {
    return this.intentosService.otorgar(id, dto, actor);
  }
}
