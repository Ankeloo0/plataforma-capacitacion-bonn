import { Type } from 'class-transformer';
import { IsInt, Max, Min } from 'class-validator';

//paginacion con ?page=1&limit=20, los dtos de consulta de cada modulo la extienden y le agregan sus filtros
export class PaginationQueryDto {
  @Type(() => Number)
  @IsInt({ message: 'page debe ser un número entero' })
  @Min(1, { message: 'page debe ser 1 o mayor' })
  page: number = 1;

  @Type(() => Number)
  @IsInt({ message: 'limit debe ser un número entero' })
  @Min(1, { message: 'limit debe ser 1 o mayor' })
  @Max(100, { message: 'limit no puede ser mayor que 100' })
  limit: number = 20;

  //cuantos registros saltar (OFFSET)
  get offset(): number {
    return (this.page - 1) * this.limit;
  }
}
