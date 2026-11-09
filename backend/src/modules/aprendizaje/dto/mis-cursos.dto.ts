import { Type } from 'class-transformer';
import { IsBoolean, IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import { PaginationQueryDto } from '../../../common/dto/pagination-query.dto.js';
import { ABooleano, Recortar } from '../../../common/utils/transformaciones.js';

export class QueryMisCursosDto extends PaginationQueryDto {
  // Busca en el titulo
  @Recortar()
  @IsOptional()
  @IsString()
  @MaxLength(150)
  search?: string;

  @ABooleano()
  @IsOptional()
  @IsBoolean({ message: 'obligatorio debe ser true o false' })
  obligatorio?: boolean;

  //con fecha limite que todavia no pasa
  @ABooleano()
  @IsOptional()
  @IsBoolean({ message: 'porVencer debe ser true o false' })
  porVencer?: boolean;

  //con avance y sin vencer
  @ABooleano()
  @IsOptional()
  @IsBoolean({ message: 'enProceso debe ser true o false' })
  enProceso?: boolean;

  @ABooleano()
  @IsOptional()
  @IsBoolean({ message: 'completados debe ser true o false' })
  completados?: boolean;

  //sin certificado: lo que le falta por terminar
  @ABooleano()
  @IsOptional()
  @IsBoolean({ message: 'pendientes debe ser true o false' })
  pendientes?: boolean;
}

// El segundo del video donde se quedo; un dia es mas de lo que dura cualquier video
export class PosicionVideoDto {
  @Type(() => Number)
  @IsInt({ message: 'La posición del video debe ser un número entero de segundos.' })
  @Min(0, { message: 'La posición del video no puede ser negativa.' })
  @Max(86400, { message: 'La posición del video no es válida.' })
  segundos: number;
}
