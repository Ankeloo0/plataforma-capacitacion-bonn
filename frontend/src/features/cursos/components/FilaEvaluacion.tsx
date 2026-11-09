import { CircleCheck, ClipboardCheck, Lock } from 'lucide-react';
import { Link } from 'react-router';
import { calificacion } from '../../evaluaciones/utils/evaluacion';
import type { EstadoEvaluacion } from '../../evaluaciones/types/intentos.types';
import styles from './VisorCurso.module.css';

export interface EvaluacionVisor {
  id: string;
  titulo: string;
  preguntas: number;
  tiempoLimiteMinutos: number | null;
  //sin estado (vista previa) se ve, pero no se presenta
  estado?: EstadoEvaluacion;
  calificacion?: number | null;
}

function dato(e: EvaluacionVisor): string {
  const base = [e.preguntas === 1 ? '1 pregunta' : `${e.preguntas} preguntas`, ...(e.tiempoLimiteMinutos ? [`${e.tiempoLimiteMinutos} min`] : [])].join(' · ');
  if (e.estado === 'APROBADA') return e.calificacion != null ? `Aprobada · ${calificacion(e.calificacion)}` : 'Aprobada';
  if (e.estado === 'EN_CURSO') return `En curso · ${base}`;
  if (e.estado === 'AGOTADA') return 'Sin intentos disponibles';
  return base;
}

//la evaluacion dentro de la lista de temas: bloqueada explica por que y no se abre
export function FilaEvaluacion({ evaluacion, motivoBloqueo, resaltada }: { evaluacion: EvaluacionVisor; motivoBloqueo: string; resaltada: boolean }) {
  const { estado, titulo } = evaluacion;
  const presentable = estado !== undefined && estado !== 'BLOQUEADA';

  return (
    <div className={`${styles.fila} ${resaltada ? styles.filaElegida : ''}`}>
      {estado === 'APROBADA' && <CircleCheck className={styles.hecho} size={16} strokeWidth={2} aria-hidden="true" />}
      {estado === 'BLOQUEADA' && <Lock className={styles.candado} size={14} strokeWidth={2} aria-hidden="true" />}
      {presentable ? (
        <Link to={`/evaluaciones/${evaluacion.id}`} className={styles.material} aria-current={resaltada ? 'true' : undefined}>
          <ClipboardCheck className={styles.iconoEvaluacion} size={16} strokeWidth={1.75} aria-hidden="true" />
          <span>{titulo}</span>
          {estado === 'APROBADA' && <span className="solo-lector"> (aprobada)</span>}
        </Link>
      ) : (
        <span className={styles.evaluacionCerrada} title={estado === 'BLOQUEADA' ? motivoBloqueo : undefined}>
          <ClipboardCheck className={styles.iconoEvaluacion} size={16} strokeWidth={1.75} aria-hidden="true" />
          <span>{titulo}</span>
          {estado === 'BLOQUEADA' && <span className="solo-lector"> (bloqueada: {motivoBloqueo})</span>}
        </span>
      )}
      <span className={`${styles.datoMaterial} cifras-tabulares`}>{dato(evaluacion)}</span>
    </div>
  );
}
