import type { Alcance } from '../interfaces/usuario-sesion.interface.js';

//lo que se elige en el selector de la barra superior: una empresa, una marca o una sucursal
export interface FiltroSucursales {
  empresaId?: string;
  marcaId?: string;
  sucursalId?: string;
}

//condicion sql para `columna` (un id de sucursal): las del alcance que pasan el filtro.
//el filtro solo reduce el alcance, nunca lo amplia. agrega sus valores a `params`
export function condicionSucursales(columna: string, filtro: FiltroSucursales, alcance: Alcance, params: unknown[]): string {
  const condiciones: string[] = [];
  if (!alcance.sinLimite) {
    params.push(alcance.sucursalIds);
    condiciones.push(`sf.id = ANY($${params.length}::uuid[])`);
  }
  for (const [valor, campo] of [
    [filtro.empresaId, 'sf.empresa_id'],
    [filtro.marcaId, 'sf.marca_id'],
    [filtro.sucursalId, 'sf.id'],
  ] as const) {
    if (!valor) continue;
    params.push(valor);
    condiciones.push(`${campo} = $${params.length}`);
  }
  if (!condiciones.length) return 'true';
  return `${columna} IN (SELECT sf.id FROM sucursales sf WHERE ${condiciones.join(' AND ')})`;
}
