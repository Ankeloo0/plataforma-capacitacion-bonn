import { useCallback } from 'react';
import { useConsulta } from '../../../hooks/useConsulta';
import { dashboardService, type ConsultaDashboard } from '../services/dashboard.service';
import type { FilaDesglose, NivelDesglose } from '../types/dashboard.types';
import { siguienteNivel, type Elegido } from '../utils/desglose';

export interface Desglose {
  //null: un puesto elegido, ya no hay desglose
  nivel: NivelDesglose | null;
  filas: FilaDesglose[];
  //los niveles de un solo grupo que se pasaron de largo, para elegirlos tambien al bajar
  saltados: Elegido[];
}

//pide el nivel que toca; si trae un solo grupo, pide el siguiente (una empresa con una sucursal pasa a sus areas).
//sin "activo" no pide nada: la pestaña de actividad no muestra el desglose
export function useDesglose(consulta: ConsultaDashboard, inicial: NivelDesglose | null, activo: boolean) {
  return useConsulta(
    useCallback(async (): Promise<Desglose | null> => {
      if (!activo) return null;
      if (!inicial) return { nivel: null, filas: [], saltados: [] };
      let nivel = inicial;
      let filas = await dashboardService.desglose(nivel, consulta);
      const saltados: Elegido[] = [];
      for (let siguiente = siguienteNivel(nivel); filas.length === 1 && siguiente; siguiente = siguienteNivel(nivel)) {
        saltados.push({ nivel, id: filas[0].id, nombre: filas[0].nombre });
        nivel = siguiente;
        filas = await dashboardService.desglose(nivel, consulta);
      }
      return { nivel, filas, saltados };
    }, [consulta, inicial, activo]),
  );
}
