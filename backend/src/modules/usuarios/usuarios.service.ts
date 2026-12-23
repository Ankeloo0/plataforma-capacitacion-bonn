import { Injectable, NotFoundException } from '@nestjs/common';
import { ROLES } from '../../common/constants/roles.js';
import type { UsuarioSesion } from '../../common/interfaces/usuario-sesion.interface.js';
import { ArchivosService } from '../archivos/archivos.service.js';
import { SabRepository, type PersonaSab } from '../sab/sab.repository.js';
import { alcanceIncluye, AlcanceService } from './alcance.service.js';
import { PerfilResponseDto } from './dto/perfil-response.dto.js';
import type { Usuario } from './entities/usuario.entity.js';
import { UsuariosRepository } from './usuarios.repository.js';

//la fila de la plataforma con los datos de la persona en SAB
export interface Cuenta {
  usuario: Usuario;
  persona: PersonaSab;
}

const USUARIO_NO_ENCONTRADO = { message: 'El usuario no existe.', code: 'USUARIO_NO_ENCONTRADO' };
const EMPLEADO_NO_ENCONTRADO = { message: 'El empleado no existe.', code: 'EMPLEADO_NO_ENCONTRADO' };

@Injectable()
export class UsuariosService {
  constructor(
    private readonly usuariosRepository: UsuariosRepository,
    private readonly sab: SabRepository,
    private readonly alcanceService: AlcanceService,
    private readonly archivosService: ArchivosService,
  ) {}

  asegurar(sabUsuarioId: number): Promise<Usuario> {
    return this.usuariosRepository.asegurar(sabUsuarioId);
  }

  //solo quienes ya tienen fila
  buscarPorSabIds(sabUsuarioIds: number[]): Promise<Usuario[]> {
    return this.usuariosRepository.buscarPorSabIds(sabUsuarioIds);
  }

  buscarSuperusuario(): Promise<Usuario | null> {
    return this.usuariosRepository.buscarSuperusuario();
  }

  //para abrir a una persona por su id de SAB; sin datos en SAB no se crea su fila
  async asegurarCuenta(sabUsuarioId: number): Promise<Cuenta> {
    const persona = await this.sab.buscarPersonaPorId(sabUsuarioId);
    if (!persona) throw new NotFoundException(EMPLEADO_NO_ENCONTRADO);
    return { usuario: await this.usuariosRepository.asegurar(sabUsuarioId), persona };
  }

  //null si la persona ya no esta en SAB
  async buscarCuenta(id: string): Promise<Cuenta | null> {
    const usuario = await this.usuariosRepository.buscarPorId(id);
    const persona = usuario && (await this.sab.buscarPersonaPorId(usuario.sabUsuarioId));
    return persona ? { usuario, persona } : null;
  }

  registrarIntentoFallido(id: string, maxIntentos: number, minutosBloqueo: number): Promise<void> {
    return this.usuariosRepository.registrarIntentoFallido(id, maxIntentos, minutosBloqueo);
  }

  registrarAccesoExitoso(id: string): Promise<void> {
    return this.usuariosRepository.registrarAccesoExitoso(id);
  }

  async obtenerPerfil(id: string): Promise<PerfilResponseDto> {
    const cuenta = await this.buscarCuenta(id);
    if (!cuenta) throw new NotFoundException(USUARIO_NO_ENCONTRADO);
    const acceso = await this.alcanceService.cargar(cuenta.usuario);
    const sucursales = await this.sab.buscarSucursales(acceso.alcance.sucursalIds);
    return PerfilResponseDto.desde(cuenta, acceso, sucursales);
  }

  //fuera de sus sucursales da 404, para no revelar que la persona existe
  async personaEnAlcance(sabUsuarioId: number, actor: UsuarioSesion): Promise<PersonaSab> {
    const persona = await this.sab.buscarPersonaPorId(sabUsuarioId);
    if (!persona || !alcanceIncluye(actor.alcance, persona.idSucursal)) throw new NotFoundException(EMPLEADO_NO_ENCONTRADO);
    return persona;
  }

  //un administrador solo desbloquea a empleados de sus sucursales. Cualquier otro caso da 404
  async desbloquear(sabUsuarioId: number, actor: UsuarioSesion): Promise<void> {
    await this.personaEnAlcance(sabUsuarioId, actor);

    //sin fila no hay nada que desbloquear
    const usuario = await this.usuariosRepository.buscarPorSabId(sabUsuarioId);
    if (!usuario) return;
    if (actor.rol !== ROLES.SUPERUSUARIO && (await this.alcanceService.cargar(usuario)).rol !== ROLES.EMPLEADO) {
      throw new NotFoundException(EMPLEADO_NO_ENCONTRADO);
    }
    usuario.intentosFallidos = 0;
    usuario.bloqueadoHasta = null;
    usuario.actualizadoPor = actor.id;
    await this.usuariosRepository.guardar(usuario);
  }

  //las contraseñas cambian en SAB sin que la plataforma se entere: esto deja sin valor las sesiones que ya tenia
  async cerrarSesiones(sabUsuarioId: number, actor: UsuarioSesion): Promise<void> {
    await this.personaEnAlcance(sabUsuarioId, actor);
    await this.usuariosRepository.cerrarSesiones(sabUsuarioId, actor.id);
  }

  async cambiarFoto(usuario: Usuario, archivo: Express.Multer.File | undefined, actorId: string): Promise<Usuario> {
    const nueva = await this.archivosService.guardarFoto(archivo, actorId);
    const anterior = usuario.fotoArchivoId;

    usuario.fotoArchivoId = nueva.id;
    usuario.actualizadoPor = actorId;
    try {
      await this.usuariosRepository.guardar(usuario);
    } catch (error) {
      await this.archivosService.eliminar(nueva.id);
      throw error;
    }

    if (anterior) await this.archivosService.eliminar(anterior);
    return usuario;
  }

  async quitarFoto(usuario: Usuario, actorId: string): Promise<Usuario> {
    const anterior = usuario.fotoArchivoId;
    if (!anterior) return usuario;

    usuario.fotoArchivoId = null;
    usuario.actualizadoPor = actorId;
    await this.usuariosRepository.guardar(usuario);
    await this.archivosService.eliminar(anterior);
    return usuario;
  }

  async obtenerPropio(id: string): Promise<Usuario> {
    const usuario = await this.usuariosRepository.buscarPorId(id);
    if (!usuario) throw new NotFoundException(USUARIO_NO_ENCONTRADO);
    return usuario;
  }
}
