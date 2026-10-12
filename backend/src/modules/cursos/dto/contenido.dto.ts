import { PartialType, PickType } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  ArrayNotEmpty,
  ArrayUnique,
  IsArray,
  IsIn,
  IsISO8601,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUrl,
  IsUUID,
  MaxLength,
  ValidateIf,
} from 'class-validator';
import { Recortar, RecortarONulo } from '../../../common/utils/transformaciones.js';
import { ARTICULO_MAXIMO_CARACTERES } from '../articulo.js';
import { TIPOS_MATERIAL, type TipoMaterial } from '../entities/material.entity.js';

export class CrearTemaDto {
  @Recortar()
  @IsString()
  @IsNotEmpty({ message: 'Escribe el título del tema.' })
  @MaxLength(150, { message: 'El título no puede pasar de 150 caracteres.' })
  titulo: string;

  @RecortarONulo()
  @IsOptional()
  @IsString()
  @MaxLength(5000, { message: 'La descripción no puede pasar de 5000 caracteres.' })
  descripcion?: string | null;
}

// se envia el actualizadoEn que se leyo
export class ActualizarTemaDto extends PartialType(CrearTemaDto) {
  @IsISO8601({ strict: true }, { message: 'Falta la fecha de la última modificación que leíste.' })
  actualizadoEn: string;
}

// Lista completa de ids en el nuevo orden
export class OrdenDto {
  @IsArray()
  @ArrayNotEmpty({ message: 'Envía el nuevo orden.' })
  @ArrayMaxSize(500)
  @ArrayUnique({ message: 'El orden tiene elementos repetidos.' })
  @IsUUID('all', { each: true, message: 'Uno de los elementos del orden no es válido.' })
  ids: string[];
}

const URL_EXTERNA = { protocols: ['http', 'https'], require_protocol: true };
const MENSAJE_URL = 'Escribe una dirección completa que empiece con http:// o https://.';
const MENSAJE_ARTICULO_LARGO = 'El artículo no puede pasar de 100 000 caracteres.';

const conArchivo = (tipo: TipoMaterial) => tipo !== TIPOS_MATERIAL.ENLACE && tipo !== TIPOS_MATERIAL.ARTICULO;

// El archivo se sube antes con POST /archivos; el enlace va en urlExterna
// y el HTML del articulo en contenido.
export class CrearMaterialDto {
  @IsIn(Object.values(TIPOS_MATERIAL), { message: 'El tipo de material no es válido.' })
  tipo: TipoMaterial;

  @Recortar()
  @IsString()
  @IsNotEmpty({ message: 'Escribe el título del material.' })
  @MaxLength(150, { message: 'El título no puede pasar de 150 caracteres.' })
  titulo: string;

  @RecortarONulo()
  @IsOptional()
  @IsString()
  @MaxLength(5000, { message: 'La descripción no puede pasar de 5000 caracteres.' })
  descripcion?: string | null;

  @ValidateIf((dto: CrearMaterialDto) => conArchivo(dto.tipo))
  @IsUUID('all', { message: 'Sube un archivo para este material.' })
  archivoId?: string;

  @ValidateIf((dto: CrearMaterialDto) => dto.tipo === TIPOS_MATERIAL.ENLACE)
  @Recortar()
  @IsUrl(URL_EXTERNA, { message: MENSAJE_URL })
  @MaxLength(500, { message: 'La dirección no puede pasar de 500 caracteres.' })
  urlExterna?: string;

  // Que tenga texto se revisa despues de limpiarlo (MaterialesService)
  @ValidateIf((dto: CrearMaterialDto) => dto.tipo === TIPOS_MATERIAL.ARTICULO)
  @IsString({ message: 'Escribe el contenido del artículo.' })
  @MaxLength(ARTICULO_MAXIMO_CARACTERES, { message: MENSAJE_ARTICULO_LARGO })
  contenido?: string;
}

// El tipo no cambia. archivoId reemplaza el archivo (el anterior se borra), urlExterna el enlace
// y contenido el texto del articulo.
export class ActualizarMaterialDto extends PartialType(PickType(CrearMaterialDto, ['titulo', 'descripcion'] as const)) {
  @IsOptional()
  @IsUUID('all', { message: 'El archivo no es válido.' })
  archivoId?: string;

  @IsOptional()
  @Recortar()
  @IsUrl(URL_EXTERNA, { message: MENSAJE_URL })
  @MaxLength(500, { message: 'La dirección no puede pasar de 500 caracteres.' })
  urlExterna?: string;

  @IsOptional()
  @IsString({ message: 'Escribe el contenido del artículo.' })
  @MaxLength(ARTICULO_MAXIMO_CARACTERES, { message: MENSAJE_ARTICULO_LARGO })
  contenido?: string;

  @IsISO8601({ strict: true }, { message: 'Falta la fecha de la última modificación que leíste.' })
  actualizadoEn: string;
}
