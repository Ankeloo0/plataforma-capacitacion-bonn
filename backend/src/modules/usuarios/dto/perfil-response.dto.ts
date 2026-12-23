import type { Permiso } from '../../../common/constants/permisos.js';
import type { Rol } from '../../../common/constants/roles.js';
import { ReferenciaSabDto } from '../../../common/dto/referencia.dto.js';
import { urlArchivo } from '../../archivos/url-archivo.js';
import type { Acceso } from '../alcance.service.js';
import type { Cuenta } from '../usuarios.service.js';

export class SucursalResumenDto extends ReferenciaSabDto {
  empresa: ReferenciaSabDto;
  marca: ReferenciaSabDto;
}

//Lo que el frontend necesita para la sesion (/auth/me) y para mi perfil. Los datos personales son los de SAB
export class PerfilResponseDto {
  id: string;
  sabUsuarioId: number;
  numeroEmpleado: string;
  rol: Rol;
  nombres: string;
  apellidoPaterno: string;
  apellidoMaterno: string | null;
  fotoUrl: string | null;
  ultimoAccesoEn: string | null;
  //superusuario todos, administrador e instructor sus casillas, empleado ninguno
  permisos: Permiso[];
  //administrador e instructor: donde operan
  sucursales: SucursalResumenDto[];
  //donde trabaja
  sucursal: SucursalResumenDto;
  fechaIngreso: string | null;
  puesto: ReferenciaSabDto | null;
  area: ReferenciaSabDto | null;
  //si el superusuario o un administrador entro como este empleado; la interfaz muestra la barra para volver
  entradoPor: { id: string; nombre: string } | null;

  static desde({ usuario, persona }: Cuenta, { rol, permisos }: Acceso, sucursales: SucursalResumenDto[]): PerfilResponseDto {
    return {
      id: usuario.id,
      sabUsuarioId: persona.idUsuario,
      numeroEmpleado: String(persona.noEmpleado),
      rol,
      nombres: persona.nombres,
      apellidoPaterno: persona.apellidoPaterno,
      apellidoMaterno: persona.apellidoMaterno,
      fotoUrl: urlArchivo(usuario.fotoArchivoId),
      ultimoAccesoEn: usuario.ultimoAccesoEn?.toISOString() ?? null,
      permisos,
      sucursales,
      sucursal: {
        id: persona.idSucursal,
        nombre: persona.sucursal,
        empresa: { id: persona.idEmpresa, nombre: persona.empresa },
        marca: { id: persona.idMarca, nombre: persona.marca },
      },
      fechaIngreso: persona.fechaIngreso,
      puesto: referencia(persona.idPuesto, persona.puesto),
      area: referencia(persona.idDepartamento, persona.departamento),
      entradoPor: null,
    };
  }
}

export function referencia(id: number | null, nombre: string | null): ReferenciaSabDto | null {
  return id !== null && nombre !== null ? { id, nombre } : null;
}
