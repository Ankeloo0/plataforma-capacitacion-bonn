import { Injectable } from '@nestjs/common';
import { PERMISOS, type Permiso } from '../../common/constants/permisos.js';
import { ROLES } from '../../common/constants/roles.js';
import type { UsuarioSesion } from '../../common/interfaces/usuario-sesion.interface.js';
import type { Curso } from './entities/curso.entity.js';

// Los destinos de un curso vistos desde las sucursales de quien consulta
export interface DestinosDelCurso {
  total: number;
  //destinos SUCURSAL o EMPLEADO de sus sucursales
  enAlcance: number;
  //algun destino, de cualquier tipo, llega a alguna de sus sucursales
  llegaAAlcance: boolean;
}

export type CursoConDestinos = Pick<Curso, 'creadoPor'> & { destinos: DestinosDelCurso };

// Para el superusuario no hace falta consultar los destinos
export const SIN_DESTINOS: DestinosDelCurso = { total: 0, enAlcance: 0, llegaAAlcance: false };

// Quien ve y quien edita un curso. Un curso no tiene dueno: su creador siempre lo edita, y otro
// administrador solo si todos los destinos son de sus sucursales.
@Injectable()
export class CursosAccesoService {
  // El creador, o cualquier destino que llegue a sus sucursales
  puedeVer(curso: CursoConDestinos, actor: UsuarioSesion): boolean {
    return actor.rol === ROLES.SUPERUSUARIO || curso.creadoPor === actor.id || curso.destinos.llegaAAlcance;
  }

  puedeEditar(curso: CursoConDestinos, actor: UsuarioSesion): boolean {
    return this.leToca(curso, actor, PERMISOS.CURSOS_GESTIONAR);
  }

  //publicar y reactivar: el administrador ademas necesita que el curso llegue a sus sucursales
  puedePublicar(curso: CursoConDestinos, actor: UsuarioSesion): boolean {
    if (actor.rol === ROLES.SUPERUSUARIO) return true;
    return this.leToca(curso, actor, PERMISOS.CURSOS_PUBLICAR) && curso.destinos.llegaAAlcance;
  }

  //archivar y eliminar: con un destino fuera de sus sucursales, solo el superusuario, aunque sea el creador
  puedeArchivar(curso: CursoConDestinos, actor: UsuarioSesion): boolean {
    return this.leToca(curso, actor, PERMISOS.CURSOS_PUBLICAR) && this.todoEnAlcance(curso, actor);
  }

  puedeEliminar(curso: CursoConDestinos, actor: UsuarioSesion): boolean {
    return this.leToca(curso, actor, PERMISOS.CURSOS_GESTIONAR) && this.todoEnAlcance(curso, actor);
  }

  // El curso le toca y tiene el permiso, sin mirar las demas condiciones de publicar o archivar
  leToca(curso: CursoConDestinos, actor: UsuarioSesion, permiso: Permiso): boolean {
    if (actor.rol === ROLES.SUPERUSUARIO) return true;
    if (!actor.permisos.includes(permiso)) return false;
    const { total, enAlcance } = curso.destinos;
    return curso.creadoPor === actor.id || (total > 0 && enAlcance === total);
  }

  private todoEnAlcance(curso: CursoConDestinos, actor: UsuarioSesion): boolean {
    return actor.rol === ROLES.SUPERUSUARIO || curso.destinos.enAlcance === curso.destinos.total;
  }
}
