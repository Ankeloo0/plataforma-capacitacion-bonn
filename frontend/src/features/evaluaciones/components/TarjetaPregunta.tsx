import { Ban, Check } from 'lucide-react';
import { Chip } from '../../../components/ui/Chip';
import { MenuAcciones, type Accion } from '../../../components/ui/MenuAcciones';
import type { Pregunta } from '../types/evaluaciones.types';
import { TIPOS_PREGUNTA } from '../utils/evaluacion';
import styles from '../pages/EditorEvaluacionPage.module.css';

// Una pregunta del editor con sus opciones; la correcta se marca con palomita y texto
export function TarjetaPregunta({ pregunta, numero, acciones }: { pregunta: Pregunta; numero: number; acciones: Accion[] | null }) {
  const desactivada = pregunta.activo ? '' : styles.desactivada;
  return (
    <li className={styles.pregunta}>
      <div className={styles.cabecera}>
        <div className={`${styles.datosPregunta} ${desactivada}`}>
          <span className={`${styles.numero} cifras-tabulares`}>
            Pregunta {numero} · {TIPOS_PREGUNTA[pregunta.tipo].etiqueta}
          </span>
          <h2 className={styles.enunciado}>{pregunta.enunciado}</h2>
          {pregunta.enUso && <span className={styles.dato}>Ya salió en una evaluación presentada: para cambiarla, desactívala y crea una nueva.</span>}
        </div>
        {!pregunta.activo && <Chip icono={Ban}>Desactivada</Chip>}
        {acciones && <MenuAcciones etiqueta={`Acciones de la pregunta ${numero}`} acciones={acciones} />}
      </div>
      <ul className={`${styles.opciones} ${desactivada}`} aria-label={`Opciones de la pregunta ${numero}`}>
        {pregunta.opciones.map((opcion) => (
          <li key={opcion.id} className={`${styles.opcion} ${opcion.esCorrecta ? styles.correcta : ''}`}>
            <span className={styles.marca} aria-hidden="true">
              {opcion.esCorrecta && <Check size={16} strokeWidth={2} />}
            </span>
            <span>{opcion.texto}</span>
            {opcion.esCorrecta && <span className={styles.etiquetaCorrecta}>Correcta</span>}
          </li>
        ))}
      </ul>
    </li>
  );
}
