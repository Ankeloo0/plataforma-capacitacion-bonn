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

//el avance del empleado; la vista previa no lo lleva
export interface AvanceCabecera {
  porcentaje: number;
  //"3 de 5 materiales · vas en el 1.4"
  texto: string;
}

// El curso en la tarjeta azul noche de la columna de temas; mientras carga, la forma de sus datos
export function CabeceraCurso({ curso, temas, avance }: { curso: DatosCabecera | null | undefined; temas: Tema[]; avance?: AvanceCabecera }) {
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
      {(curso.esObligatorio || curso.fechaLimite) && (
        <div className={styles.chips}>
          {curso.esObligatorio && (
            <span className={styles.obligatorio}>
              <CircleDot size={14} strokeWidth={2} aria-hidden="true" />
              Obligatorio
            </span>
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
      {curso.descripcion && <p className={styles.descripcion}>{curso.descripcion}</p>}
      {avance && <TuAvance avance={avance} />}
    </header>
  );
}

//la barra es decorativa: el porcentaje y la barra de arriba ya lo anuncian
function TuAvance({ avance }: { avance: AvanceCabecera }) {
  const porcentaje = Math.min(100, Math.max(0, Math.round(avance.porcentaje)));
  return (
    <div className={styles.avance}>
      <p className={styles.avanceFila}>
        <span>Tu avance</span>
        <span className={`${styles.avanceCifra} cifras-tabulares`}>{porcentaje} %</span>
      </p>
      <div className={styles.avanceBarra} aria-hidden="true">
        <span style={{ width: `${porcentaje}%` }} />
      </div>
      <p className={`${styles.avanceTexto} cifras-tabulares`}>{avance.texto}</p>
    </div>
  );
}
