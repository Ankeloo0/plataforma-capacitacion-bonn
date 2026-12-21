import { Body, Controller, Delete, Get, Param, ParseIntPipe, Patch, Put, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBody, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ROLES } from '../../common/constants/roles.js';
import { Roles } from '../../common/decorators/roles.decorator.js';
import { UsuarioActual } from '../../common/decorators/usuario-actual.decorator.js';
import { IMAGEN_EMPRESA_TAMANO_MAXIMO_BYTES } from '../archivos/archivos.service.js';
import { ConfigurarEmpresaDto } from './dto/empresa.dto.js';
import { EmpresaResponseDto } from './dto/empresa-response.dto.js';
import { EmpresasService } from './empresas.service.js';

@ApiTags('Empresas')
@Roles(ROLES.SUPERUSUARIO)
@Controller('empresas')
export class EmpresasController {
  constructor(private readonly empresasService: EmpresasService) {}

  @ApiOperation({ summary: 'Listar empresas', description: 'Las de SAB, sin paginar, con su configuración de certificados e indicadores.' })
  @Get()
  listar(): Promise<EmpresaResponseDto[]> {
    return this.empresasService.listar();
  }

  @ApiOperation({ summary: 'Ver una empresa', description: 'Datos, indicadores y quién la configuró por última vez.' })
  @Get(':id')
  obtener(@Param('id', ParseIntPipe) id: number): Promise<EmpresaResponseDto> {
    return this.empresasService.obtener(id);
  }

  @ApiOperation({
    summary: 'Configurar los certificados de una empresa',
    description: 'Prefijo del folio, único en la plataforma, y firmante. Los certificados ya emitidos no cambian. Sin prefijo, los folios usan E y el ID de SAB.',
  })
  @Patch(':id')
  configurar(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ConfigurarEmpresaDto,
    @UsuarioActual('id') actorId: string,
  ): Promise<EmpresaResponseDto> {
    return this.empresasService.configurar(id, dto, actorId);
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
    @Param('id', ParseIntPipe) id: number,
    @UploadedFile() archivo: Express.Multer.File | undefined,
    @UsuarioActual('id') actorId: string,
  ): Promise<EmpresaResponseDto> {
    return this.empresasService.cambiarImagen(id, 'logoArchivoId', archivo, actorId);
  }

  @ApiOperation({ summary: 'Quitar el logotipo', description: 'Los certificados nuevos llevan el nombre de la empresa en su lugar.' })
  @Delete(':id/logo')
  quitarLogo(@Param('id', ParseIntPipe) id: number, @UsuarioActual('id') actorId: string): Promise<EmpresaResponseDto> {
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
    @Param('id', ParseIntPipe) id: number,
    @UploadedFile() archivo: Express.Multer.File | undefined,
    @UsuarioActual('id') actorId: string,
  ): Promise<EmpresaResponseDto> {
    return this.empresasService.cambiarImagen(id, 'firmaArchivoId', archivo, actorId);
  }

  @ApiOperation({ summary: 'Quitar la firma' })
  @Delete(':id/firma')
  quitarFirma(@Param('id', ParseIntPipe) id: number, @UsuarioActual('id') actorId: string): Promise<EmpresaResponseDto> {
    return this.empresasService.quitarImagen(id, 'firmaArchivoId', actorId);
  }
}
