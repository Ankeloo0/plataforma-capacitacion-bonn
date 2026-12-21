import { IsOptional, IsString, MaxLength } from 'class-validator';
import { RecortarONulo } from '../../../common/utils/transformaciones.js';

export class ConfigurarMarcaDto {
  @RecortarONulo()
  @IsOptional()
  @IsString()
  @MaxLength(4000, { message: 'Las instrucciones no pueden pasar de 4000 caracteres.' })
  instruccionesAsistente?: string | null;
}
