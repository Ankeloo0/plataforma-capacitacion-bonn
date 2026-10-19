import { CalendarClock, CalendarX, CircleDot, Clock, Layers } from 'lucide-react';
import { Chip } from '../../../components/ui/Chip';
import { Skeleton } from '../../../components/ui/Skeleton';
import { fechaDia } from '../../../utils/formato';
import type { Tema } from '../types/contenido.types';
import type { Curso } from '../types/cursos.types';
import { duracion } from '../utils/curso';
import styles from './CabeceraCurso.module.css';

export type DatosCabecera = Pick<Curso, 'titulo' | 'descripcion' | 'duracionHoras' | 'esObligatorio' | 'fechaLimite'> & {
  //la fecha limite ya paso
  vencido?: boolean;
};

// El curso en el panel azul de la columna de temas; mientras carga, la forma de sus datos
export function CabeceraCurso({ curso, temas }: { curso: DatosCabecera | null | undefined; temas: Tema[] }) {
  if (!curso) {
    return (
      <div className={styles.cargando} aria-busy="true" aria-label="Cargando curso">
        <Skeleton ancho={240} alto={32} />
        <Skeleton ancho={160} alto={20} />
      </div>
    );
  }
  const materiales = temas.reduce((total, t) => total + t.materiales.length, 0);

  return (
    <header className={styles.encabezado}>
      <h1 className={styles.titulo}>{curso.titulo}</h1>
      <p className={`${styles.resumen} cifras-tabulares`}>
        <span className={styles.dato}>
          <Layers size={16} strokeWidth={1.75} aria-hidden="true" />
          {temas.length === 1 ? '1 tema' : `${temas.length} temas`} · {materiales === 1 ? '1 material' : `${materiales} materiales`}
        </span>
        <span className={styles.dato}>
          <Clock size={16} strokeWidth={1.75} aria-hidden="true" />
          {curso.duracionHoras > 0 ? duracion(curso.duracionHoras) : 'Sin duración'}
        </span>
      </p>
      {(curso.esObligatorio || curso.fechaLimite) && (
        <div className={styles.chips}>
          {curso.esObligatorio && (
            <Chip tono="marca" icono={CircleDot}>
              Obligatorio
            </Chip>
          )}
          {curso.fechaLimite &&
            (curso.vencido ? (
              <Chip tono="critico" icono={CalendarX}>
                <span className="cifras-tabulares">Venció el {fechaDia(curso.fechaLimite)}</span>
              </Chip>
            ) : (
              <Chip icono={CalendarClock}>
                <span className="cifras-tabulares">Vence {fechaDia(curso.fechaLimite)}</span>
              </Chip>
            ))}
        </div>
      )}
      {curso.descripcion && <p className={styles.descripcion}>{curso.descripcion}</p>}
    </header>
  );
}
