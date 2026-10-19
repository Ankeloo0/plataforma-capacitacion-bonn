import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, IsUUID, Max, MaxLength, Min } from 'class-validator';
import { PaginationQueryDto } from '../../../common/dto/pagination-query.dto.js';
import { Recortar } from '../../../common/utils/transformaciones.js';
import { TIPOS_DESTINO, type TipoDestino } from '../entities/curso-destino.entity.js';

const ID_INVALIDO = { message: 'El identificador no es válido.' };

// Cada tipo usa solo su columna (EMPRESA -> empresaId, ...); el servicio revisa la combinacion.
// El area o el puesto filtran cualquier tipo menos EMPLEADO.
export class CrearDestinoDto {
  @IsIn(Object.values(TIPOS_DESTINO), { message: 'Elige a quién va dirigido el curso.' })
  tipo: TipoDestino;

  @IsOptional()
  @IsUUID('all', ID_INVALIDO)
  empresaId?: string;

  @IsOptional()
  @IsUUID('all', ID_INVALIDO)
  marcaId?: string;

  @IsOptional()
  @IsUUID('all', ID_INVALIDO)
  sucursalId?: string;

  @IsOptional()
  @IsUUID('all', ID_INVALIDO)
  empleadoId?: string;

  @IsOptional()
  @IsUUID('all', ID_INVALIDO)
  areaId?: string;

  @IsOptional()
  @IsUUID('all', ID_INVALIDO)
  puestoId?: string;

  // Contados desde que cada empleado recibe el curso; sin dias, el destino no da plazo
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'Los días para completar deben ser un número entero.' })
  @Min(1, { message: 'Los días para completar van de 1 a 999.' })
  @Max(999, { message: 'Los días para completar van de 1 a 999.' })
  diasParaCompletar?: number | null;
}

export class QueryAsignadosDto extends PaginationQueryDto {
  // Busca en el nombre y el numero de empleado
  @Recortar()
  @IsOptional()
  @IsString()
  @MaxLength(100)
  search?: string;
}
