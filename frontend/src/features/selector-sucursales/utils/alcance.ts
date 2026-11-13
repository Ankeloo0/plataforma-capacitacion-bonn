import type { SucursalResumen } from '../../auth/types/auth.types';
import type { Seleccion } from '../stores/seleccion.store';
import { valorDeSeleccion } from './seleccion';

export type PestanaAlcance = 'EMPRESA' | 'MARCA' | 'SUCURSAL';

export interface OpcionAlcance {
  seleccion: Exclude<Seleccion, { tipo: 'TODAS' }>;
  valor: string;
  nombre: string;
  //lo que va en gris a la derecha: cuantas sucursales, o la marca de una sucursal
  detalle: string;
  //encabezado bajo el que va (la empresa de una sucursal)
  grupo?: string;
}

const porNombre = (a: { nombre: string }, b: { nombre: string }) => a.nombre.localeCompare(b.nombre, 'es');

function opcion(tipo: PestanaAlcance, id: string, nombre: string, detalle: string, grupo?: string): OpcionAlcance {
  const seleccion = { tipo, id, nombre };
  return { seleccion, valor: valorDeSeleccion(seleccion), nombre, detalle, grupo };
}

const sucursalesTexto = (n: number) => (n === 1 ? '1 sucursal' : `${n} sucursales`);

//las opciones de una pestana, en orden; las sucursales van por empresa
export function opcionesDe(sucursales: SucursalResumen[], pestana: PestanaAlcance): OpcionAlcance[] {
  if (pestana === 'SUCURSAL') {
    return sucursales
      .map((s) => opcion('SUCURSAL', s.id, s.nombre, s.marca.nombre, s.empresa.nombre))
      .sort((a, b) => a.grupo!.localeCompare(b.grupo!, 'es') || porNombre(a, b));
  }
  const grupos = new Map<string, { nombre: string; sucursales: number; empresas: Set<string> }>();
  for (const s of sucursales) {
    const { id, nombre } = pestana === 'EMPRESA' ? s.empresa : s.marca;
    const grupo = grupos.get(id) ?? { nombre, sucursales: 0, empresas: new Set<string>() };
    grupo.sucursales += 1;
    grupo.empresas.add(s.empresa.id);
    grupos.set(id, grupo);
  }
  return [...grupos]
    .map(([id, g]) => {
      const enEmpresas = pestana === 'MARCA' && g.empresas.size > 1 ? ` en ${g.empresas.size} empresas` : '';
      return opcion(pestana, id, g.nombre, sucursalesTexto(g.sucursales) + enEmpresas);
    })
    .sort(porNombre);
}

const normalizar = (texto: string) =>
  texto
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase();

//sin acentos ni mayusculas; una sucursal tambien se encuentra por su empresa o su marca
export function filtrarOpciones(opciones: OpcionAlcance[], texto: string): OpcionAlcance[] {
  const buscado = normalizar(texto.trim());
  if (!buscado) return opciones;
  return opciones.filter((o) => [o.nombre, o.grupo ?? '', o.detalle].some((campo) => normalizar(campo).includes(buscado)));
}

//el modal abre en la pestana de lo que esta elegido
export function pestanaDe(seleccion: Seleccion): PestanaAlcance {
  return seleccion.tipo === 'TODAS' ? 'EMPRESA' : seleccion.tipo;
}

//lo elegido sigue entre lo que se puede elegir (otra sesion o una sucursal que ya no le toca)
export function seleccionVigente(seleccion: Seleccion, sucursales: SucursalResumen[], conEmpresasYMarcas: boolean): boolean {
  if (seleccion.tipo === 'TODAS') return true;
  if (seleccion.tipo === 'SUCURSAL') return sucursales.some((s) => s.id === seleccion.id);
  if (!conEmpresasYMarcas) return false;
  return sucursales.some((s) => (seleccion.tipo === 'EMPRESA' ? s.empresa.id : s.marca.id) === seleccion.id);
}

//lo que dice el boton de la barra superior
export function nombreDeSeleccion(seleccion: Seleccion, conEmpresasYMarcas: boolean): string {
  if (seleccion.tipo !== 'TODAS') return seleccion.nombre;
  return conEmpresasYMarcas ? 'Toda la plataforma' : 'Todas mis sucursales';
}
