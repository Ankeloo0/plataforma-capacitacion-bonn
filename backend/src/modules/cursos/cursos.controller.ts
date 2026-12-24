import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBody, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { PERMISOS } from '../../common/constants/permisos.js';
import { ROLES, ROLES_CON_PERMISOS } from '../../common/constants/roles.js';
import { RequierePermiso } from '../../common/decorators/requiere-permiso.decorator.js';
import { Roles } from '../../common/decorators/roles.decorator.js';
import { UsuarioActual } from '../../common/decorators/usuario-actual.decorator.js';
import type { PaginatedResponseDto } from '../../common/dto/paginated-response.dto.js';
import type { UsuarioSesion } from '../../common/interfaces/usuario-sesion.interface.js';
import { PORTADA_TAMANO_MAXIMO_BYTES } from '../archivos/archivos.service.js';
import { CursosService } from './cursos.service.js';
import { ActualizarCursoDto, CrearCursoDto, QueryCursosDto } from './dto/curso.dto.js';
import type { CursoResponseDto } from './dto/curso-response.dto.js';

//temas y materiales estan en sus controladores
@ApiTags('Cursos')
@Roles(ROLES.SUPERUSUARIO, ...ROLES_CON_PERMISOS)
@Controller('cursos')
export class CursosController {
  constructor(private readonly cursosService: CursosService) {}

  @ApiOperation({
    summary: 'Listar cursos',
    description:
      'Búsqueda por título y filtros de estado, marca y sucursal (cursos con algún destino que llega a ellas). ' +
      'El administrador ve los que creó y los que llegan a alguna de sus sucursales; cada uno indica qué puede hacer con él.',
  })
  @RequierePermiso(PERMISOS.CURSOS_GESTIONAR, PERMISOS.CURSOS_PUBLICAR, PERMISOS.CURSOS_ASIGNAR)
  @Get()
  listar(@Query() query: QueryCursosDto, @UsuarioActual() actor: UsuarioSesion): Promise<PaginatedResponseDto<CursoResponseDto>> {
    return this.cursosService.listar(query, actor);
  }

  @ApiOperation({ summary: 'Crear un curso', description: 'Nace en borrador.' })
  @RequierePermiso(PERMISOS.CURSOS_GESTIONAR)
  @Post()
  crear(@Body() dto: CrearCursoDto, @UsuarioActual() actor: UsuarioSesion): Promise<CursoResponseDto> {
    return this.cursosService.crear(dto, actor);
  }

  @ApiOperation({ summary: 'Ver un curso', description: 'Incluye quién lo creó y quién lo modificó.' })
  @RequierePermiso(PERMISOS.CURSOS_GESTIONAR, PERMISOS.CURSOS_PUBLICAR, PERMISOS.CURSOS_ASIGNAR)
  @Get(':id')
  obtener(@Param('id', ParseUUIDPipe) id: string, @UsuarioActual() actor: UsuarioSesion): Promise<CursoResponseDto> {
    return this.cursosService.obtener(id, actor);
  }

  @ApiOperation({
    summary: 'Editar un curso',
    description: 'Envía el actualizadoEn que leíste: si alguien guardó antes, responde 409 CURSO_MODIFICADO sin guardar.',
  })
  @RequierePermiso(PERMISOS.CURSOS_GESTIONAR)
  @Patch(':id')
  actualizar(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ActualizarCursoDto,
    @UsuarioActual() actor: UsuarioSesion,
  ): Promise<CursoResponseDto> {
    return this.cursosService.actualizar(id, dto, actor);
  }

