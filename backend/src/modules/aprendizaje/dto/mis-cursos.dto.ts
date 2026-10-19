import { IsBoolean, IsOptional, IsString, MaxLength } from 'class-validator';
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
}
