import { IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';
import { PaginationQueryDto } from '../../../common/dto/pagination-query.dto.js';
import { Recortar } from '../../../common/utils/transformaciones.js';
import type { Certificado } from '../certificados.repository.js';

export class QueryCertificadosDto extends PaginationQueryDto {
  //busca en el folio, el empleado y el curso
  @Recortar()
  @IsOptional()
  @IsString()
  @MaxLength(150)
  search?: string;

  //del selector de la barra superior, por la sucursal actual del empleado
  @IsOptional()
  @IsUUID('all', { message: 'La empresa no es válida.' })
  empresaId?: string;

  @IsOptional()
  @IsUUID('all', { message: 'La marca no es válida.' })
  marcaId?: string;

  @IsOptional()
  @IsUUID('all', { message: 'La sucursal no es válida.' })
  sucursalId?: string;

  //los de una persona, en su ficha
  @IsOptional()
  @IsUUID('all', { message: 'El empleado no es válido.' })
  empleadoId?: string;
}

export class CertificadoResponseDto {
  id: string;
  folio: string;
  emitidoEn: string;
  empleado: string;
  empresa: string;
  sucursal: string;
  marca: string;
  curso: string;
  duracionHoras: number;
  calificacion: number;

  static desde(c: Certificado): CertificadoResponseDto {
    return {
      id: c.id,
      folio: c.folio,
      emitidoEn: new Date(c.emitidoEn).toISOString(),
      empleado: c.nombreEmpleado,
      empresa: c.nombreEmpresa,
      sucursal: c.nombreSucursal,
      marca: c.nombreMarca,
      curso: c.tituloCurso,
      duracionHoras: c.duracionHoras,
      calificacion: c.calificacionFinal,
    };
  }
}
