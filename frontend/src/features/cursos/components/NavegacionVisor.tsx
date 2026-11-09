import { ArrowLeft, ArrowRight, CircleCheck } from 'lucide-react';
import { useNavigate } from 'react-router';
import { Button } from '../../../components/ui/Button';
import type { Material } from '../types/contenido.types';
import type { EvaluacionVisor } from './FilaEvaluacion';
import type { Posicion } from './ListaTemasVisor';
import styles from './VisorCurso.module.css';

const COMO_SE_COMPLETA_SIGUIENTE = 'Completa este material para continuar con el siguiente.';

interface NavegacionVisorProps {
  anterior: Posicion | null;
  siguiente: Posicion | null;
  materialSiguiente: Material | null;
  //la evaluacion que toca al terminar el tema o el curso; reemplaza al siguiente material
  evaluacionSiguiente: EvaluacionVisor | null;
  siguienteBloqueado: boolean;
  hayMaterial: boolean;
  alIr: (posicion: Posicion) => void;
}

// Pie del visor: material anterior y lo que sigue
export function NavegacionVisor({ anterior, siguiente, materialSiguiente, evaluacionSiguiente, siguienteBloqueado, hayMaterial, alIr }: NavegacionVisorProps) {
  return (
    <footer className={styles.navegacion}>
      {anterior && (
        <Button variante="texto" icono={ArrowLeft} onClick={() => alIr(anterior)}>
          Material anterior
        </Button>
      )}
      <LoQueSigue
        siguiente={siguiente}
        materialSiguiente={materialSiguiente}
        evaluacionSiguiente={evaluacionSiguiente}
        siguienteBloqueado={siguienteBloqueado}
        hayMaterial={hayMaterial}
        alIr={alIr}
      />
    </footer>
  );
}

function LoQueSigue({ siguiente, materialSiguiente, evaluacionSiguiente, siguienteBloqueado, hayMaterial, alIr }: Omit<NavegacionVisorProps, 'anterior'>) {
  const navigate = useNavigate();

  if (evaluacionSiguiente) {
    return (
      <div className={styles.siguiente}>
        <span className={styles.avance}>
          <span className={styles.avanceEtiqueta}>A continuación</span>
          <span className={styles.avanceTitulo}>{evaluacionSiguiente.titulo}</span>
        </span>
        <Button onClick={() => void navigate(`/evaluaciones/${evaluacionSiguiente.id}`)} className={styles.botonSiguiente}>
          {evaluacionSiguiente.estado === 'EN_CURSO' ? 'Continuar evaluación' : 'Ir a la evaluación'}
          <ArrowRight size={20} strokeWidth={1.75} aria-hidden="true" />
        </Button>
      </div>
    );
  }

  if (siguiente && materialSiguiente) {
    return (
      <div className={styles.siguiente}>
        <span className={styles.avance}>
          <span className={styles.avanceEtiqueta}>A continuación</span>
          <span className={`${styles.avanceTitulo} cifras-tabulares`}>
            {siguiente.tema + 1}.{siguiente.material + 1} {materialSiguiente.titulo}
          </span>
        </span>
        <Button onClick={() => alIr(siguiente)} className={styles.botonSiguiente} disabled={siguienteBloqueado} motivoDeshabilitado={COMO_SE_COMPLETA_SIGUIENTE}>
          Siguiente material
          <ArrowRight size={20} strokeWidth={1.75} aria-hidden="true" />
        </Button>
      </div>
    );
  }

  if (!hayMaterial) return null;
  return (
    <p className={styles.final}>
      <CircleCheck size={20} strokeWidth={1.75} aria-hidden="true" />
      Es el último material del curso.
    </p>
  );
}
