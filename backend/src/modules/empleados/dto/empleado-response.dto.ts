import type { Rol } from '../../../common/constants/roles.js';
import { ReferenciaSabDto } from '../../../common/dto/referencia.dto.js';
import { urlArchivo } from '../../archivos/url-archivo.js';
import type { PersonaSab } from '../../sab/sab.repository.js';
import { referencia } from '../../usuarios/dto/perfil-response.dto.js';
import type { Usuario } from '../../usuarios/entities/usuario.entity.js';

//los datos personales y laborales son los de SAB; foto, bloqueo y ultimo acceso, de la plataforma
export class EmpleadoResponseDto {
  sabUsuarioId: number;
  numeroEmpleado: string;
  fechaIngreso: string | null;
  nombres: string;
  apellidoPaterno: string;
  apellidoMaterno: string | null;
  fotoUrl: string | null;
  rol: Rol;
  activo: boolean;
  bloqueadoHasta: string | null;
  ultimoAccesoEn: string | null;
  puesto: ReferenciaSabDto | null;
  area: ReferenciaSabDto | null;
  sucursal: ReferenciaSabDto;
  empresa: ReferenciaSabDto;
  marca: ReferenciaSabDto;

  //sin usuario: la persona todavia no tiene fila en la plataforma
  static desde(persona: PersonaSab, usuario: Usuario | undefined, rol: Rol): EmpleadoResponseDto {
    const bloqueadoHasta = usuario?.bloqueadoHasta && usuario.bloqueadoHasta > new Date() ? usuario.bloqueadoHasta : null;
    return {
      sabUsuarioId: persona.idUsuario,
      numeroEmpleado: String(persona.noEmpleado),
      fechaIngreso: persona.fechaIngreso,
      nombres: persona.nombres,
      apellidoPaterno: persona.apellidoPaterno,
      apellidoMaterno: persona.apellidoMaterno,
      fotoUrl: urlArchivo(usuario?.fotoArchivoId ?? null),
      rol,
      activo: persona.activo,
      bloqueadoHasta: bloqueadoHasta?.toISOString() ?? null,
      ultimoAccesoEn: usuario?.ultimoAccesoEn?.toISOString() ?? null,
      puesto: referencia(persona.idPuesto, persona.puesto),
      area: referencia(persona.idDepartamento, persona.departamento),
      sucursal: { id: persona.idSucursal, nombre: persona.sucursal },
      empresa: { id: persona.idEmpresa, nombre: persona.empresa },
      marca: { id: persona.idMarca, nombre: persona.marca },
    };
  }
}
