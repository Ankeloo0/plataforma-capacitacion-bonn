import { Body, Controller, Delete, HttpCode, HttpStatus, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { PERMISOS } from '../../common/constants/permisos.js';
import { ROLES, ROLES_CON_PERMISOS } from '../../common/constants/roles.js';
import { RequierePermiso } from '../../common/decorators/requiere-permiso.decorator.js';
import { Roles } from '../../common/decorators/roles.decorator.js';
import { UsuarioActual } from '../../common/decorators/usuario-actual.decorator.js';
import type { UsuarioSesion } from '../../common/interfaces/usuario-sesion.interface.js';
import { ActualizarPreguntaDto, CrearPreguntaDto } from './dto/evaluacion.dto.js';
import type { PreguntaResponseDto } from './dto/evaluacion-response.dto.js';
import { PreguntasService } from './preguntas.service.js';

@ApiTags('Evaluaciones')
@Roles(ROLES.SUPERUSUARIO, ...ROLES_CON_PERMISOS)
@RequierePermiso(PERMISOS.CURSOS_GESTIONAR)
@Controller()
export class PreguntasController {
  constructor(private readonly preguntasService: PreguntasService) {}

  @ApiOperation({
    summary: 'Agregar una pregunta',
    description:
      'tipo UNICA lleva exactamente una opción correcta; MULTIPLE, al menos una. De 2 a 10 opciones, sin textos repetidos (400 PREGUNTA_INVALIDA).',
  })
  @Post('evaluaciones/:evaluacionId/preguntas')
  crear(
    @Param('evaluacionId', ParseUUIDPipe) evaluacionId: string,
    @Body() dto: CrearPreguntaDto,
    @UsuarioActual() actor: UsuarioSesion,
  ): Promise<PreguntaResponseDto> {
    return this.preguntasService.crear(evaluacionId, dto, actor);
  }

  @ApiOperation({
    summary: 'Editar una pregunta',
    description: 'Se envía completa: sus opciones reemplazan a las anteriores. Envía el actualizadoEn que leíste.',
  })
  @Patch('preguntas/:id')
  actualizar(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ActualizarPreguntaDto,
    @UsuarioActual() actor: UsuarioSesion,
  ): Promise<PreguntaResponseDto> {
    return this.preguntasService.actualizar(id, dto, actor);
  }

  @ApiOperation({
    summary: 'Desactivar una pregunta',
    description: 'Deja de salir en los intentos nuevos. En un curso publicado, la evaluación debe conservar sus preguntas mínimas (422 EVALUACION_EN_USO).',
  })
  @HttpCode(HttpStatus.OK)
  @Post('preguntas/:id/desactivar')
  desactivar(@Param('id', ParseUUIDPipe) id: string, @UsuarioActual() actor: UsuarioSesion): Promise<PreguntaResponseDto> {
    return this.preguntasService.cambiarActivo(id, false, actor);
  }

  @ApiOperation({ summary: 'Activar una pregunta desactivada' })
  @HttpCode(HttpStatus.OK)
  @Post('preguntas/:id/activar')
  activar(@Param('id', ParseUUIDPipe) id: string, @UsuarioActual() actor: UsuarioSesion): Promise<PreguntaResponseDto> {
    return this.preguntasService.cambiarActivo(id, true, actor);
  }

  @ApiOperation({ summary: 'Eliminar una pregunta', description: 'Con sus opciones. En un curso publicado, igual que desactivarla.' })
  @HttpCode(HttpStatus.NO_CONTENT)
  @Delete('preguntas/:id')
  eliminar(@Param('id', ParseUUIDPipe) id: string, @UsuarioActual() actor: UsuarioSesion): Promise<void> {
    return this.preguntasService.eliminar(id, actor);
  }
}
