import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { ROLES, ROLES_CON_PERMISOS } from '../../common/constants/roles.js';
import { PermisoNoRequerido } from '../../common/decorators/requiere-permiso.decorator.js';
import { Roles } from '../../common/decorators/roles.decorator.js';
import { UsuarioActual } from '../../common/decorators/usuario-actual.decorator.js';
import type { Alcance } from '../../common/interfaces/usuario-sesion.interface.js';
import { type ElementoSab, SabRepository, type SucursalConEmpresa } from '../sab/sab.repository.js';

//para los selectores: estos datos se administran en SAB y aqui solo se leen. Las listas completas incluyen lo inactivo
@ApiTags('Catálogos de SAB')
@Roles(ROLES.SUPERUSUARIO, ...ROLES_CON_PERMISOS)
@PermisoNoRequerido()
@Controller()
export class CatalogoController {
  constructor(private readonly sab: SabRepository) {}

  @ApiOperation({
    summary: 'Sucursales que puedo operar',
    description: 'El superusuario recibe todas las activas; un administrador, las que tiene en SAB. Cada una con su empresa y su marca.',
  })
  @Get('sucursales')
  async listarSucursales(@UsuarioActual('alcance') alcance: Alcance): Promise<SucursalConEmpresa[]> {
    if (!alcance.sinLimite) return this.sab.buscarSucursales(alcance.sucursalIds);
    const activas = (await this.sab.listarSucursales()).filter((s) => s.activo);
    return this.sab.buscarSucursales(activas.map((s) => s.id));
  }

  @ApiOperation({ summary: 'Áreas', description: 'Los departamentos de SAB.' })
  @Get('areas')
  listarAreas(): Promise<ElementoSab[]> {
    return this.sab.listarDepartamentos();
  }

  @ApiOperation({ summary: 'Puestos' })
  @Get('puestos')
  listarPuestos(): Promise<ElementoSab[]> {
    return this.sab.listarPuestos();
  }
}