  @ApiOperation({
    summary: 'Cambiar la portada',
    description: 'JPG, PNG o WebP de hasta 10 MB. Se guarda en WebP con el lado mayor de 1280 px como máximo.',
  })
  @ApiConsumes('multipart/form-data')
  @ApiBody({ schema: { type: 'object', properties: { portada: { type: 'string', format: 'binary' } } } })
  @RequierePermiso(PERMISOS.CURSOS_GESTIONAR)
  @Put(':id/portada')
  @UseInterceptors(FileInterceptor('portada', { limits: { fileSize: PORTADA_TAMANO_MAXIMO_BYTES, files: 1 } }))
  cambiarPortada(
    @Param('id', ParseUUIDPipe) id: string,
    @UploadedFile() archivo: Express.Multer.File | undefined,
    @UsuarioActual() actor: UsuarioSesion,
  ): Promise<CursoResponseDto> {
    return this.cursosService.cambiarPortada(id, archivo, actor);
  }

  @ApiOperation({ summary: 'Quitar la portada', description: 'Se muestra la portada genérica.' })
  @RequierePermiso(PERMISOS.CURSOS_GESTIONAR)
  @Delete(':id/portada')
  quitarPortada(@Param('id', ParseUUIDPipe) id: string, @UsuarioActual() actor: UsuarioSesion): Promise<CursoResponseDto> {
    return this.cursosService.quitarPortada(id, actor);
  }

  @ApiOperation({
    summary: 'Publicar un curso',
    description:
      'Solo desde borrador. Exige al menos un tema visible y un material visible en cada tema visible (422 CURSO_INCOMPLETO), y la evaluación final completa. ' +
      'Un administrador publica si lo creó o si todos sus destinos son de sus sucursales, y además el curso debe llegar a alguna de ellas (422 CURSO_SIN_DESTINO). ' +
      'Publicar da la fecha de asignación a quienes lo reciben; empleadosNuevos dice a cuántos les llegó por primera vez.',
  })
  @RequierePermiso(PERMISOS.CURSOS_PUBLICAR)
  @HttpCode(HttpStatus.OK)
  @Post(':id/publicar')
  publicar(@Param('id', ParseUUIDPipe) id: string, @UsuarioActual() actor: UsuarioSesion): Promise<CursoResponseDto> {
    return this.cursosService.publicar(id, actor);
  }

  @ApiOperation({
    summary: 'Archivar un curso',
    description:
      'Solo un curso publicado (409 CURSO_ESTADO_INVALIDO). Deja de estar pendiente; los certificados se conservan. ' +
      'Si llega a sucursales fuera de las del administrador, solo lo archiva el superusuario, aunque el administrador lo haya creado (403 CURSO_FUERA_DE_ALCANCE).',
  })
  @RequierePermiso(PERMISOS.CURSOS_PUBLICAR)
  @HttpCode(HttpStatus.OK)
  @Post(':id/archivar')
  archivar(@Param('id', ParseUUIDPipe) id: string, @UsuarioActual() actor: UsuarioSesion): Promise<CursoResponseDto> {
    return this.cursosService.archivar(id, actor);
  }

  @ApiOperation({
    summary: 'Reactivar un curso',
    description:
      'Solo un curso archivado. Vuelve a publicado con las mismas validaciones de publicar; quien ya lo tenía conserva su fecha. Trae empleadosNuevos.',
  })
  @RequierePermiso(PERMISOS.CURSOS_PUBLICAR)
  @HttpCode(HttpStatus.OK)
  @Post(':id/reactivar')
  reactivar(@Param('id', ParseUUIDPipe) id: string, @UsuarioActual() actor: UsuarioSesion): Promise<CursoResponseDto> {
    return this.cursosService.reactivar(id, actor);
  }

  @ApiOperation({
    summary: 'Eliminar un borrador',
    description:
      'Con sus temas, materiales, archivos y portada. Uno publicado o archivado responde 409 CURSO_NO_ES_BORRADOR. ' +
      'Con un destino fuera de las sucursales del administrador, solo lo elimina el superusuario (403 CURSO_FUERA_DE_ALCANCE).',
  })
  @RequierePermiso(PERMISOS.CURSOS_GESTIONAR)
  @HttpCode(HttpStatus.NO_CONTENT)
  @Delete(':id')
  eliminar(@Param('id', ParseUUIDPipe) id: string, @UsuarioActual() actor: UsuarioSesion): Promise<void> {
    return this.cursosService.eliminar(id, actor);
  }
}
