import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Put, Query, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBody, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ROLES } from '../../common/constants/roles.js';
import { Roles } from '../../common/decorators/roles.decorator.js';
import { UsuarioActual } from '../../common/decorators/usuario-actual.decorator.js';
import type { PaginatedResponseDto } from '../../common/dto/paginated-response.dto.js';
import { IMAGEN_EMPRESA_TAMANO_MAXIMO_BYTES } from '../archivos/archivos.service.js';
import { ActualizarEmpresaDto, CrearEmpresaDto, QueryEmpresasDto } from './dto/empresa.dto.js';
import { EmpresaResponseDto } from './dto/empresa-response.dto.js';
import { EmpresasService } from './empresas.service.js';

@ApiTags('Empresas')
@Roles(ROLES.SUPERUSUARIO)
@Controller('empresas')
export class EmpresasController {
  constructor(private readonly empresasService: EmpresasService) {}

  @ApiOperation({ summary: 'Listar empresas', description: 'Con búsqueda por nombre, razón social o prefijo, filtro de estado e indicadores.' })
  @Get()
  listar(@Query() query: QueryEmpresasDto): Promise<PaginatedResponseDto<EmpresaResponseDto>> {
    return this.empresasService.listar(query);
  }

  @ApiOperation({ summary: 'Crear una empresa', description: 'Con su prefijo de folio, único en la plataforma.' })
  @Post()
  crear(@Body() dto: CrearEmpresaDto, @UsuarioActual('id') actorId: string): Promise<EmpresaResponseDto> {
    return this.empresasService.crear(dto, actorId);
  }

  @ApiOperation({ summary: 'Ver una empresa', description: 'Datos, indicadores y quién la creó y modificó.' })
  @Get(':id')
  obtener(@Param('id', ParseUUIDPipe) id: string): Promise<EmpresaResponseDto> {
    return this.empresasService.obtener(id);
  }

  @ApiOperation({ summary: 'Editar una empresa', description: 'Los certificados ya emitidos conservan su folio aunque cambie el prefijo.' })
  @Patch(':id')
  actualizar(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ActualizarEmpresaDto,
    @UsuarioActual('id') actorId: string,
  ): Promise<EmpresaResponseDto> {
    return this.empresasService.actualizar(id, dto, actorId);
  }

  @ApiOperation({
    summary: 'Cambiar el logotipo',
    description: 'JPG, PNG o WebP de hasta 5 MB; se guarda en PNG. Solo afecta a los certificados que se emitan desde ahora.',
  })
  @ApiConsumes('multipart/form-data')
  @ApiBody({ schema: { type: 'object', properties: { imagen: { type: 'string', format: 'binary' } } } })
  @Put(':id/logo')
  @UseInterceptors(FileInterceptor('imagen', { limits: { fileSize: IMAGEN_EMPRESA_TAMANO_MAXIMO_BYTES, files: 1 } }))
  cambiarLogo(
    @Param('id', ParseUUIDPipe) id: string,
    @UploadedFile() archivo: Express.Multer.File | undefined,
    @UsuarioActual('id') actorId: string,
  ): Promise<EmpresaResponseDto> {
    return this.empresasService.cambiarImagen(id, 'logoArchivoId', archivo, actorId);
  }

  @ApiOperation({ summary: 'Quitar el logotipo', description: 'Los certificados nuevos llevan el nombre de la empresa en su lugar.' })
  @Delete(':id/logo')
  quitarLogo(@Param('id', ParseUUIDPipe) id: string, @UsuarioActual('id') actorId: string): Promise<EmpresaResponseDto> {
    return this.empresasService.quitarImagen(id, 'logoArchivoId', actorId);
  }

  @ApiOperation({
    summary: 'Cambiar la firma',
    description: 'JPG, PNG o WebP de hasta 5 MB; se guarda en PNG. Solo afecta a los certificados que se emitan desde ahora.',
  })
  @ApiConsumes('multipart/form-data')
  @ApiBody({ schema: { type: 'object', properties: { imagen: { type: 'string', format: 'binary' } } } })
  @Put(':id/firma')
  @UseInterceptors(FileInterceptor('imagen', { limits: { fileSize: IMAGEN_EMPRESA_TAMANO_MAXIMO_BYTES, files: 1 } }))
  cambiarFirma(
    @Param('id', ParseUUIDPipe) id: string,
    @UploadedFile() archivo: Express.Multer.File | undefined,
    @UsuarioActual('id') actorId: string,
  ): Promise<EmpresaResponseDto> {
    return this.empresasService.cambiarImagen(id, 'firmaArchivoId', archivo, actorId);
  }

  @ApiOperation({ summary: 'Quitar la firma' })
  @Delete(':id/firma')
  quitarFirma(@Param('id', ParseUUIDPipe) id: string, @UsuarioActual('id') actorId: string): Promise<EmpresaResponseDto> {
    return this.empresasService.quitarImagen(id, 'firmaArchivoId', actorId);
  }

  @ApiOperation({ summary: 'Activar una empresa' })
  @Post(':id/activar')
  @HttpCode(200)
  activar(@Param('id', ParseUUIDPipe) id: string, @UsuarioActual('id') actorId: string): Promise<EmpresaResponseDto> {
    return this.empresasService.cambiarEstado(id, true, actorId);
  }

  @ApiOperation({
    summary: 'Desactivar una empresa',
    description: 'Sus empleados no pueden entrar y sus sucursales salen del alcance de los administradores; los datos se conservan.',
  })
  @Post(':id/desactivar')
  @HttpCode(200)
  desactivar(@Param('id', ParseUUIDPipe) id: string, @UsuarioActual('id') actorId: string): Promise<EmpresaResponseDto> {
    return this.empresasService.cambiarEstado(id, false, actorId);
  }
}
