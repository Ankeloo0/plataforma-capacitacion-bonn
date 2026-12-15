import { Injectable, UnprocessableEntityException } from '@nestjs/common';
import { PERMISOS_INSTRUCTOR } from '../../common/constants/permisos.js';
import { ROLES } from '../../common/constants/roles.js';
import { PaginatedResponseDto } from '../../common/dto/paginated-response.dto.js';
import type { UsuarioSesion } from '../../common/interfaces/usuario-sesion.interface.js';
import { EmpresasService } from '../empresas/empresas.service.js';
import { AlcanceService } from '../usuarios/alcance.service.js';
import { UsuarioResponseDto } from '../usuarios/dto/usuario-response.dto.js';
import { UsuariosService } from '../usuarios/usuarios.service.js';
import type {
  AccesoAdministradorDto,
  ActualizarAdministradorDto,
  CrearAdministradorDto,
  QueryAdministradoresDto,
} from './dto/administrador.dto.js';
import { AdministradorDetalleDto, AdministradorResumenDto } from './dto/administrador-response.dto.js';

//solo el superusuario crea administradores e instructores y decide sus permisos y sucursales
@Injectable()
export class AdministradoresService {
  constructor(
    private readonly usuariosService: UsuariosService,
    private readonly alcanceService: AlcanceService,
    private readonly empresasService: EmpresasService,
  ) {}

  async listar(filtros: QueryAdministradoresDto): Promise<PaginatedResponseDto<AdministradorResumenDto>> {
    const { administradores, total } = await this.usuariosService.listarAdministradores({
      rol: filtros.rol,
      search: filtros.search,
      activo: filtros.activo,
      offset: filtros.offset,
      limit: filtros.limit,
    });
    return PaginatedResponseDto.crear(administradores.map((a) => AdministradorResumenDto.resumen(a)), total, filtros);
  }

  //nace sin sucursales; el administrador tambien sin permisos y el instructor con todos los suyos
  async crear(datos: CrearAdministradorDto, actorId: string): Promise<UsuarioResponseDto> {
    await this.empresasService.exigirActiva(datos.empresaId);
    const administrador = await this.usuariosService.crear(
      {
        rol: datos.rol,
        nombres: datos.nombres,
        apellidoPaterno: datos.apellidoPaterno,
        apellidoMaterno: datos.apellidoMaterno,
        empresaId: datos.empresaId,
        numeroEmpleado: datos.numeroEmpleado,
        passwordTemporal: datos.passwordTemporal,
      },
      actorId,
    );
    if (datos.rol === ROLES.INSTRUCTOR) {
      await this.alcanceService.reemplazarAcceso(administrador.id, PERMISOS_INSTRUCTOR, [], actorId);
    }
    return UsuarioResponseDto.desde(administrador);
  }

  async obtener(id: string): Promise<AdministradorDetalleDto> {
    const administrador = await this.usuariosService.obtenerAdministrador(id);
    const [permisos, sucursales, empresa] = await Promise.all([
      this.alcanceService.permisosDe(id),
      this.alcanceService.sucursalesDe(id),
      administrador.empresaId ? this.empresasService.buscar(administrador.empresaId) : null,
    ]);
    const referencia = empresa ? { id: empresa.id, nombre: empresa.nombre } : null;
    return AdministradorDetalleDto.detalle(administrador, referencia, permisos, sucursales);
  }

  async actualizar(id: string, datos: ActualizarAdministradorDto, actor: UsuarioSesion): Promise<UsuarioResponseDto> {
    const administrador = await this.usuariosService.obtenerAdministrador(id);
    if (datos.empresaId !== undefined && datos.empresaId !== administrador.empresaId) {
      await this.empresasService.exigirActiva(datos.empresaId);
    }
    return UsuarioResponseDto.desde(await this.usuariosService.actualizarCuenta(id, datos, actor));
  }

  async cambiarFoto(id: string, archivo: Express.Multer.File | undefined, actor: UsuarioSesion): Promise<UsuarioResponseDto> {
    const administrador = await this.usuariosService.obtenerAdministrador(id);
    return UsuarioResponseDto.desde(await this.usuariosService.cambiarFoto(administrador, archivo, actor.id));
  }

  async quitarFoto(id: string, actor: UsuarioSesion): Promise<UsuarioResponseDto> {
    const administrador = await this.usuariosService.obtenerAdministrador(id);
    return UsuarioResponseDto.desde(await this.usuariosService.quitarFoto(administrador, actor.id));
  }

  //tiene efecto en la siguiente peticion del administrador, sin cerrar su sesion
  async reemplazarAcceso(id: string, datos: AccesoAdministradorDto, actorId: string): Promise<AdministradorDetalleDto> {
    const { rol } = await this.usuariosService.obtenerAdministrador(id);
    if (rol === ROLES.INSTRUCTOR && datos.permisos.some((p) => !PERMISOS_INSTRUCTOR.includes(p))) {
      throw new UnprocessableEntityException({
        message: 'Un instructor no puede tener uno de los permisos elegidos.',
        code: 'PERMISO_NO_DISPONIBLE',
      });
    }
    await this.alcanceService.reemplazarAcceso(id, datos.permisos, datos.sucursalIds, actorId);
    return this.obtener(id);
  }
}
