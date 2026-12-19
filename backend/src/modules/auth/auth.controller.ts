import { Body, Controller, Get, HttpCode, Param, ParseIntPipe, Post, Req, Res, UseGuards } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiNoContentResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ThrottlerGuard } from '@nestjs/throttler';
import type { CookieOptions, Request, Response } from 'express';
import { PERMISOS } from '../../common/constants/permisos.js';
import { ROLES, TODOS_LOS_ROLES } from '../../common/constants/roles.js';
import { Public } from '../../common/decorators/public.decorator.js';
import { PermitidoEntrandoComo } from '../../common/decorators/permitido-entrando-como.decorator.js';
import { PermisoNoRequerido, RequierePermiso } from '../../common/decorators/requiere-permiso.decorator.js';
import { Roles } from '../../common/decorators/roles.decorator.js';
import { UsuarioActual } from '../../common/decorators/usuario-actual.decorator.js';
import type { ReferenciaSabDto } from '../../common/dto/referencia.dto.js';
import type { UsuarioSesion } from '../../common/interfaces/usuario-sesion.interface.js';
import { SabRepository } from '../sab/sab.repository.js';
import type { PerfilResponseDto } from '../usuarios/dto/perfil-response.dto.js';
import { UsuariosService } from '../usuarios/usuarios.service.js';
import { AuthService, type SesionIniciada } from './auth.service.js';
import { LoginDto } from './dto/auth.dto.js';
import { COOKIE_SESION } from './jwt.strategy.js';

//cada ruta de administrador declara su permiso: entrar como empleado si lo requiere
@ApiTags('Autenticación')
@Controller('auth')
export class AuthController {
  private readonly cookieBase: CookieOptions;

  constructor(
    private readonly authService: AuthService,
    private readonly usuariosService: UsuariosService,
    private readonly sab: SabRepository,
    config: ConfigService,
  ) {
    //el token nunca pasa por el javascript del navegador
    this.cookieBase = {
      httpOnly: true,
      secure: config.get<boolean>('auth.cookieSecure') ?? false,
      sameSite: 'strict',
      path: '/api',
    };
  }

  @ApiOperation({
    summary: 'Iniciar sesión (web)',
    description: 'Para todos los roles, con la empresa, el número de empleado y la contraseña de SAB. Si SAB no responde, 503 y nadie entra. Entrega la sesión en la cookie httpOnly `bonn_sesion` (8 h) y devuelve el perfil con permisos y sucursales.',
  })
  @Public()
  @UseGuards(ThrottlerGuard)
  @Post('login')
  @HttpCode(200)
  async login(@Body() dto: LoginDto, @Res({ passthrough: true }) res: Response): Promise<PerfilResponseDto> {
    const sesion = await this.authService.login(dto.empresaId, Number(dto.numeroEmpleado), dto.password);
    this.guardarCookie(res, sesion);
    return this.usuariosService.obtenerPerfil(sesion.usuarioId);
  }

  @ApiOperation({
    summary: 'Empresas para el inicio de sesión',
    description: 'Pública. Solo `id` (de SAB) y `nombre` de las empresas activas, para la lista de la pantalla de acceso.',
  })
  @Public()
  @Get('empresas')
  async empresas(): Promise<ReferenciaSabDto[]> {
    const empresas = await this.sab.listarEmpresas();
    return empresas.filter((e) => e.activo).map(({ id, nombre }) => ({ id, nombre }));
  }

  //publica, tiene que poder borrar la cookie aunque el token ya expiro
  @ApiOperation({ summary: 'Cerrar sesión', description: 'Borra la cookie; es pública para poder salir aunque el token ya haya expirado.' })
  @ApiNoContentResponse({ description: 'Cookie borrada.' })
  @Public()
  @Post('logout')
  @HttpCode(204)
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response): Promise<void> {
    await this.authService.cerrarAccesoDeToken((req.cookies as Record<string, string> | undefined)?.[COOKIE_SESION]);
    res.clearCookie(COOKIE_SESION, this.cookieBase);
  }

  @ApiOperation({
    summary: 'Entrar como un empleado',
    description:
      'Sin su contraseña. `sabUsuarioId` es su ID en SAB. El superusuario entra a cualquier empleado activo; un administrador necesita "Entrar como empleado" y solo a empleados de sus sucursales (404 fuera de ellas). ' +
      'La cookie pasa a ser la sesión del empleado, solo para ver: cualquier petición que no sea de lectura responde 403 SOLO_LECTURA_ENTRANDO_COMO. Cada entrada queda registrada.',
  })
  @Roles(ROLES.SUPERUSUARIO, ROLES.ADMIN)
  @RequierePermiso(PERMISOS.EMPLEADOS_ENTRAR_COMO)
  @Post('entrar-como/:sabUsuarioId')
  @HttpCode(200)
  async entrarComo(
    @Param('sabUsuarioId', ParseIntPipe) sabUsuarioId: number,
    @UsuarioActual() actor: UsuarioSesion,
    @Res({ passthrough: true }) res: Response,
  ): Promise<PerfilResponseDto> {
    const sesion = await this.authService.entrarComo(actor, sabUsuarioId);
    this.guardarCookie(res, sesion);
    const perfil = await this.usuariosService.obtenerPerfil(sesion.usuarioId);
    perfil.entradoPor = { id: actor.id, nombre: sesion.nombrePor };
    return perfil;
  }

  @ApiOperation({
    summary: 'Volver a la propia cuenta',
    description: 'Dentro de un empleado: cierra el acceso y devuelve la sesión de quien entró, sin pedir su contraseña.',
  })
  @Roles(ROLES.EMPLEADO)
  @PermisoNoRequerido()
  @PermitidoEntrandoComo()
  @Post('volver')
  @HttpCode(200)
  async volver(@UsuarioActual() usuario: UsuarioSesion, @Res({ passthrough: true }) res: Response): Promise<PerfilResponseDto> {
    const sesion = await this.authService.volver(usuario);
    this.guardarCookie(res, sesion);
    return this.usuariosService.obtenerPerfil(sesion.usuarioId);
  }

  @ApiOperation({
    summary: 'Sesión actual',
    description: 'Usuario, rol y sucursales leídos de SAB, y permisos leídos de la base, en cada petición.',
  })
  @Roles(...TODOS_LOS_ROLES)
  @PermisoNoRequerido()
  @Get('me')
  async me(@UsuarioActual() usuario: UsuarioSesion): Promise<PerfilResponseDto> {
    return conEntrada(await this.usuariosService.obtenerPerfil(usuario.id), usuario);
  }

  private guardarCookie(res: Response, sesion: SesionIniciada): void {
    res.cookie(COOKIE_SESION, sesion.token, { ...this.cookieBase, expires: sesion.expiraEn });
  }
}

function conEntrada(perfil: PerfilResponseDto, usuario: UsuarioSesion): PerfilResponseDto {
  if (usuario.entradoPor) perfil.entradoPor = { id: usuario.entradoPor.id, nombre: usuario.entradoPor.nombre };
  return perfil;
}
