import { Transform } from 'class-transformer';
import { IsBoolean, IsIn, IsInt, IsNotEmpty, IsNumber, IsOptional, IsString, IsUrl, Matches, Max, MaxLength, Min } from 'class-validator';
import { PROVEEDORES_LLM, type ProveedorLlm } from '../../../common/constants/proveedores-llm.js';
import { Recortar, RecortarONulo } from '../../../common/utils/transformaciones.js';

//lo que hace falta para hablar con el proveedor: se prueba sin guardar
export class ProbarConexionDto {
  @IsIn(Object.values(PROVEEDORES_LLM), { message: 'Elige un proveedor de la lista.' })
  proveedor: ProveedorLlm;

  //sin diagonales al final, para que la misma direccion no parezca otra
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().replace(/\/+$/, '') || null : value))
  @IsOptional()
  @MaxLength(300, { message: 'La dirección no puede pasar de 300 caracteres.' })
  @IsUrl(
    {
      protocols: ['http', 'https'],
      require_protocol: true,
      require_tld: false,
      disallow_auth: true,
      allow_query_components: false,
      allow_fragments: false,
    },
    { message: 'Escribe una dirección completa, con http:// o https://.' },
  )
  urlBase?: string | null;

  @Recortar()
  @IsString()
  @IsNotEmpty({ message: 'Escribe el nombre del modelo.' })
  @MaxLength(100, { message: 'El modelo no puede pasar de 100 caracteres.' })
  modelo: string;

  //vacia = se conserva la guardada
  @RecortarONulo()
  @IsOptional()
  @IsString()
  @MaxLength(500, { message: 'La clave no puede pasar de 500 caracteres.' })
  @Matches(/^[\x21-\x7e]+$/, { message: 'La clave tiene espacios o caracteres no válidos. Cópiala de nuevo.' })
  apiKey?: string | null;
}

export class GuardarConfiguracionDto extends ProbarConexionDto {
  @IsBoolean({ message: 'activo debe ser true o false' })
  activo: boolean;

  @IsNumber({ maxDecimalPlaces: 2 }, { message: 'La temperatura debe ser un número con hasta 2 decimales.' })
  @Min(0, { message: 'La temperatura va de 0 a 2.' })
  @Max(2, { message: 'La temperatura va de 0 a 2.' })
  temperatura: number;

  @IsInt({ message: 'El límite de la respuesta debe ser un número entero.' })
  @Min(100, { message: 'El límite de la respuesta va de 100 a 8192 tokens.' })
  @Max(8192, { message: 'El límite de la respuesta va de 100 a 8192 tokens.' })
  maxTokensRespuesta: number;

  @RecortarONulo()
  @IsOptional()
  @IsString()
  @MaxLength(8000, { message: 'Las instrucciones no pueden pasar de 8000 caracteres.' })
  instruccionesSistema?: string | null;
}
