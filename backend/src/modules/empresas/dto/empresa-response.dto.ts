import { urlArchivo } from '../../archivos/url-archivo.js';
import type { ElementoSab } from '../../sab/sab.repository.js';
import type { Empresa } from '../entities/empresa.entity.js';
import { prefijoProvisional } from '../prefijo.js';

export class EmpresaResponseDto {
  //de SAB, igual que el nombre y el estado
  id: number;
  nombre: string;
  activo: boolean;
  sucursalesActivas: number;
  empleadosActivos: number;
  prefijoFolio: string;
  logoUrl: string | null;
  firmaUrl: string | null;
  firmanteNombre: string | null;
  firmanteCargo: string | null;
  //null = nadie la ha configurado
  actualizadoEn: string | null;
  actualizadoPor: string | null;

  static desde(
    { id, nombre, activo }: ElementoSab,
    conteos: { sucursalesActivas: number; empleadosActivos: number },
    configuracion: Empresa | undefined,
    editor: string | undefined,
  ): EmpresaResponseDto {
    return {
      id,
      nombre,
      activo,
      ...conteos,
      prefijoFolio: configuracion?.prefijoFolio ?? prefijoProvisional(id),
      logoUrl: urlArchivo(configuracion?.logoArchivoId ?? null),
      firmaUrl: urlArchivo(configuracion?.firmaArchivoId ?? null),
      firmanteNombre: configuracion?.firmanteNombre ?? null,
      firmanteCargo: configuracion?.firmanteCargo ?? null,
      actualizadoEn: configuracion?.actualizadoEn.toISOString() ?? null,
      actualizadoPor: editor ?? null,
    };
  }
}
