import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, ArrayUnique, IsArray, IsBoolean, IsIn, IsInt, IsOptional, IsString, IsUUID, Max, MaxLength, Min } from 'class-validator';
import { PaginationQueryDto } from '../../../common/dto/pagination-query.dto.js';
import { Recortar } from '../../../common/utils/transformaciones.js';
import { TIPOS_DESTINO, type TipoDestino } from '../entities/curso-destino.entity.js';

const ID_INVALIDO = { message: 'El identificador no es válido.' };

export const PLAZOS_EXISTENTES = { CONSERVAR: 'CONSERVAR', CAMBIAR: 'CAMBIAR', IGUALAR: 'IGUALAR' } as const;
export type PlazoExistente = (typeof PLAZOS_EXISTENTES)[keyof typeof PLAZOS_EXISTENTES];

//ids de SAB. Cada tipo usa solo su dato (EMPRESA -> empresaId..., EMPLEADO -> sabUsuarioId), el servicio revisa la combinacion.
//area o puesto filtran cualquier tipo menos EMPLEADO
export class CrearDestinoDto {
  @IsIn(Object.values(TIPOS_DESTINO), { message: 'Elige a quién va dirigido el curso.' })
  tipo: TipoDestino;

  @IsOptional()
  @Type(() => Number)
  @IsInt(ID_INVALIDO)
  empresaId?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt(ID_INVALIDO)
  marcaId?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt(ID_INVALIDO)
  sucursalId?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt(ID_INVALIDO)
  sabUsuarioId?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt(ID_INVALIDO)
  areaId?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt(ID_INVALIDO)
  puestoId?: number;

  //contados desde que cada empleado recibe el curso; sin dias el destino no da plazo
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'Los días para completar deben ser un número entero.' })
  @Min(1, { message: 'Los días para completar van de 1 a 999.' })
  @Max(999, { message: 'Los días para completar van de 1 a 999.' })
  diasParaCompletar?: number | null;

  //si sus dias cambian el plazo de quien ya tiene el curso: conservar su fecha, darle los dias desde hoy,
  //o ademas dejar con esos dias a los destinos que chocan y a todos sus empleados
  @IsOptional()
  @IsIn(Object.values(PLAZOS_EXISTENTES), { message: 'Elige qué fecha límite deben tener quienes ya tienen el curso.' })
  plazoExistente?: PlazoExistente;
}

//editar es volver a mandar el destino completo; si con el cambio algunos empleados dejan de recibir el curso,
//se pide confirmarlo
export class EditarDestinoDto extends CrearDestinoDto {
  @IsOptional()
  @IsBoolean({ message: 'Indica si confirmas que algunos empleados dejan de recibir el curso.' })
  confirmarSalida?: boolean;
}

export class QueryAsignadosDto extends PaginationQueryDto {
  //busca en el nombre y el numero de empleado
  @Recortar()
  @IsOptional()
  @IsString()
  @MaxLength(100)
  search?: string;
}

//asignar desde el empleado: un destino EMPLEADO por curso. Los dias valen para los cursos
//sin fecha limite fija, los que la tienen conservan su fecha
export class AsignarCursosDto {
  @IsArray({ message: 'Elige al menos un curso.' })
  @ArrayMinSize(1, { message: 'Elige al menos un curso.' })
  @ArrayMaxSize(50, { message: 'Asigna hasta 50 cursos a la vez.' })
  @ArrayUnique({ message: 'Un curso viene repetido.' })
  @IsUUID('all', { each: true, ...ID_INVALIDO })
  cursoIds: string[];

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'Los días para completar deben ser un número entero.' })
  @Min(1, { message: 'Los días para completar van de 1 a 999.' })
  @Max(999, { message: 'Los días para completar van de 1 a 999.' })
  diasParaCompletar?: number | null;
}

export class QueryCursosAsignablesDto extends PaginationQueryDto {
  //busca en el titulo
  @Recortar()
  @IsOptional()
  @IsString()
  @MaxLength(150)
  search?: string;
}
