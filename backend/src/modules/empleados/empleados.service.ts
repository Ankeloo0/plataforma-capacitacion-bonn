import { Injectable, NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { ROLES } from '../../common/constants/roles.js';
import { PaginatedResponseDto } from '../../common/dto/paginated-response.dto.js';
import type { UsuarioSesion } from '../../common/interfaces/usuario-sesion.interface.js';
import { AprendizajeService } from '../aprendizaje/aprendizaje.service.js';
import type { ResumenEmpleadoDto } from '../aprendizaje/dto/resumen-empleado.dto.js';
import { AsignacionesService } from '../asignaciones/asignaciones.service.js';
import { CatalogoService } from '../catalogo/catalogo.service.js';
import { AlcanceService } from '../usuarios/alcance.service.js';
import type { Usuario } from '../usuarios/entities/usuario.entity.js';
import { UsuariosService } from '../usuarios/usuarios.service.js';
import type { ActualizarEmpleadoDto, CrearEmpleadoDto, QueryEmpleadosDto } from './dto/empleado.dto.js';
import { EmpleadoResponseDto } from './dto/empleado-response.dto.js';
import { EmpleadosRepository } from './empleados.repository.js';
import type { Empleado } from './entities/empleado.entity.js';

const EMPLEADO_NO_ENCONTRADO = { message: 'El empleado no existe.', code: 'EMPLEADO_NO_ENCONTRADO' };

//el superusuario opera en todas las sucursales, el administrador solo en las de su alcance.
//Un empleado fuera del alcance da 404, como si no existiera
@Injectable()
export class EmpleadosService {
  constructor(
    private readonly empleadosRepository: EmpleadosRepository,
    private readonly usuariosService: UsuariosService,
    private readonly alcanceService: AlcanceService,
    private readonly catalogoService: CatalogoService,
    private readonly asignacionesService: AsignacionesService,
    private readonly aprendizajeService: AprendizajeService,
    @InjectDataSource() private readonly dataSource: DataSource,
  ) {}

  //su avance en la ficha (sustituye al filtro por empleado del dashboard); fuera del alcance, 404
  async resumen(id: string, actor: UsuarioSesion): Promise<ResumenEmpleadoDto> {
    const empleado = await this.buscarEnAlcance(id, actor);
    return this.aprendizajeService.resumenDe(empleado.id);
  }

  async listar(filtros: QueryEmpleadosDto, actor: UsuarioSesion): Promise<PaginatedResponseDto<EmpleadoResponseDto>> {
    if (!actor.alcance.sinLimite && actor.alcance.sucursalIds.length === 0) {
      return PaginatedResponseDto.crear([], 0, filtros);
    }
    const { empleados, total } = await this.empleadosRepository.listar(filtros, actor.alcance);
    return PaginatedResponseDto.crear(empleados.map((e) => EmpleadoResponseDto.desde(e)), total, filtros);
  }

  async obtener(id: string, actor: UsuarioSesion): Promise<EmpleadoResponseDto> {
    const empleado = await this.empleadosRepository.buscarDetalle(id, actor.alcance);
    if (!empleado) throw new NotFoundException(EMPLEADO_NO_ENCONTRADO);
    return EmpleadoResponseDto.desde(empleado);
  }

  //la cuenta y los datos laborales se guardan juntos o no se guarda nada.
  //si el numero ya existe en la empresa, el UNIQUE de la base responde 409.
  //recibe en ese momento los cursos de su sucursal y su puesto, con su plazo completo.
  async crear(datos: CrearEmpleadoDto, actor: UsuarioSesion): Promise<EmpleadoResponseDto> {
    const sucursal = await this.alcanceService.exigirSucursal(actor.alcance, datos.sucursalId);
    await this.catalogoService.exigirPuestoActivo(datos.puestoId);

    const empleadoId = await this.dataSource.transaction(async (manager) => {
      const usuario = await this.usuariosService.crear(
        {
          rol: ROLES.EMPLEADO,
          sucursalId: sucursal.id,
          empresaId: sucursal.empresaId,
          numeroEmpleado: datos.numeroEmpleado,
          nombres: datos.nombres,
          apellidoPaterno: datos.apellidoPaterno,
          apellidoMaterno: datos.apellidoMaterno,
          passwordTemporal: datos.passwordTemporal,
        },
        actor.id,
        manager,
      );
      const empleado = await this.empleadosRepository.crear(
        {
          usuarioId: usuario.id,
          puestoId: datos.puestoId,
          fechaIngreso: datos.fechaIngreso,
          creadoPor: actor.id,
        },
        manager,
      );
      await this.asignacionesService.sincronizar({ empleadoId: empleado.id }, manager);
      return empleado.id;
    });
    return this.obtener(empleadoId, actor);
  }

  //datos, puesto y sucursal
  async actualizar(id: string, datos: ActualizarEmpleadoDto, actor: UsuarioSesion): Promise<EmpleadoResponseDto> {
    const empleado = await this.buscarEnAlcance(id, actor);
    const usuario = await this.usuariosService.obtenerGestionable(empleado.usuarioId, actor);
    //otra sucursal u otro puesto cambian sus cursos
    let cambiaSusCursos = await this.trasladar(usuario, datos.sucursalId, actor);

    if (datos.puestoId !== undefined && datos.puestoId !== empleado.puestoId) {
      await this.catalogoService.exigirPuestoActivo(datos.puestoId);
      empleado.puestoId = datos.puestoId;
      cambiaSusCursos = true;
    }
    if (datos.numeroEmpleado !== undefined) usuario.numeroEmpleado = datos.numeroEmpleado;
    if (datos.fechaIngreso !== undefined) empleado.fechaIngreso = datos.fechaIngreso;
    if (datos.nombres !== undefined) usuario.nombres = datos.nombres;
    if (datos.apellidoPaterno !== undefined) usuario.apellidoPaterno = datos.apellidoPaterno;
    if (datos.apellidoMaterno !== undefined) usuario.apellidoMaterno = datos.apellidoMaterno;

    //la ficha muestra la auditoria de empleados, se marca aunque solo cambien datos de la cuenta
    usuario.actualizadoPor = actor.id;
    empleado.actualizadoPor = actor.id;
    await this.dataSource.transaction(async (manager) => {
      await this.usuariosService.guardar(usuario, manager);
      await this.empleadosRepository.guardar(empleado, manager);
      if (cambiaSusCursos) await this.asignacionesService.sincronizar({ empleadoId: id }, manager);
    });
    return this.obtener(id, actor);
  }

  async cambiarFoto(id: string, archivo: Express.Multer.File | undefined, actor: UsuarioSesion): Promise<EmpleadoResponseDto> {
    const empleado = await this.buscarEnAlcance(id, actor);
    const usuario = await this.usuariosService.obtenerGestionable(empleado.usuarioId, actor);
    await this.usuariosService.cambiarFoto(usuario, archivo, actor.id);
    return this.obtener(id, actor);
  }

  async quitarFoto(id: string, actor: UsuarioSesion): Promise<EmpleadoResponseDto> {
    const empleado = await this.buscarEnAlcance(id, actor);
    const usuario = await this.usuariosService.obtenerGestionable(empleado.usuarioId, actor);
    await this.usuariosService.quitarFoto(usuario, actor.id);
    return this.obtener(id, actor);
  }

  //el traslado es solo dentro de la misma empresa y a una sucursal del alcance,
  //asi la empresa del usuario sigue siendo la de su sucursal
  private async trasladar(usuario: Usuario, sucursalId: string | undefined, actor: UsuarioSesion): Promise<boolean> {
    if (sucursalId === undefined || sucursalId === usuario.sucursalId) return false;
    const nueva = await this.alcanceService.exigirSucursal(actor.alcance, sucursalId);
    if (nueva.empresaId !== usuario.empresaId) {
      throw new UnprocessableEntityException({
        message: 'Solo se puede cambiar a una sucursal de la misma empresa. Entre empresas se da de baja y de alta.',
        code: 'TRASLADO_OTRA_EMPRESA',
      });
    }
    usuario.sucursalId = nueva.id;
    return true;
  }

  private async buscarEnAlcance(id: string, actor: UsuarioSesion): Promise<Empleado> {
    const empleado = await this.empleadosRepository.buscarEnAlcance(id, actor.alcance);
    if (!empleado) throw new NotFoundException(EMPLEADO_NO_ENCONTRADO);
    return empleado;
  }
}
