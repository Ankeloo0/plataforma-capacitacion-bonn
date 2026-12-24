import { Type } from 'class-transformer';
import { IsBoolean, IsIn, IsInt, IsOptional, IsString, MaxLength } from 'class-validator';
import { ROLES, type Rol } from '../../../common/constants/roles.js';
import { PaginationQueryDto } from '../../../common/dto/pagination-query.dto.js';
import { ABooleano, Recortar } from '../../../common/utils/transformaciones.js';

const ROLES_FILTRO = [ROLES.SUPERUSUARIO, ROLES.ADMIN, ROLES.INSTRUCTOR, ROLES.EMPLEADO];

export class QueryEmpleadosDto extends PaginationQueryDto {
  //nombre, apellidos o numero de empleado
  @Recortar()
  @IsOptional()
  @IsString()
  @MaxLength(100)
  search?: string;

  //empresa, marca y sucursal vienen del selector de la barra superior; solo reducen el alcance
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'La empresa no es válida.' })
  empresaId?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'La marca no es válida.' })
  marcaId?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'La sucursal no es válida.' })
  sucursalId?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'El área no es válida.' })
  areaId?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'El puesto no es válido.' })
  puestoId?: number;

  @IsOptional()
  @IsIn(ROLES_FILTRO, { message: 'El rol no es válido.' })
  rol?: Rol;

  @ABooleano()
  @IsOptional()
  @IsBoolean({ message: 'activo debe ser true o false' })
  activo?: boolean;
}
