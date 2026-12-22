import type { Seleccion } from '../stores/seleccion.store';

export interface FiltroSucursales {
  empresaId?: number;
  marcaId?: number;
  sucursalId?: number;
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

//las pantallas que filtran con el selector; en las demas no se muestra, porque no haria nada.
//el dashboard vive en /panel solo con "Ver reportes" (sin el permiso, /panel es el inicio)
export function aplicaAlcance(ruta: string, conDashboard: boolean): boolean {
  if (ruta === '/empleados' || ruta === '/certificados' || ruta === '/reportes') return true;
  return ruta === '/panel' && conDashboard;
}
