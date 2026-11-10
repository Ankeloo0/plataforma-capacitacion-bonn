import type { EvaluacionVisor } from '../components/FilaEvaluacion';

// El avance del empleado; sin el (vista previa) todos los temas estan abiertos y no se registra nada
export interface ProgresoVisor {
  // por id de tema
  estados: Record<string, 'COMPLETADO' | 'DISPONIBLE' | 'BLOQUEADO'>;
  completados: Set<string>;
  //se abren al completar los anteriores de su tema
  bloqueados: Set<string>;
  alAbrir: (materialId: string) => void;
  //true si se guardo
  alCompletar: (materialId: string) => Promise<boolean>;
  //el segundo donde se quedo en un video, para continuar desde ahi
  posicionDe: (materialId: string) => number | null;
  alGuardarPosicion: (materialId: string, segundos: number) => void;
  //quien entra como el empleado ve su avance, pero no lo cambia
  soloLectura?: boolean;
}

export interface EvaluacionesVisor {
  //por id de tema
  deTema: Record<string, EvaluacionVisor>;
  final: EvaluacionVisor | null;
}
