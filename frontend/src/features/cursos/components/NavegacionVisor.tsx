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
  materialAnterior: Material | null;
  siguiente: Posicion | null;
  materialSiguiente: Material | null;
  //la evaluacion que toca al terminar el tema o el curso; reemplaza al siguiente material
  evaluacionSiguiente: EvaluacionVisor | null;
  siguienteBloqueado: boolean;
  hayMaterial: boolean;
  alIr: (posicion: Posicion) => void;
}

// Pie del visor: material anterior y lo que sigue
export function NavegacionVisor({ anterior, materialAnterior, siguiente, materialSiguiente, evaluacionSiguiente, siguienteBloqueado, hayMaterial, alIr }: NavegacionVisorProps) {
  return (
    <footer className={styles.navegacion}>
      {anterior && materialAnterior && (
        <button type="button" className={styles.anterior} onClick={() => alIr(anterior)}>
          <ArrowLeft size={20} strokeWidth={1.75} aria-hidden="true" />
          <span className={styles.botonTitulo}>Anterior: {materialAnterior.titulo}</span>
        </button>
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

function LoQueSigue({ siguiente, materialSiguiente, evaluacionSiguiente, siguienteBloqueado, hayMaterial, alIr }: Omit<NavegacionVisorProps, 'anterior' | 'materialAnterior'>) {
  const navigate = useNavigate();

  if (evaluacionSiguiente) {
    return (
      <Button onClick={() => void navigate(`/evaluaciones/${evaluacionSiguiente.id}`)} className={styles.botonSiguiente}>
        <TextosSiguiente
          texto={`${evaluacionSiguiente.estado === 'EN_CURSO' ? 'Continuar evaluación' : 'Ir a la evaluación'}: ${evaluacionSiguiente.titulo}`}
        />
      </Button>
    );
  }

  if (siguiente && materialSiguiente) {
    return (
      <Button onClick={() => alIr(siguiente)} className={styles.botonSiguiente} disabled={siguienteBloqueado} motivoDeshabilitado={COMO_SE_COMPLETA_SIGUIENTE}>
        <TextosSiguiente texto={`Siguiente: ${materialSiguiente.titulo}`} />
      </Button>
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

//la accion y a donde lleva, en una linea
function TextosSiguiente({ texto }: { texto: string }) {
  return (
    <>
      <span className={styles.botonTitulo}>{texto}</span>
      <ArrowRight size={20} strokeWidth={1.75} aria-hidden="true" />
    </>
  );
}
