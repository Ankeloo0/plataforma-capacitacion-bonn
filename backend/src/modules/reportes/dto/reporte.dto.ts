import { IsBoolean, IsIn, IsOptional, IsString, IsUUID, MaxLength, MinLength } from 'class-validator';
import { ABooleano, Recortar } from '../../../common/utils/transformaciones.js';
import type { FiltroSucursales } from '../../../common/utils/filtro-sucursales.js';
import { DashboardFiltrosDto } from '../../dashboard/dto/dashboard.dto.js';

export const TIPOS_REPORTE = [
  'ejecutivo',
  'avance-empleados',
  'avance-areas',
  'evaluaciones',
  'cursos-completados',
  'pendientes',
  'certificados',
  'historial-empleado',
  'comparativo',
] as const;
export type TipoReporte = (typeof TIPOS_REPORTE)[number];

const FORMATOS = ['pdf', 'xlsx'] as const;
export type FormatoReporte = (typeof FORMATOS)[number];

const NIVELES_COMPARATIVO = ['empresa', 'marca', 'sucursal'] as const;
export type NivelComparativo = (typeof NIVELES_COMPARATIVO)[number];

export class ReporteParamDto {
  @IsIn(TIPOS_REPORTE, { message: 'El reporte no existe.' })
  tipo: TipoReporte;
}

//los filtros del dashboard y lo propio de algunos reportes
export class ReporteQueryDto extends DashboardFiltrosDto {
  @IsIn(FORMATOS, { message: 'El formato debe ser pdf o xlsx.' })
  formato: FormatoReporte;

  //solo en resultados de evaluaciones y certificados: los demas son a hoy y una baja ya no tiene cursos
  @ABooleano()
  @IsOptional()
  @IsBoolean({ message: 'incluirBajas debe ser true o false' })
  incluirBajas?: boolean;

  //el historial es de un empleado
  @IsOptional()
  @IsUUID('all', { message: 'El empleado no es válido.' })
  empleadoId?: string;

  //el comparativo: entre empresas, entre marcas o entre sucursales
  @IsOptional()
  @IsIn(NIVELES_COMPARATIVO, { message: 'El nivel del comparativo no es válido.' })
  nivel?: NivelComparativo;
}

//buscar al empleado del historial: tambien los dados de baja
export class BuscarEmpleadoDto implements FiltroSucursales {
  @Recortar()
  @IsString({ message: 'Escribe un nombre o un número de empleado.' })
  @MinLength(2, { message: 'Escribe al menos 2 letras.' })
  @MaxLength(100, { message: 'La búsqueda no puede tener más de 100 caracteres.' })
  buscar: string;

  @IsOptional()
  @IsUUID('all', { message: 'La empresa no es válida.' })
  empresaId?: string;

  @IsOptional()
  @IsUUID('all', { message: 'La marca no es válida.' })
  marcaId?: string;

  @IsOptional()
  @IsUUID('all', { message: 'La sucursal no es válida.' })
  sucursalId?: string;
}

export class EmpleadoEncontradoDto {
  id: string;
  numero: string | null;
  nombre: string;
  sucursal: string;
  activo: boolean;
}

//lo que reciben el pdf y el excel: los mismos datos, cada uno los dibuja a su manera
export type Celda = string | number | null;

export interface Columna {
  titulo: string;
  //numero y porcentaje se alinean a la derecha; fecha llega como AAAA-MM-DD
  tipo?: 'texto' | 'numero' | 'porcentaje' | 'fecha';
}

export interface SeccionTabla {
  tipo: 'tabla';
  titulo?: string;
  columnas: Columna[];
  filas: Celda[][];
  vacio: string;
}

//pares etiqueta y valor, como los indicadores del dashboard o los datos de un empleado
export interface SeccionDatos {
  tipo: 'datos';
  titulo?: string;
  datos: [etiqueta: string, valor: string][];
}

export type SeccionReporte = SeccionTabla | SeccionDatos;

export interface EncabezadoReporte {
  generadoEn: Date;
  generadoPor: string;
  filtros: [etiqueta: string, valor: string][];
  empresas: string[];
  marcas: string[];
  sucursales: string[];
}

export interface Reporte {
  titulo: string;
  //sin extension
  nombreArchivo: string;
  encabezado: EncabezadoReporte;
  secciones: SeccionReporte[];
}
