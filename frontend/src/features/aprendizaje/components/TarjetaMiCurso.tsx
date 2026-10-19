import { ArrowRight, CalendarClock, CalendarX, CircleDashed, CircleDot, Clock, Layers } from 'lucide-react';
import { Link } from 'react-router';
import { Chip } from '../../../components/ui/Chip';
import { fecha, fechaDia } from '../../../utils/formato';
import { PortadaCurso } from '../../cursos/components/PortadaCurso';
import { duracion } from '../../cursos/utils/curso';
import type { MiCurso } from '../types/aprendizaje.types';
import styles from './TarjetaMiCurso.module.css';

// Tarjeta del catalogo del empleado. Toda la tarjeta es un solo enlace al curso:
// el texto visible del enlace es la accion del pie.
export function TarjetaMiCurso({ curso }: { curso: MiCurso }) {
  const vencido = curso.estado === 'VENCIDO';

  return (
    <article className={styles.tarjeta}>
      <div className={styles.cabecera}>
        <PortadaCurso src={curso.portadaUrl} titulo={curso.titulo} />
        {(curso.esObligatorio || curso.fechaLimite) && (
          <div className={styles.chips}>
            {curso.esObligatorio && (
              <Chip tono="marca" icono={CircleDot}>
                Obligatorio
              </Chip>
            )}
            {curso.fechaLimite && (
              <Chip tono={vencido ? 'critico' : 'neutro'} icono={vencido ? CalendarX : CalendarClock}>
                <span className="cifras-tabulares">
                  {vencido ? 'Venció el' : 'Vence'} {fechaDia(curso.fechaLimite)}
                </span>
              </Chip>
            )}
          </div>
        )}
      </div>

      <div className={styles.cuerpo}>
        <h3 className={styles.titulo}>{curso.titulo}</h3>
        <div className={styles.datos}>
          <span className={`${styles.dato} cifras-tabulares`}>
            <Layers size={16} strokeWidth={1.75} aria-hidden="true" />
            {curso.temas === 1 ? '1 tema' : `${curso.temas} temas`}
          </span>
          <span className={styles.dato}>
            <Clock size={16} strokeWidth={1.75} aria-hidden="true" />
            {curso.duracionHoras > 0 ? <span className="cifras-tabulares">{duracion(curso.duracionHoras)}</span> : 'Sin duración'}
          </span>
          {vencido ? (
            <Chip tono="critico" icono={CalendarX}>
              Vencido
            </Chip>
          ) : (
            <Chip icono={CircleDashed}>Sin iniciar</Chip>
          )}
        </div>
      </div>

      <div className={styles.pie}>
        <span className={`${styles.secundario} cifras-tabulares`}>{curso.asignadoEn ? `Asignado el ${fecha(curso.asignadoEn)}` : 'Asignado'}</span>
        <Link to={`/mis-cursos/${curso.id}`} className={styles.enlace} aria-label={`Iniciar ${curso.titulo}`}>
          Iniciar
          <ArrowRight size={18} strokeWidth={1.75} aria-hidden="true" />
        </Link>
      </div>
    </article>
  );
}
