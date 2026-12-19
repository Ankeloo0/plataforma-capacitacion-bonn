import { Injectable, NotFoundException } from '@nestjs/common';
import { PaginatedResponseDto } from '../../common/dto/paginated-response.dto.js';
import type { UsuarioSesion } from '../../common/interfaces/usuario-sesion.interface.js';
import { AprendizajeService } from '../aprendizaje/aprendizaje.service.js';
import type { ResumenEmpleadoDto } from '../aprendizaje/dto/resumen-empleado.dto.js';
import type { QueryEmpleadosDto } from './dto/empleado.dto.js';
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
    private readonly aprendizajeService: AprendizajeService,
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

  private async buscarEnAlcance(id: string, actor: UsuarioSesion): Promise<Empleado> {
    const empleado = await this.empleadosRepository.buscarEnAlcance(id, actor.alcance);
    if (!empleado) throw new NotFoundException(EMPLEADO_NO_ENCONTRADO);
    return empleado;
  }
}
