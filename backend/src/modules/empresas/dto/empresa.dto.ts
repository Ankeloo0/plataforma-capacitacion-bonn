import { Transform } from 'class-transformer';
import { IsOptional, IsString, Matches, MaxLength, ValidateIf } from 'class-validator';
import { RecortarONulo } from '../../../common/utils/transformaciones.js';

const PREFIJO_FORMATO = /^[A-Z0-9]{2,6}$/;
const PREFIJO_MENSAJE = 'El prefijo del folio debe tener de 2 a 6 letras sin acentos o números, por ejemplo GB.';
const AMayusculas = () => Transform(({ value }) => (typeof value === 'string' ? value.trim().toUpperCase() : value));

export class ConfigurarEmpresaDto {
  @AMayusculas()
  //null no es lo mismo que no enviarlo: la columna es obligatoria
  @ValidateIf((_, valor) => valor !== undefined)
  @IsString({ message: PREFIJO_MENSAJE })
  @Matches(PREFIJO_FORMATO, { message: PREFIJO_MENSAJE })
  prefijoFolio?: string;

  //quien firma los certificados que se emitan desde ahora, sin nombre no llevan firma
  @RecortarONulo()
  @IsOptional()
  @IsString()
  @MaxLength(150, { message: 'El nombre del firmante no puede pasar de 150 caracteres.' })
  firmanteNombre?: string | null;

  @RecortarONulo()
  @IsOptional()
  @IsString()
  @MaxLength(150, { message: 'El cargo del firmante no puede pasar de 150 caracteres.' })
  firmanteCargo?: string | null;
}
