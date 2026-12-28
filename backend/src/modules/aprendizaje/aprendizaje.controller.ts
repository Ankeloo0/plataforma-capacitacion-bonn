import { Body, Controller, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Post, Put, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { TODOS_LOS_ROLES } from '../../common/constants/roles.js';
import { PermisoNoRequerido } from '../../common/decorators/requiere-permiso.decorator.js';
import { Roles } from '../../common/decorators/roles.decorator.js';
import { UsuarioActual } from '../../common/decorators/usuario-actual.decorator.js';
import type { PaginatedResponseDto } from '../../common/dto/paginated-response.dto.js';
import type { UsuarioSesion } from '../../common/interfaces/usuario-sesion.interface.js';
import { AprendizajeService } from './aprendizaje.service.js';
import type { ResumenEmpleadoDto } from './dto/resumen-empleado.dto.js';
import type { MiCursoDetalleResponseDto, MiCursoResponseDto } from './dto/mi-curso-response.dto.js';
import { PosicionVideoDto, QueryMisCursosDto } from './dto/mis-cursos.dto.js';

//todos toman cursos, tambien el superusuario
@ApiTags('Mis cursos')
@Roles(...TODOS_LOS_ROLES)
@PermisoNoRequerido()
@Controller('mis-cursos')
export class AprendizajeController {
  constructor(private readonly aprendizajeService: AprendizajeService) {}

  @ApiOperation({
    summary: 'Mis cursos',
    description:
      'Los cursos publicados que el empleado recibe por algún destino, una sola vez aunque lleguen por varios. ' +
      'Obligatorios y próximos a vencer primero. Filtros: título, obligatorio, porVencer (vencen en los próximos NOTIF_DIAS_ANTES_VENCER días, 7 por defecto), enProceso (con avance y sin vencer) y completados (con certificado). ' +
      'Cada curso trae su avance de 0 a 100, sus temas completados y su estado: NO_INICIADO, EN_PROCESO, VENCIDO o COMPLETADO.',
  })
  @Get()
  listar(@Query() query: QueryMisCursosDto, @UsuarioActual() actor: UsuarioSesion): Promise<PaginatedResponseDto<MiCursoResponseDto>> {
    return this.aprendizajeService.misCursos(query, actor);
  }

  @ApiOperation({
    summary: 'Mi resumen',
    description: 'Resumen del empleado: obligatorios y el próximo a vencer, cursos por estado a hoy, y certificados y horas acumulados.',
  })
  @Get('resumen')
  resumen(@UsuarioActual() actor: UsuarioSesion): Promise<ResumenEmpleadoDto> {
    return this.aprendizajeService.miResumen(actor);
  }

  @ApiOperation({
    summary: 'Ver uno de mis cursos',
    description:
      'El curso con sus temas y materiales visibles, en orden, con su avance. Cada tema trae su estado (COMPLETADO, DISPONIBLE o BLOQUEADO) ' +
      'y cada material si ya lo completó. Si no lo recibe, 404 CURSO_NO_ENCONTRADO.',
  })
  @Get(':cursoId')
  obtener(
    @Param('cursoId', ParseUUIDPipe) cursoId: string,
    @UsuarioActual() actor: UsuarioSesion,
  ): Promise<MiCursoDetalleResponseDto> {
    return this.aprendizajeService.miCurso(cursoId, actor);
  }

  @ApiOperation({
    summary: 'Registrar que abrió un material',
    description:
      'Suma una consulta: la primera, la última y el total. 404 MATERIAL_NO_ENCONTRADO si no es de un curso suyo o está oculto; 422 TEMA_BLOQUEADO si su tema sigue bloqueado o MATERIAL_BLOQUEADO si le faltan los anteriores del tema.',
  })
  @HttpCode(HttpStatus.NO_CONTENT)
  @Post('materiales/:materialId/consulta')
  registrarConsulta(@Param('materialId', ParseUUIDPipe) materialId: string, @UsuarioActual() actor: UsuarioSesion): Promise<void> {
    return this.aprendizajeService.registrarConsulta(materialId, actor);
  }

  @ApiOperation({
    summary: 'Marcar un material como completado',
    description:
      'Se completa solo según su tipo: el video al terminar, la página al llegar al final, la imagen al mostrarse y el PDF, el documento o el enlace al abrirlos. ' +
      'Marcarlo otra vez no cambia nada. Mismos errores que la consulta.',
  })
  @HttpCode(HttpStatus.NO_CONTENT)
  @Post('materiales/:materialId/completar')
  completar(@Param('materialId', ParseUUIDPipe) materialId: string, @UsuarioActual() actor: UsuarioSesion): Promise<void> {
    return this.aprendizajeService.completar(materialId, actor);
  }

  @ApiOperation({
    summary: 'Guardar dónde se quedó en un video',
    description:
      'El segundo del video donde se quedó, para continuar desde ahí al volver; GET /mis-cursos/:cursoId lo devuelve en posicionSegundos. ' +
      'Solo videos (422 MATERIAL_NO_ES_VIDEO). Mismos errores que la consulta.',
  })
  @HttpCode(HttpStatus.NO_CONTENT)
  @Put('materiales/:materialId/posicion')
  guardarPosicion(
    @Param('materialId', ParseUUIDPipe) materialId: string,
    @Body() dto: PosicionVideoDto,
    @UsuarioActual() actor: UsuarioSesion,
  ): Promise<void> {
    return this.aprendizajeService.guardarPosicion(materialId, dto.segundos, actor);
  }
}
