import { Award, CircleAlert, Plus } from 'lucide-react';
import { Link } from 'react-router';
import { Button } from '../../../components/ui/Button';
import { Chip } from '../../../components/ui/Chip';
import type { EvaluacionResumen } from '../types/evaluaciones.types';
import { faltante, resumenEvaluacion } from '../utils/evaluacion';
import styles from './EvaluacionFinal.module.css';

// Cierre del plan de estudios: la evaluacion final, obligatoria para publicar
export function EvaluacionFinal({
  evaluacion,
  editable,
  alCrear,
}: {
  evaluacion: EvaluacionResumen | undefined;
  editable: boolean;
  alCrear: () => void;
}) {
  const pendiente = evaluacion ? faltante(evaluacion) : 'Falta para publicar';

  return (
    <section className={styles.final} aria-labelledby="titulo-evaluacion-final">
      <Award className={styles.icono} size={24} strokeWidth={1.75} aria-hidden="true" />
      <div className={styles.datos}>
        <h2 id="titulo-evaluacion-final" className={styles.titulo}>
          {evaluacion ? (
            <Link className={styles.enlace} to={`/cursos/${evaluacion.cursoId}/evaluaciones/${evaluacion.id}`}>
              {evaluacion.titulo}
            </Link>
          ) : (
            'Evaluación final'
          )}
        </h2>
        <p className={`${styles.detalle} cifras-tabulares`}>
          {evaluacion
            ? `Evaluación final · ${resumenEvaluacion(evaluacion)}`
            : 'El curso la necesita para publicarse. Al aprobarla, con todos los materiales completados, el empleado recibe su certificado.'}
        </p>
      </div>
      {pendiente && (
        <Chip tono="aviso" icono={CircleAlert}>
          {pendiente}
        </Chip>
      )}
      {!evaluacion && editable && (
        <Button variante="secundario" icono={Plus} onClick={alCrear}>
          Crear evaluación final
        </Button>
      )}
    </section>
  );
}
