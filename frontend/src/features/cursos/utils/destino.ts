import type { Destino, TipoDestino } from '../types/destinos.types';

export const TIPOS_DESTINO: Record<TipoDestino, string> = {
  TODOS: 'Todos los empleados',
  EMPRESA: 'Una empresa',
  MARCA: 'Una marca',
  SUCURSAL: 'Una sucursal',
  EMPLEADO: 'Un empleado',
};

// "Marca Volkswagen" y, debajo, "Puesto: Asesor de servicio"
export function describirDestino(d: Destino): { titulo: string; filtro: string | null } {
  return { titulo: tituloDestino(d), filtro: filtroDestino(d) };
}

// En una sola linea, para la columna "Por qué le llega"
export function destinoEnLinea(d: Destino): string {
  const filtro = filtroDestino(d);
  return filtro ? `${tituloDestino(d)} · ${filtro}` : tituloDestino(d);
}

function tituloDestino(d: Destino): string {
  if (d.tipo === 'EMPRESA') return `Empresa ${d.empresa?.nombre}`;
  if (d.tipo === 'MARCA') return `Marca ${d.marca?.nombre}`;
  if (d.tipo === 'SUCURSAL') return `${d.sucursal?.nombre} · ${d.sucursal?.empresa}`;
  if (d.tipo === 'EMPLEADO') return `${d.empleado?.nombre} · No. ${d.empleado?.numeroEmpleado}`;
  return 'Todos los empleados';
}

function filtroDestino(d: Destino): string | null {
  if (d.puesto) return `Puesto: ${d.puesto.nombre}`;
  if (d.area) return `Área: ${d.area.nombre}`;
  return null;
}

export function plazo(dias: number): string {
  return dias === 1 ? '1 día' : `${dias} días`;
}

// "2026-10-16" en la hora local, para comparar con las fechas sin hora de la API
export function hoy(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
