import { urlArchivo } from '../../archivos/url-archivo.js';
import type { ElementoSab } from '../../sab/sab.repository.js';
import type { Marca } from '../entities/marca.entity.js';

export class MarcaResponseDto {
  //de SAB, igual que el nombre y el estado
  id: number;
  nombre: string;
  activo: boolean;
  //a cuantas sucursales y empresas activas afecta un cambio
  sucursales: number;
  empresas: number;
  logoUrl: string | null;
  instruccionesAsistente: string | null;
  //null = nadie la ha configurado
  actualizadoEn: string | null;
  actualizadoPor: string | null;

  static desde(
    { id, nombre, activo }: ElementoSab,
    uso: { sucursales: number; empresas: number },
    configuracion: Marca | undefined,
    editor: string | undefined,
  ): MarcaResponseDto {
    return {
      id,
      nombre,
      activo,
      ...uso,
      logoUrl: urlArchivo(configuracion?.logoArchivoId ?? null),
      instruccionesAsistente: configuracion?.instruccionesAsistente ?? null,
      actualizadoEn: configuracion?.actualizadoEn.toISOString() ?? null,
      actualizadoPor: editor ?? null,
    };
  }
}
