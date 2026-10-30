import { PartialType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsISO8601,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { Recortar, RecortarONulo } from '../../../common/utils/transformaciones.js';
import { TIPOS_PREGUNTA, type TipoPregunta } from '../entities/pregunta.entity.js';

export const OPCIONES_MINIMO = 2;
export const OPCIONES_MAXIMO = 10;

// Los campos opcionales vacios (null) quitan el limite
export class CrearEvaluacionDto {
  @Recortar()
  @IsString()
  @IsNotEmpty({ message: 'Escribe el título de la evaluación.' })
  @MaxLength(150, { message: 'El título no puede pasar de 150 caracteres.' })
  titulo: string;

  @RecortarONulo()
  @IsOptional()
  @IsString()
  @MaxLength(5000, { message: 'Las instrucciones no pueden pasar de 5000 caracteres.' })
  instrucciones?: string | null;

  @IsOptional()
  @IsInt({ message: 'El tiempo límite debe ser un número entero de minutos.' })
  @Min(1, { message: 'El tiempo límite va de 1 a 600 minutos.' })
  @Max(600, { message: 'El tiempo límite va de 1 a 600 minutos.' })
  tiempoLimiteMinutos?: number | null;

  @IsOptional()
  @IsInt({ message: 'Los intentos deben ser un número entero.' })
  @Min(1, { message: 'Los intentos van de 1 a 99.' })
  @Max(99, { message: 'Los intentos van de 1 a 99.' })
  maxIntentos?: number | null;

  // Que no pase de las preguntas activas se revisa al publicar
  @IsOptional()
  @IsInt({ message: 'Las preguntas por intento deben ser un número entero.' })
  @Min(1, { message: 'Las preguntas por intento van de 1 a 200.' })
  @Max(200, { message: 'Las preguntas por intento van de 1 a 200.' })
  preguntasPorIntento?: number | null;
}

// se envia el actualizadoEn que se leyo
export class ActualizarEvaluacionDto extends PartialType(CrearEvaluacionDto) {
  @IsISO8601({ strict: true }, { message: 'Falta la fecha de la última modificación que leíste.' })
  actualizadoEn: string;
}

export class OpcionDto {
  @Recortar()
  @IsString()
  @IsNotEmpty({ message: 'Escribe el texto de cada opción.' })
  @MaxLength(500, { message: 'Cada opción puede tener hasta 500 caracteres.' })
  texto: string;

  @IsBoolean({ message: 'Indica si cada opción es correcta.' })
  esCorrecta: boolean;
}

// Cuantas correctas lleva cada tipo lo revisa el servicio
export class CrearPreguntaDto {
  @IsIn(Object.values(TIPOS_PREGUNTA), { message: 'Elige si la pregunta es de respuesta única o múltiple.' })
  tipo: TipoPregunta;

  @Recortar()
  @IsString()
  @IsNotEmpty({ message: 'Escribe la pregunta.' })
  @MaxLength(2000, { message: 'La pregunta no puede pasar de 2000 caracteres.' })
  enunciado: string;

  // En el orden en que se muestran en el editor
  @IsArray({ message: 'Agrega las opciones de la pregunta.' })
  @ArrayMinSize(OPCIONES_MINIMO, { message: 'La pregunta necesita al menos 2 opciones.' })
  @ArrayMaxSize(OPCIONES_MAXIMO, { message: 'La pregunta puede tener hasta 10 opciones.' })
  @ValidateNested({ each: true })
  @Type(() => OpcionDto)
  opciones: OpcionDto[];
}

// Se envia la pregunta completa: sus opciones reemplazan a las anteriores
export class ActualizarPreguntaDto extends CrearPreguntaDto {
  @IsISO8601({ strict: true }, { message: 'Falta la fecha de la última modificación que leíste.' })
  actualizadoEn: string;
}
