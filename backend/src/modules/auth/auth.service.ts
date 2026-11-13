import {
  HttpException,
  HttpStatus,
  Injectable,
  NotFoundException,
  UnauthorizedException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import bcrypt from 'bcrypt';
import { PERMISOS } from '../../common/constants/permisos.js';
import { ROLES } from '../../common/constants/roles.js';
import type { UsuarioSesion } from '../../common/interfaces/usuario-sesion.interface.js';
import { AlcanceService, alcanceIncluye } from '../usuarios/alcance.service.js';
import type { Usuario } from '../usuarios/entities/usuario.entity.js';
import type { UsuarioConSucursal } from '../usuarios/usuarios.repository.js';
import { UsuariosService } from '../usuarios/usuarios.service.js';
import { AccesosComoEmpleadoRepository } from './accesos-como-empleado.repository.js';
import type { JwtPayload } from './jwt-payload.interface.js';

export interface SesionIniciada {
  token: string;
  expiraEn: Date;
  usuarioId: string;
}

//se compara contra este hash cuando el usuario no existe, para que la respuesta tarde lo mismo
//y no se pueda saber por el tiempo si un usuario existe
const HASH_FALSO = '$2b$12$/dDz6F.6KtPc1VXpDr/TJe/22ckPwRoOERXYQQeRTKDGR2forC.f2';

//el mensaje no dice que dato fallo
const CREDENCIALES_INVALIDAS = {
  message: 'Empresa, número de empleado o contraseña incorrectos.',
  code: 'CREDENCIALES_INVALIDAS',
};

@Injectable()
export class AuthService {
  private readonly maxIntentos: number;
  private readonly minutosBloqueo: number;

  constructor(
    private readonly usuariosService: UsuariosService,
    private readonly alcanceService: AlcanceService,
    private readonly accesosRepository: AccesosComoEmpleadoRepository,
    private readonly jwtService: JwtService,
    config: ConfigService,
  ) {
    this.maxIntentos = config.get<number>('auth.loginMaxIntentos') ?? 5;
    this.minutosBloqueo = config.get<number>('auth.loginBloqueoMinutos') ?? 15;
  }

  //los tres roles, el numero de empleado solo es unico dentro de su empresa
  async login(empresaId: string, numeroEmpleado: string, password: string): Promise<SesionIniciada> {
    return this.verificar(await this.usuariosService.buscarParaLogin(empresaId, numeroEmpleado), password);
  }

  async cambiarPassword(sesion: UsuarioSesion, actual: string, nueva: string): Promise<SesionIniciada> {
    const usuario = await this.usuariosService.cambiarPropiaPassword(sesion.id, actual, nueva);
    return this.firmar(usuario);
  }

  //en cada peticion: cuenta activa, token vigente y, para el administrador, sus permisos y sucursales
  async validarSesion(payload: JwtPayload): Promise<UsuarioSesion | null> {
    const encontrado = await this.usuariosService.buscarConSucursal(payload.sub);
    if (!encontrado || !puedeEntrar(encontrado) || encontrado.usuario.versionToken !== payload.ver) return null;
    const { usuario } = encontrado;
    const { permisos, alcance } = await this.alcanceService.cargar(usuario);
    const sesion: UsuarioSesion = {
      id: usuario.id,
      rol: usuario.rol,
      debeCambiarPassword: usuario.debeCambiarPassword,
      permisos,
      alcance,
      sucursalId: usuario.sucursalId,
    };
    if (!payload.por) return sesion;

    const entradoPor = await this.validarEntrada(payload, usuario);
    return entradoPor ? { ...sesion, entradoPor } : null;
  }

  //sin contrasena: basta el permiso y que el empleado este en su alcance. solo a empleados activos
  async entrarComo(actor: UsuarioSesion, empleadoId: string): Promise<SesionIniciada & { nombrePor: string }> {
    const empleado = await this.accesosRepository.empleado(empleadoId);
    if (!empleado || !alcanceIncluye(actor.alcance, empleado.sucursalId)) {
      throw new NotFoundException({ message: 'El empleado no existe.', code: 'EMPLEADO_NO_ENCONTRADO' });
    }
    const encontrado = await this.usuariosService.buscarConSucursal(empleado.usuarioId);
    if (!encontrado || !puedeEntrar(encontrado)) {
      throw new UnprocessableEntityException({
        message: 'No puedes entrar como un empleado dado de baja o de una sucursal o empresa desactivada.',
        code: 'EMPLEADO_INACTIVO',
      });
    }
    const quien = await this.usuariosService.buscarConSucursal(actor.id);
    const accesoId = await this.accesosRepository.registrar(actor.id, empleadoId);
    const sesion = await this.firmar(encontrado.usuario, { por: actor.id, porVer: quien!.usuario.versionToken, acceso: accesoId });
    return { ...sesion, nombrePor: nombreCompleto(quien!.usuario) };
  }

  //cierra el acceso y regresa la sesion de quien entro sin pedirle su contrasena
  async volver(sesion: UsuarioSesion): Promise<SesionIniciada> {
    if (!sesion.entradoPor) {
      throw new UnprocessableEntityException({ message: 'No estás dentro de la cuenta de un empleado.', code: 'SIN_ENTRADA_COMO' });
    }
    await this.accesosRepository.cerrar(sesion.entradoPor.accesoId);
    const quien = await this.usuariosService.buscarConSucursal(sesion.entradoPor.id);
    return this.firmar(quien!.usuario);
  }

  //al cerrar sesion dentro de un empleado; un token invalido o vencido no tiene nada que cerrar
  async cerrarAccesoDeToken(token: string | undefined): Promise<void> {
    if (!token) return;
    try {
      const payload = await this.jwtService.verifyAsync<JwtPayload>(token);
      if (payload.acceso) await this.accesosRepository.cerrar(payload.acceso);
    } catch {
      return;
    }
  }

  //se revisa en cada peticion, como la sesion normal: quitarle el permiso, la sucursal o desactivarlo
  //corta el acceso al momento
  private async validarEntrada(payload: JwtPayload, empleado: Usuario): Promise<UsuarioSesion['entradoPor'] | null> {
    if (empleado.rol !== ROLES.EMPLEADO || !payload.acceso) return null;
    const quien = await this.quienEntro(payload);
    if (!quien) return null;

    const { permisos, alcance } = await this.alcanceService.cargar(quien);
    if (!permisos.includes(PERMISOS.EMPLEADOS_ENTRAR_COMO) || !alcanceIncluye(alcance, empleado.sucursalId)) return null;
    if (!(await this.accesosRepository.abierto(payload.acceso, quien.id))) return null;

    return { id: quien.id, nombre: nombreCompleto(quien), accesoId: payload.acceso };
  }

  //quien entro sigue activo, con la misma sesion, y es superusuario o administrador
  private async quienEntro(payload: JwtPayload): Promise<Usuario | null> {
    const quien = await this.usuariosService.buscarConSucursal(payload.por!);
    if (!quien || !puedeEntrar(quien) || quien.usuario.versionToken !== payload.porVer) return null;
    const { rol } = quien.usuario;
    return rol === ROLES.SUPERUSUARIO || rol === ROLES.ADMIN ? quien.usuario : null;
  }

  private async verificar(encontrado: UsuarioConSucursal | null, password: string): Promise<SesionIniciada> {
    if (!encontrado) {
      await bcrypt.compare(password, HASH_FALSO);
      throw new UnauthorizedException(CREDENCIALES_INVALIDAS);
    }

    const { usuario } = encontrado;
    if (usuario.bloqueadoHasta && usuario.bloqueadoHasta > new Date()) {
      const minutos = Math.ceil((usuario.bloqueadoHasta.getTime() - Date.now()) / 60_000);
      throw new HttpException(
        {
          message: `Tu cuenta está bloqueada por intentos fallidos. Intenta de nuevo en ${minutos} ${minutos === 1 ? 'minuto' : 'minutos'} o pide ayuda a tu administrador.`,
          code: 'CUENTA_BLOQUEADA',
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    if (!(await bcrypt.compare(password, usuario.passwordHash))) {
      await this.usuariosService.registrarIntentoFallido(usuario.id, this.maxIntentos, this.minutosBloqueo);
      throw new UnauthorizedException(CREDENCIALES_INVALIDAS);
    }

    //cuenta, empresa o sucursal inactiva: el mismo mensaje generico, no se dice cual
    if (!puedeEntrar(encontrado)) {
      throw new UnauthorizedException(CREDENCIALES_INVALIDAS);
    }

    await this.usuariosService.registrarAccesoExitoso(usuario.id);
    return this.firmar(usuario);
  }

  private async firmar(usuario: Usuario, entrada: Pick<JwtPayload, 'por' | 'porVer' | 'acceso'> = {}): Promise<SesionIniciada> {
    const payload: JwtPayload = { sub: usuario.id, ver: usuario.versionToken, ...entrada };
    const token = await this.jwtService.signAsync(payload);
    const { exp } = this.jwtService.decode<{ exp: number }>(token);
    return { token, expiraEn: new Date(exp * 1000), usuarioId: usuario.id };
  }
}

function nombreCompleto({ nombres, apellidoPaterno, apellidoMaterno }: Usuario): string {
  return [nombres, apellidoPaterno, apellidoMaterno].filter(Boolean).join(' ');
}

//Desactivar una empresa bloquea a todos los que estan en ella, una sucursal solo a sus empleados
function puedeEntrar({ usuario, empresa, sucursal }: UsuarioConSucursal): boolean {
  if (!usuario.activo || !empresa?.activo) return false;
  if (usuario.rol !== ROLES.EMPLEADO) return true;
  return sucursal !== null && sucursal.activo;
}
