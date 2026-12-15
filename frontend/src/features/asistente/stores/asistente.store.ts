import { useEffect } from 'react';
import { useLocation } from 'react-router';
import { create } from 'zustand';
import { asistenteService } from '../services/asistente.service';

interface AsistenteState {
  disponible: boolean;
  actualizar: () => Promise<void>;
}

export const useAsistenteStore = create<AsistenteState>((set) => ({
  disponible: false,

  //si falla se queda como estaba: el menu no debe interrumpir la pantalla
  async actualizar() {
    try {
      set({ disponible: await asistenteService.disponible() });
    } catch {
      //se reintenta en la siguiente navegacion
    }
  },
}));

//para el menu: se pregunta al navegar, asi la opcion desaparece cuando lo apagan
export function useAsistenteDisponible(): boolean {
  const disponible = useAsistenteStore((s) => s.disponible);
  const actualizar = useAsistenteStore((s) => s.actualizar);
  const { pathname } = useLocation();

  useEffect(() => {
    void actualizar();
  }, [pathname, actualizar]);

  return disponible;
}
