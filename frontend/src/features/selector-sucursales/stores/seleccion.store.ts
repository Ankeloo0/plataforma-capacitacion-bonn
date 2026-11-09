import { create } from 'zustand';

//lo elegido en la barra superior: toda la plataforma (o todas mis sucursales), una empresa, una marca o una sucursal
export type Seleccion = { tipo: 'TODAS' } | { tipo: 'EMPRESA' | 'MARCA' | 'SUCURSAL'; id: string; nombre: string };

export const TODAS: Seleccion = { tipo: 'TODAS' };

interface SeleccionState {
  seleccion: Seleccion;
  elegir: (seleccion: Seleccion) => void;
}

//lo comparten la barra superior, empleados, certificados y el dashboard
export const useSeleccionStore = create<SeleccionState>((set) => ({
  seleccion: TODAS,
  elegir(seleccion) {
    set({ seleccion });
  },
}));
