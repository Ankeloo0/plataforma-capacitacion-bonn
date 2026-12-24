import { create } from 'zustand';
import { notificacionesService } from '../services/notificaciones.service';

interface NotificacionesState {
  noLeidas: number;
  actualizar: () => Promise<void>;
  fijar: (noLeidas: number) => void;
  //la pantalla desde la que se abrieron los avisos, para volver al cerrarlos
  desde: string | null;
  recordarDesde: (ruta: string | null) => void;
}

//el contador lo comparten la campana y la pagina de avisos
export const useNotificacionesStore = create<NotificacionesState>((set) => ({
  noLeidas: 0,

  //si falla se queda el numero anterior: el contador no debe interrumpir la pantalla
  async actualizar() {
    try {
      set({ noLeidas: await notificacionesService.noLeidas() });
    } catch {
      //se reintenta en la siguiente navegacion
    }
  },

  fijar(noLeidas) {
    set({ noLeidas });
  },

  desde: null,

  recordarDesde(ruta) {
    set({ desde: ruta });
  },
}));
