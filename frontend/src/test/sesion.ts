import { useAuthStore } from '../features/auth/stores/auth.store';
import type { Perfil } from '../features/auth/types/auth.types';

export const SUCURSAL_CENTRO = {
  id: 1,
  nombre: 'Sucursal Centro',
  empresa: { id: 1, nombre: 'Grupo Centro' },
  marca: { id: 1, nombre: 'Volkswagen' },
};

//donde trabaja, aparte de las que opera
export const SUCURSAL_MATRIZ = {
  id: 2,
  nombre: 'Sucursal Matriz',
  empresa: { id: 1, nombre: 'Grupo Centro' },
  marca: { id: 1, nombre: 'Volkswagen' },
};

export function perfil(datos: Partial<Perfil> = {}): Perfil {
  return {
    id: 'u1',
    sabUsuarioId: 501,
    numeroEmpleado: '100',
    rol: 'ADMIN',
    nombres: 'Juan',
    apellidoPaterno: 'Pérez',
    apellidoMaterno: null,
    fotoUrl: null,
    ultimoAccesoEn: null,
    permisos: [],
    sucursales: [SUCURSAL_CENTRO],
    sucursal: SUCURSAL_MATRIZ,
    fechaIngreso: '2024-01-15',
    puesto: null,
    area: null,
    entradoPor: null,
    ...datos,
  };
}

export function conSesion(datos: Partial<Perfil> = {}): void {
  useAuthStore.setState({ usuario: perfil(datos), estado: 'con-sesion' });
}

export function sinSesion(): void {
  useAuthStore.setState({ usuario: null, estado: 'sin-sesion' });
}
