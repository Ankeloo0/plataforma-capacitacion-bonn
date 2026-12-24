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

//en plural, para la paginacion: "de 12 sucursales"
export const PLURAL_NIVEL: Record<NivelDesglose, string> = {
  empresa: 'empresas',
  marca: 'marcas',
  sucursal: 'sucursales',
  area: 'áreas',
  puesto: 'puestos',
};

//el dashboard pagina sus listas de 5 en 5 por omision
export const LIMITES_DASHBOARD = [5, 10, 20, 50];

//encabezado de la columna del eje en tablas y graficas
export const EJE_NIVEL: Record<NivelDesglose, string> = {
  empresa: 'Empresa',
  marca: 'Marca',
  sucursal: 'Sucursal',
  area: 'Área',
  puesto: 'Puesto',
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

export interface Elegido {
  nivel: NivelDesglose;
  id: number;
  nombre: string;
}

export interface CambiosAlBajar {
  seleccion?: Seleccion;
  filtros?: { areaId?: string; puestoId?: string };
}

//bajar desde estos niveles elige en el selector de arriba
const SELECCION_DE = { empresa: 'EMPRESA', marca: 'MARCA', sucursal: 'SUCURSAL' } as const;

//lo que cambia al bajar: el grupo tocado y, antes, los niveles de un solo grupo que se saltaron (de grueso a fino)
export function cambiosAlBajar(elegidos: Elegido[]): CambiosAlBajar {
  const cambios: CambiosAlBajar = {};
  for (const { nivel, id, nombre } of elegidos) {
    if (nivel === 'area') cambios.filtros = { areaId: String(id), puestoId: '' };
    else if (nivel === 'puesto') cambios.filtros = { ...cambios.filtros, puestoId: String(id) };
    else cambios.seleccion = { tipo: SELECCION_DE[nivel], id, nombre };
  }
  return cambios;
}
