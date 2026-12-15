import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { PERMISOS } from '../../common/constants/permisos.js';
import { ROLES, ROLES_CON_PERMISOS } from '../../common/constants/roles.js';
import { RequierePermiso } from '../../common/decorators/requiere-permiso.decorator.js';
import { Roles } from '../../common/decorators/roles.decorator.js';
import { UsuarioActual } from '../../common/decorators/usuario-actual.decorator.js';
import type { UsuarioSesion } from '../../common/interfaces/usuario-sesion.interface.js';
import { ActualizarEvaluacionDto, CrearEvaluacionDto } from './dto/evaluacion.dto.js';
import type { EvaluacionResponseDto, EvaluacionResumenDto } from './dto/evaluacion-response.dto.js';
import { EvaluacionesService } from './evaluaciones.service.js';

@ApiTags('Evaluaciones')
@Roles(ROLES.SUPERUSUARIO, ...ROLES_CON_PERMISOS)
@Controller()
export class EvaluacionesController {
  constructor(private readonly evaluacionesService: EvaluacionesService) {}

  @ApiOperation({
    summary: 'Evaluaciones de un curso',
    description: 'La final (temaId null) y las de sus temas, incluidos los ocultos, con cuántas preguntas activas tiene cada una.',
  })
  @RequierePermiso(PERMISOS.CURSOS_GESTIONAR, PERMISOS.CURSOS_PUBLICAR, PERMISOS.CURSOS_ASIGNAR)
  @Get('cursos/:cursoId/evaluaciones')
  listar(@Param('cursoId', ParseUUIDPipe) cursoId: string, @UsuarioActual() actor: UsuarioSesion): Promise<EvaluacionResumenDto[]> {
    return this.evaluacionesService.listar(cursoId, actor);
  }

  @ApiOperation({
    summary: 'Crear la evaluación final',
    description:
      'Una por curso (409 EVALUACION_FINAL_DUPLICADA). tiempoLimiteMinutos, maxIntentos y preguntasPorIntento son opcionales: vacíos, sin límite.',
  })
  @RequierePermiso(PERMISOS.CURSOS_GESTIONAR)
  @Post('cursos/:cursoId/evaluacion-final')
  crearFinal(
    @Param('cursoId', ParseUUIDPipe) cursoId: string,
    @Body() dto: CrearEvaluacionDto,
    @UsuarioActual() actor: UsuarioSesion,
  ): Promise<EvaluacionResponseDto> {
    return this.evaluacionesService.crearFinal(cursoId, dto, actor);
  }

  @ApiOperation({ summary: 'Crear la evaluación de un tema', description: 'Opcional, una por tema (409 EVALUACION_TEMA_DUPLICADA).' })
  @RequierePermiso(PERMISOS.CURSOS_GESTIONAR)
  @Post('temas/:temaId/evaluacion')
  crearDeTema(
    @Param('temaId', ParseUUIDPipe) temaId: string,
    @Body() dto: CrearEvaluacionDto,
    @UsuarioActual() actor: UsuarioSesion,
  ): Promise<EvaluacionResponseDto> {
    return this.evaluacionesService.crearDeTema(temaId, dto, actor);
  }

  @ApiOperation({ summary: 'Una evaluación', description: 'Sus datos y todas sus preguntas con sus opciones, incluidas las desactivadas.' })
  @RequierePermiso(PERMISOS.CURSOS_GESTIONAR, PERMISOS.CURSOS_PUBLICAR, PERMISOS.CURSOS_ASIGNAR)
  @Get('evaluaciones/:id')
  obtener(@Param('id', ParseUUIDPipe) id: string, @UsuarioActual() actor: UsuarioSesion): Promise<EvaluacionResponseDto> {
    return this.evaluacionesService.obtener(id, actor);
  }

  @ApiOperation({
    summary: 'Editar una evaluación',
    description:
      'Envía el actualizadoEn que leíste. En un curso publicado, preguntasPorIntento no puede pasar de sus preguntas activas (422 EVALUACION_EN_USO).',
  })
  @RequierePermiso(PERMISOS.CURSOS_GESTIONAR)
  @Patch('evaluaciones/:id')
  actualizar(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ActualizarEvaluacionDto,
    @UsuarioActual() actor: UsuarioSesion,
  ): Promise<EvaluacionResponseDto> {
    return this.evaluacionesService.actualizar(id, dto, actor);
  }

  @ApiOperation({
    summary: 'Eliminar una evaluación',
    description: 'Con sus preguntas. La final solo se elimina mientras el curso es borrador (409 EVALUACION_FINAL_OBLIGATORIA).',
  })
  @RequierePermiso(PERMISOS.CURSOS_GESTIONAR)
  @HttpCode(HttpStatus.NO_CONTENT)
  @Delete('evaluaciones/:id')
  eliminar(@Param('id', ParseUUIDPipe) id: string, @UsuarioActual() actor: UsuarioSesion): Promise<void> {
    return this.evaluacionesService.eliminar(id, actor);
  }
}
