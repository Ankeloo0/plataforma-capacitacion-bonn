import { ArrowRight, CalendarClock, CalendarX, Circle, CircleAlert, CircleCheck, CircleDashed, CircleDot, Clock, Layers } from 'lucide-react';
import { Link } from 'react-router';
import { BarraAvance } from '../../../components/ui/BarraAvance';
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
  const iniciado = curso.avance > 0;
  const pendientes = curso.temas - curso.temasCompletados;
  const completado = curso.estado === 'COMPLETADO';
  const accion = completado ? 'Ver curso' : iniciado ? 'Continuar' : 'Iniciar';
  //ya no le corre el plazo
  const fechaLimite = completado ? null : curso.fechaLimite;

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
        {iniciado && !completado && <BarraAvance valor={curso.avance} etiqueta={`Avance de ${curso.titulo}`} />}
      </div>

      <div className={styles.pie}>
        <span className={`${styles.secundario} cifras-tabulares`}>
          {completado
            ? 'Certificado en Mis certificados'
            : iniciado
              ? pendientes === 0
                ? 'Todos los temas completados'
                : `${pendientes} de ${curso.temas} ${curso.temas === 1 ? 'tema pendiente' : 'temas pendientes'}`
              : curso.asignadoEn
                ? `Asignado el ${fecha(curso.asignadoEn)}`
                : 'Asignado'}
        </span>
        <Link to={`/mis-cursos/${curso.id}`} className={styles.enlace} aria-label={`${accion} ${curso.titulo}`}>
          {accion}
          <ArrowRight size={18} strokeWidth={1.75} aria-hidden="true" />
        </Link>
      </div>
    </article>
  );
}

//el mismo estado en tarjetas, tablas y fichas
function EstadoCurso({ curso }: { curso: MiCurso }) {
  if (curso.estado === 'COMPLETADO') {
    return (
      <Chip tono="exito" icono={CircleCheck}>
        Completado
      </Chip>
    );
  }
  if (curso.estado === 'VENCIDO') {
    return (
      <Chip tono="critico" icono={CircleAlert}>
        Vencido
      </Chip>
    );
  }
  if (curso.estado === 'EN_PROCESO') {
    return (
      <Chip tono="info" icono={CircleDashed}>
        <span className="cifras-tabulares">En proceso · {curso.avance} %</span>
      </Chip>
    );
  }
  return <Chip icono={Circle}>Sin iniciar</Chip>;
}
