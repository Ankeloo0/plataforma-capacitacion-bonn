import { IsIn } from 'class-validator';
import { DashboardFiltrosDto, type Proporcion } from './dashboard.dto.js';

export const NIVELES = ['empresa', 'marca', 'sucursal', 'area', 'puesto'] as const;
export type NivelDesglose = (typeof NIVELES)[number];

export class DesgloseQueryDto extends DashboardFiltrosDto {
  @IsIn(NIVELES, { message: 'El nivel del desglose no es válido.' })
  nivel: NivelDesglose;
}

//indicadores de un grupo del nivel; el cliente calcula los porcentajes sobre los conteos
export class DesgloseDto {
  id: string;
  nombre: string;
  //a hoy
  cumplimientoObligatorios: Proporcion;
  vencidas: number;
  participacion: Proporcion;
  //del periodo
  certificados: number;
  horas: number;
  aprobacionPrimerIntento: Proporcion;
  promedioCalificacion: number | null;
  intentosCalificados: number;
}
