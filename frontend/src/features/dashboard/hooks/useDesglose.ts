import { useCallback } from 'react';
import { useConsulta } from '../../../hooks/useConsulta';
import { dashboardService, type ConsultaDashboard } from '../services/dashboard.service';
import type { FilaDesglose, NivelDesglose } from '../types/dashboard.types';
import { siguienteNivel } from '../utils/desglose';

export interface Desglose {
  //null: un puesto elegido, ya no hay desglose
  nivel: NivelDesglose | null;
  filas: FilaDesglose[];
}

//pide el nivel que toca; si trae un solo grupo, pide el siguiente (una empresa con una sucursal pasa a sus areas)
export function useDesglose(consulta: ConsultaDashboard, inicial: NivelDesglose | null) {
  return useConsulta(
    useCallback(async (): Promise<Desglose> => {
      if (!inicial) return { nivel: null, filas: [] };
      let nivel = inicial;
      let filas = await dashboardService.desglose(nivel, consulta);
      for (let siguiente = siguienteNivel(nivel); filas.length === 1 && siguiente; siguiente = siguienteNivel(nivel)) {
        nivel = siguiente;
        filas = await dashboardService.desglose(nivel, consulta);
      }
      return { nivel, filas };
    }, [consulta, inicial]),
  );
}
