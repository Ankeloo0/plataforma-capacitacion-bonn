import { Controller, Get, Param, ParseUUIDPipe, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { ROLES } from '../../common/constants/roles.js';
import { Roles } from '../../common/decorators/roles.decorator.js';
import { UsuarioActual } from '../../common/decorators/usuario-actual.decorator.js';
import type { PaginatedResponseDto } from '../../common/dto/paginated-response.dto.js';
import type { UsuarioSesion } from '../../common/interfaces/usuario-sesion.interface.js';
import { AprendizajeService } from './aprendizaje.service.js';
import type { MiCursoDetalleResponseDto, MiCursoResponseDto } from './dto/mi-curso-response.dto.js';
import { QueryMisCursosDto } from './dto/mis-cursos.dto.js';

@ApiTags('Mis cursos')
@Roles(ROLES.EMPLEADO)
@Controller('mis-cursos')
export class AprendizajeController {
  constructor(private readonly aprendizajeService: AprendizajeService) {}

  @ApiOperation({
    summary: 'Mis cursos',
    description:
      'Los cursos publicados que el empleado recibe por algún destino, una sola vez aunque lleguen por varios. ' +
      'Obligatorios y próximos a vencer primero. Filtros: título, obligatorio y porVencer (con fecha límite que todavía no pasa). ' +
      'Estado NO_INICIADO o VENCIDO.',
  })
  @Get()
  listar(@Query() query: QueryMisCursosDto, @UsuarioActual() actor: UsuarioSesion): Promise<PaginatedResponseDto<MiCursoResponseDto>> {
    return this.aprendizajeService.misCursos(query, actor);
  }

  @ApiOperation({
    summary: 'Ver uno de mis cursos',
    description: 'El curso con sus temas y materiales visibles, en orden. Si no lo recibe, 404 CURSO_NO_ENCONTRADO.',
  })
  @Get(':cursoId')
  obtener(
    @Param('cursoId', ParseUUIDPipe) cursoId: string,
    @UsuarioActual() actor: UsuarioSesion,
  ): Promise<MiCursoDetalleResponseDto> {
    return this.aprendizajeService.miCurso(cursoId, actor);
  }
}
