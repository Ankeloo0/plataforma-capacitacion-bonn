import { Injectable } from '@nestjs/common';
import { ROLES, type Rol } from '../../common/constants/roles.js';
import { PaginatedResponseDto } from '../../common/dto/paginated-response.dto.js';
import type { UsuarioSesion } from '../../common/interfaces/usuario-sesion.interface.js';
import { AprendizajeService } from '../aprendizaje/aprendizaje.service.js';
import type { ResumenEmpleadoDto } from '../aprendizaje/dto/resumen-empleado.dto.js';
import { type FiltroPersonas, type PersonaSab, SabRepository } from '../sab/sab.repository.js';
import { UsuariosService } from '../usuarios/usuarios.service.js';
import type { QueryEmpleadosDto } from './dto/empleado.dto.js';
import { EmpleadoResponseDto } from './dto/empleado-response.dto.js';

//el superusuario consulta todas las sucursales, los demas solo las de su alcance.
//Un empleado fuera del alcance da 404, como si no existiera
@Injectable()
export class EmpleadosService {
  constructor(
    private readonly sab: SabRepository,
    private readonly usuariosService: UsuariosService,
    private readonly aprendizajeService: AprendizajeService,
  ) {}

  //su avance en la ficha (sustituye al filtro por empleado del dashboard)
  async resumen(sabUsuarioId: number, actor: UsuarioSesion): Promise<ResumenEmpleadoDto> {
    const persona = await this.usuariosService.personaEnAlcance(sabUsuarioId, actor);
    const { id } = await this.usuariosService.asegurar(sabUsuarioId);
    return this.aprendizajeService.resumenDe(id, persona);
  }

  async listar(query: QueryEmpleadosDto, actor: UsuarioSesion): Promise<PaginatedResponseDto<EmpleadoResponseDto>> {
    const { search, empresaId, marcaId, sucursalId, areaId, puestoId, activo, offset, limit } = query;
    const roles = await this.roles();
    const { personas, total } = await this.sab.listarPersonas(
      { search, empresaId, marcaId, sucursalId, areaId, puestoId, activo, ...filtroDeRol(query.rol, roles) },
      actor.alcance,
      { offset, limit },
    );
    return PaginatedResponseDto.crear(await this.conCuenta(personas, roles), total, query);
  }

  async obtener(sabUsuarioId: number, actor: UsuarioSesion): Promise<EmpleadoResponseDto> {
    const persona = await this.usuariosService.personaEnAlcance(sabUsuarioId, actor);
    return (await this.conCuenta([persona], await this.roles()))[0];
  }

  private async conCuenta(personas: PersonaSab[], roles: Map<number, Rol>): Promise<EmpleadoResponseDto[]> {
    const usuarios = await this.usuariosService.buscarPorSabIds(personas.map((p) => p.idUsuario));
    const porSabId = new Map(usuarios.map((u) => [u.sabUsuarioId, u]));
    return personas.map((p) => EmpleadoResponseDto.desde(p, porSabId.get(p.idUsuario), roles.get(p.idUsuario) ?? ROLES.EMPLEADO));
  }

  //quien no aparece es empleado. Con los dos roles manda el de administrador, y el superusuario sobre todos
  private async roles(): Promise<Map<number, Rol>> {
    const [conRol, superusuario] = await Promise.all([this.sab.listarRoles(), this.usuariosService.buscarSuperusuario()]);
    const roles = new Map<number, Rol>();
    for (const { idUsuario, rol } of conRol) {
      if (rol === ROLES.ADMIN || !roles.has(idUsuario)) roles.set(idUsuario, rol);
    }
    if (superusuario) roles.set(superusuario.sabUsuarioId, ROLES.SUPERUSUARIO);
    return roles;
  }
}

function filtroDeRol(rol: Rol | undefined, roles: Map<number, Rol>): Pick<FiltroPersonas, 'ids' | 'sinIds'> {
  if (!rol) return {};
  if (rol === ROLES.EMPLEADO) return { sinIds: [...roles.keys()] };
  return { ids: [...roles].filter(([, suyo]) => suyo === rol).map(([id]) => id) };
}
