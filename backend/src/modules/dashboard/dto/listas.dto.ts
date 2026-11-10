import { IsIn } from 'class-validator';

export const LISTAS = ['por-vencer', 'rezagados', 'menor-finalizacion', 'abandono', 'reprobacion', 'consultados', 'mayor-avance'] as const;
export type TipoLista = (typeof LISTAS)[number];

export class ListaParamDto {
  @IsIn(LISTAS, { message: 'La lista no existe.' })
  tipo: TipoLista;
}
