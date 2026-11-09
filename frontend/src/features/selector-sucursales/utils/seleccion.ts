import type { Seleccion } from '../stores/seleccion.store';

export interface FiltroSucursales {
  empresaId?: string;
  marcaId?: string;
  sucursalId?: string;
}

//los parametros que entiende la api
export function filtroDeSeleccion(seleccion: Seleccion): FiltroSucursales {
  if (seleccion.tipo === 'EMPRESA') return { empresaId: seleccion.id };
  if (seleccion.tipo === 'MARCA') return { marcaId: seleccion.id };
  if (seleccion.tipo === 'SUCURSAL') return { sucursalId: seleccion.id };
  return {};
}

//valor del <select>: "EMPRESA:<id>"; vacio es todas
export function valorDeSeleccion(seleccion: Seleccion): string {
  return seleccion.tipo === 'TODAS' ? '' : `${seleccion.tipo}:${seleccion.id}`;
}
