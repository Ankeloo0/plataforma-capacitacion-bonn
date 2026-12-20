import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsInt, IsUUID, Max, Min } from 'class-validator';
import { OPCIONES_MAXIMO } from './evaluacion.dto.js';

//vacio solo en respuesta multiple: deja la pregunta sin responder
export class ResponderDto {
  @IsArray({ message: 'Envía las opciones marcadas.' })
  @ArrayMaxSize(OPCIONES_MAXIMO, { message: 'Marcaste más opciones de las que tiene la pregunta.' })
  @IsUUID('all', { each: true, message: 'Una de las opciones no es válida.' })
  opcionIds: string[];
}

export class OtorgarIntentosDto {
  @Type(() => Number)
  @IsInt({ message: 'El empleado no es válido.' })
  sabUsuarioId: number;

  @Type(() => Number)
  @IsInt({ message: 'La cantidad debe ser un número entero.' })
  @Min(1, { message: 'Otorga al menos un intento.' })
  @Max(10, { message: 'Otorga como máximo 10 intentos a la vez.' })
  cantidad: number;
}
