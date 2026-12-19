import { IsBoolean, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';
import { PaginationQueryDto } from '../../../common/dto/pagination-query.dto.js';
import { ABooleano, Recortar } from '../../../common/utils/transformaciones.js';

export class QueryEmpleadosDto extends PaginationQueryDto {
  //nombre, apellidos o numero de empleado
  @Recortar()
  @IsOptional()
  @IsString()
  @MaxLength(100)
  search?: string;

  //empresa, marca y sucursal vienen del selector de la barra superior; solo reducen el alcance
  @IsOptional()
  @IsUUID('all', { message: 'La empresa no es válida.' })
  empresaId?: string;

  @IsOptional()
  @IsUUID('all', { message: 'La marca no es válida.' })
  marcaId?: string;

  @IsOptional()
  @IsUUID('all', { message: 'La sucursal no es válida.' })
  sucursalId?: string;

  @IsOptional()
  @IsUUID('all', { message: 'El área no es válida.' })
  areaId?: string;

  @IsOptional()
  @IsUUID('all', { message: 'El puesto no es válido.' })
  puestoId?: string;

  @ABooleano()
  @IsOptional()
  @IsBoolean({ message: 'activo debe ser true o false' })
  activo?: boolean;
}
