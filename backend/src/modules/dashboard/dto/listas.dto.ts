import { Type } from 'class-transformer';
import { IsIn, IsInt, Max, Min } from 'class-validator';
import { DashboardFiltrosDto } from './dashboard.dto.js';

const LISTAS = ['por-vencer', 'rezagados', 'menor-finalizacion', 'abandono', 'reprobacion', 'consultados', 'mayor-avance'] as const;
export type TipoLista = (typeof LISTAS)[number];

//los filtros del dashboard y la pagina; por omision las 5 primeras, como en el reporte ejecutivo
export class ListaQueryDto extends DashboardFiltrosDto {
  @Type(() => Number)
  @IsInt({ message: 'page debe ser un número entero' })
  @Min(1, { message: 'page debe ser 1 o mayor' })
  page: number = 1;

  @Type(() => Number)
  @IsInt({ message: 'limit debe ser un número entero' })
  @Min(1, { message: 'limit debe ser 1 o mayor' })
  @Max(50, { message: 'limit no puede ser mayor que 50' })
  limit: number = 5;
}

export class ListaParamDto {
  @IsIn(LISTAS, { message: 'La lista no existe.' })
  tipo: TipoLista;
}
