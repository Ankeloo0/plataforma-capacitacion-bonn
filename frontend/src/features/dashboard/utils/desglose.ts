import type { Seleccion } from '../../selector-sucursales/stores/seleccion.store';
import type { NivelDesglose } from '../types/dashboard.types';

//como se nombra cada nivel en los titulos: "Cumplimiento de obligatorios por empresa"
export const NOMBRE_NIVEL: Record<NivelDesglose, string> = {
  empresa: 'empresa',
  marca: 'marca',
  sucursal: 'sucursal',
  area: 'área',
  puesto: 'puesto',
};

export interface Contexto {
  seleccion: Seleccion;
  areaId: string;
  puestoId: string;
  esSuperusuario: boolean;
  //el administrador con una sola sucursal empieza en sus areas
  sucursalesDelAdmin: number;
  por: 'empresa' | 'marca';
}

//el nivel que toca con lo elegido; un puesto ya no tiene desglose
export function nivelDe({ seleccion, areaId, puestoId, esSuperusuario, sucursalesDelAdmin, por }: Contexto): NivelDesglose | null {
  if (puestoId) return null;
  if (areaId) return 'puesto';
  if (seleccion.tipo === 'SUCURSAL') return 'area';
  if (seleccion.tipo !== 'TODAS') return 'sucursal';
  if (esSuperusuario) return por;
  return sucursalesDelAdmin > 1 ? 'sucursal' : 'area';
}

//si un nivel trae un solo grupo, se pasa al siguiente
export function siguienteNivel(nivel: NivelDesglose): NivelDesglose | null {
  if (nivel === 'empresa' || nivel === 'marca') return 'sucursal';
  if (nivel === 'sucursal') return 'area';
  if (nivel === 'area') return 'puesto';
  return null;
}
