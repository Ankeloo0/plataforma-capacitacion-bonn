import { Controller, Get, Param, ParseUUIDPipe, Query, Res } from '@nestjs/common';
import { ApiOperation, ApiProduces, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { PERMISOS } from '../../common/constants/permisos.js';
import { ROLES, ROLES_CON_PERMISOS, TODOS_LOS_ROLES } from '../../common/constants/roles.js';
import { PermisoNoRequerido, RequierePermiso } from '../../common/decorators/requiere-permiso.decorator.js';
import { Roles } from '../../common/decorators/roles.decorator.js';
import { UsuarioActual } from '../../common/decorators/usuario-actual.decorator.js';
import type { PaginatedResponseDto } from '../../common/dto/paginated-response.dto.js';
import type { UsuarioSesion } from '../../common/interfaces/usuario-sesion.interface.js';
import { CertificadosService } from './certificados.service.js';
import { type CertificadoResponseDto, QueryCertificadosDto } from './dto/certificado.dto.js';

@ApiTags('Certificados')
@Controller()
export class CertificadosController {
  constructor(private readonly certificadosService: CertificadosService) {}

  //todos toman cursos menos el superusuario
  @ApiOperation({ summary: 'Mis certificados', description: 'Los propios, también de cursos que ya no recibe.' })
  @Roles(...ROLES_CON_PERMISOS, ROLES.EMPLEADO)
  @PermisoNoRequerido()
  @Get('mis-certificados')
  misCertificados(@UsuarioActual() actor: UsuarioSesion): Promise<CertificadoResponseDto[]> {
    return this.certificadosService.misCertificados(actor);
  }

  @ApiOperation({
    summary: 'Buscar certificados',
    description: 'Por folio, empleado o curso, o los de un solo empleado para su ficha. El administrador solo ve los de empleados de sus sucursales; el superusuario, todos.',
  })
  @Roles(ROLES.SUPERUSUARIO, ...ROLES_CON_PERMISOS)
  @RequierePermiso(PERMISOS.CERTIFICADOS_VER)
  @Get('certificados')
  listar(@Query() query: QueryCertificadosDto, @UsuarioActual() actor: UsuarioSesion): Promise<PaginatedResponseDto<CertificadoResponseDto>> {
    return this.certificadosService.listar(query, actor);
  }

  @ApiOperation({
    summary: 'Descargar un certificado en PDF',
    description: 'Se genera al pedirlo y no se guarda. Cada quien, el suyo; con "Ver certificados", también los de sus sucursales. Si no, 404.',
  })
  @ApiProduces('application/pdf')
  @Roles(...TODOS_LOS_ROLES)
  @PermisoNoRequerido()
  @Get('certificados/:id/pdf')
  async pdf(@Param('id', ParseUUIDPipe) id: string, @UsuarioActual() actor: UsuarioSesion, @Res() res: Response): Promise<void> {
    const { folio, contenido } = await this.certificadosService.pdf(id, actor);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('Content-Disposition', `attachment; filename="certificado-${folio}.pdf"`);
    res.send(contenido);
  }
}
