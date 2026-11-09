import { ArrowRight, CalendarClock, CalendarX, CircleDot, Clock, Layers } from 'lucide-react';
import { Link } from 'react-router';
import { BarraAvance } from '../../../components/ui/BarraAvance';
import { Chip } from '../../../components/ui/Chip';
import { fechaDia } from '../../../utils/formato';
import { PortadaCurso } from '../../cursos/components/PortadaCurso';
import { duracion } from '../../cursos/utils/curso';
import type { MiCurso } from '../types/aprendizaje.types';
import { accionDelCurso, ESTADO_MI_CURSO, fechaLimiteVigente, resumenDelCurso } from '../utils/miCurso';
import styles from './TarjetaMiCurso.module.css';

// Tarjeta del catalogo del empleado. Toda la tarjeta es un solo enlace al curso:
// el texto visible del enlace es la accion del pie.
export function TarjetaMiCurso({ curso }: { curso: MiCurso }) {
  const vencido = curso.estado === 'VENCIDO';
  const completado = curso.estado === 'COMPLETADO';
  const accion = accionDelCurso(curso);
  const fechaLimite = fechaLimiteVigente(curso);

  return (
    <article className={styles.tarjeta}>
      <div className={styles.cabecera}>
        <PortadaCurso src={curso.portadaUrl} titulo={curso.titulo} />
        {(curso.esObligatorio || fechaLimite) && (
          <div className={styles.chips}>
            {curso.esObligatorio && (
              <Chip tono="marca" icono={CircleDot}>
                Obligatorio
              </Chip>
            )}
            {fechaLimite && (
              <Chip tono={vencido ? 'critico' : 'neutro'} icono={vencido ? CalendarX : CalendarClock}>
                <span className="cifras-tabulares">
                  {vencido ? 'Venció el' : 'Vence'} {fechaDia(fechaLimite)}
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
          <EstadoCurso curso={curso} />
        </div>
        {curso.avance > 0 && !completado && <BarraAvance valor={curso.avance} etiqueta={`Avance de ${curso.titulo}`} />}
      </div>

      <div className={styles.pie}>
        <span className={`${styles.secundario} cifras-tabulares`}>
          {resumenDelCurso(curso)}
        </span>
        <Link to={`/mis-cursos/${curso.id}`} className={styles.enlace} aria-label={`${accion} ${curso.titulo}`}>
          {accion}
          <ArrowRight size={18} strokeWidth={1.75} aria-hidden="true" />
        </Link>
      </div>
    </article>
  );
}

function EstadoCurso({ curso }: { curso: MiCurso }) {
  const { etiqueta, tono, icono } = ESTADO_MI_CURSO[curso.estado];
  return (
    <Chip tono={tono} icono={icono}>
      {curso.estado === 'EN_PROCESO' ? <span className="cifras-tabulares">{`${etiqueta} · ${curso.avance} %`}</span> : etiqueta}
    </Chip>
  );
}
