import { OmitType, PartialType } from '@nestjs/swagger';
import { IsBoolean, IsISO8601, IsOptional, IsString, IsUUID, Matches, MaxLength } from 'class-validator';
import { PaginationQueryDto } from '../../../common/dto/pagination-query.dto.js';
import { ABooleano, Recortar } from '../../../common/utils/transformaciones.js';
import { CrearCuentaDto } from '../../usuarios/dto/datos-cuenta.dto.js';

export class QueryEmpleadosDto extends PaginationQueryDto {
  // Nombre, apellidos o numero de empleado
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

export class CrearEmpleadoDto extends CrearCuentaDto {
  @IsUUID('all', { message: 'Elige la sucursal.' })
  sucursalId: string;

  @IsUUID('all', { message: 'Elige el puesto.' })
  puestoId: string;

  @IsISO8601({ strict: true }, { message: 'La fecha de ingreso no es válida.' })
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'La fecha de ingreso debe tener el formato AAAA-MM-DD.' })
  fechaIngreso: string;
}

// Datos, puesto y sucursal (traslado solo dentro de la misma empresa). La contrasena se
// restablece en /usuarios/:id/restablecer-password.
export class ActualizarEmpleadoDto extends PartialType(OmitType(CrearEmpleadoDto, ['passwordTemporal'] as const)) {}
