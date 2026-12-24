import {
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  NotFoundException,
  UnauthorizedException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { PERMISOS } from '../../common/constants/permisos.js';
import { ROLES } from '../../common/constants/roles.js';
import type { UsuarioSesion } from '../../common/interfaces/usuario-sesion.interface.js';
import { nombreCompleto, type PersonaSab, SabRepository } from '../sab/sab.repository.js';
import { AlcanceService, alcanceIncluye } from '../usuarios/alcance.service.js';
import type { Usuario } from '../usuarios/entities/usuario.entity.js';
import { UsuariosService, type Cuenta } from '../usuarios/usuarios.service.js';
import { AccesosComoEmpleadoRepository } from './accesos-como-empleado.repository.js';
import type { JwtPayload } from './jwt-payload.interface.js';

export interface SesionIniciada {
  token: string;
  expiraEn: Date;
  usuarioId: string;
}

//el mensaje no dice que dato fallo
const CREDENCIALES_INVALIDAS = {
  message: 'Empresa, número de empleado o contraseña incorrectos.',
  code: 'CREDENCIALES_INVALIDAS',
};

//se dicen solo despues de que la contrasena coincide: no revelan nada a quien no la sabe
const BLOQUEADO_EN_SAB = { message: 'Tu usuario está bloqueado en SAB. Pide a Sistemas que lo desbloquee.', code: 'BLOQUEADO_EN_SAB' };
const PASSWORD_GENERICA = {
  message: 'Tu contraseña es la genérica. Cámbiala en SAB y vuelve a entrar con la nueva.',
  code: 'PASSWORD_GENERICA',
};
//la que SAB pone por omision; con ella cualquiera que sepa el numero de empleado podria entrar
const PASSWORDS_GENERICAS = new Set(['1234']);

const EMPLEADO_NO_ENCONTRADO = { message: 'El empleado no existe.', code: 'EMPLEADO_NO_ENCONTRADO' };

@Injectable()
export class AuthService {
  private readonly maxIntentos: number;
  private readonly minutosBloqueo: number;

  constructor(
    private readonly sab: SabRepository,
    private readonly usuariosService: UsuariosService,
    private readonly alcanceService: AlcanceService,
    private readonly accesosRepository: AccesosComoEmpleadoRepository,
    private readonly jwtService: JwtService,
    config: ConfigService,
  ) {
    this.maxIntentos = config.get<number>('auth.loginMaxIntentos') ?? 5;
    this.minutosBloqueo = config.get<number>('auth.loginBloqueoMinutos') ?? 15;
  }

  //la persona y su contrasena son las de SAB; el bloqueo por intentos es de la plataforma
  async login(empresaId: number, numeroEmpleado: number, password: string): Promise<SesionIniciada> {
    //siempre las dos consultas, para que la respuesta tarde lo mismo exista o no la persona
    const [persona, coincide] = await Promise.all([
      this.sab.buscarPersona(empresaId, numeroEmpleado),
      this.sab.validarPassword(empresaId, numeroEmpleado, password),
    ]);
    if (!persona?.activo) throw new UnauthorizedException(CREDENCIALES_INVALIDAS);

    //su fila se crea aunque la contrasena falle: los intentos tambien cuentan para quien nunca ha entrado
    const usuario = await this.usuariosService.asegurar(persona.idUsuario);
    exigirSinBloqueo(usuario);
    if (!coincide) {
      await this.usuariosService.registrarIntentoFallido(usuario.id, this.maxIntentos, this.minutosBloqueo);
      throw new UnauthorizedException(CREDENCIALES_INVALIDAS);
    }
    if (persona.bloqueadoEnSab) throw new ForbiddenException(BLOQUEADO_EN_SAB);
    if (PASSWORDS_GENERICAS.has(password)) throw new ForbiddenException(PASSWORD_GENERICA);
    await this.usuariosService.registrarAccesoExitoso(usuario.id);
    return this.firmar(usuario);
  }

  //en cada peticion: persona activa y sin bloqueo en SAB, token vigente y su rol, permisos y sucursales
  async validarSesion(payload: JwtPayload): Promise<UsuarioSesion | null> {
    const cuenta = await this.cuentaVigente(payload.sub, payload.ver);
    if (!cuenta) return null;
    const { usuario, persona } = cuenta;
    const sesion: UsuarioSesion = {
      id: usuario.id,
      ...(await this.alcanceService.cargar(usuario, persona)),
      persona,
    };
    if (!payload.por) return sesion;

    const entradoPor = sesion.rol === ROLES.EMPLEADO ? await this.validarEntrada(payload, persona) : null;
    return entradoPor ? { ...sesion, entradoPor } : null;
  }

  //sin contrasena: basta el permiso y que el empleado este en su alcance. solo a empleados activos y sin rol,
  //para que nadie tome los permisos de otro administrador
  async entrarComo(actor: UsuarioSesion, sabUsuarioId: number): Promise<SesionIniciada & { nombrePor: string }> {
    const persona = await this.usuariosService.personaEnAlcance(sabUsuarioId, actor);
    if (!persona.activo) {
      throw new UnprocessableEntityException({
        message: 'No puedes entrar como un empleado dado de baja o de una sucursal o empresa desactivada.',
        code: 'EMPLEADO_INACTIVO',
      });
    }
    const empleado = await this.usuariosService.asegurar(sabUsuarioId);
    if ((await this.alcanceService.cargar(empleado, persona)).rol !== ROLES.EMPLEADO) throw new NotFoundException(EMPLEADO_NO_ENCONTRADO);

    const quien = (await this.usuariosService.buscarCuenta(actor.id))!;
    const accesoId = await this.accesosRepository.registrar(actor.id, empleado.id);
    const sesion = await this.firmar(empleado, { por: actor.id, porVer: quien.usuario.versionToken, acceso: accesoId });
    return { ...sesion, nombrePor: nombreCompleto(quien.persona) };
  }

  //cierra el acceso y regresa la sesion de quien entro sin pedirle su contrasena
  async volver(sesion: UsuarioSesion): Promise<SesionIniciada> {
    if (!sesion.entradoPor) {
      throw new UnprocessableEntityException({ message: 'No estás dentro de la cuenta de un empleado.', code: 'SIN_ENTRADA_COMO' });
    }
    await this.accesosRepository.cerrar(sesion.entradoPor.accesoId);
    return this.firmar(await this.usuariosService.obtenerPropio(sesion.entradoPor.id));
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

  private async cuentaVigente(id: string, version: number | undefined): Promise<Cuenta | null> {
    const cuenta = await this.usuariosService.buscarCuenta(id);
    return cuenta?.persona.activo && !cuenta.persona.bloqueadoEnSab && cuenta.usuario.versionToken === version ? cuenta : null;
  }

  //se revisa en cada peticion, como la sesion normal: quitarle el rol, el permiso o la sucursal, o darlo de baja,
  //corta el acceso al momento
  private async validarEntrada(payload: JwtPayload, empleado: PersonaSab): Promise<UsuarioSesion['entradoPor'] | null> {
    const quien = payload.acceso ? await this.cuentaVigente(payload.por!, payload.porVer) : null;
    if (!quien) return null;

    const { rol, permisos, alcance } = await this.alcanceService.cargar(quien.usuario, quien.persona);
    if (rol !== ROLES.SUPERUSUARIO && rol !== ROLES.ADMIN) return null;
    if (!permisos.includes(PERMISOS.EMPLEADOS_ENTRAR_COMO) || !alcanceIncluye(alcance, empleado.idSucursal)) return null;
    if (!(await this.accesosRepository.abierto(payload.acceso!, quien.usuario.id))) return null;

    return { id: quien.usuario.id, nombre: nombreCompleto(quien.persona), accesoId: payload.acceso! };
  }

  private async firmar(usuario: Usuario, entrada: Pick<JwtPayload, 'por' | 'porVer' | 'acceso'> = {}): Promise<SesionIniciada> {
    const payload: JwtPayload = { sub: usuario.id, ver: usuario.versionToken, ...entrada };
    const token = await this.jwtService.signAsync(payload);
    const { exp } = this.jwtService.decode<{ exp: number }>(token);
    return { token, expiraEn: new Date(exp * 1000), usuarioId: usuario.id };
  }
}

function exigirSinBloqueo({ bloqueadoHasta }: Usuario): void {
  if (!bloqueadoHasta || bloqueadoHasta <= new Date()) return;
  const minutos = Math.ceil((bloqueadoHasta.getTime() - Date.now()) / 60_000);
  throw new HttpException(
    {
      message: `Tu cuenta está bloqueada por intentos fallidos. Intenta de nuevo en ${minutos} ${minutos === 1 ? 'minuto' : 'minutos'} o pide ayuda a tu administrador.`,
      code: 'CUENTA_BLOQUEADA',
    },
    HttpStatus.TOO_MANY_REQUESTS,
  );
}
